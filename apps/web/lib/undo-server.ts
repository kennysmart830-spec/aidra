import "server-only";
import { parseUndo, sameTime, UNDO_WINDOW_MS, type UndoPlan } from "@aidra/core";
import { and, eq, gt, isNotNull, isNull } from "drizzle-orm";
import { db, schema } from "./db";
import { cancelEvent, createEvent, getEvent, GoogleApiError, moveEvent, restoreEvent } from "./google-calendar";
import { appendSyncEvent } from "./sync-server";

/** Undo anything for 24 hours (idea 5): reverses one logged action, once, if nothing has changed since. */

export class NotUndoable extends Error {
  constructor(readonly why: "not_found" | "expired_or_done") {
    super(why === "not_found" ? "No such action." : "This can no longer be undone.");
  }
}

/** Reversing isn't possible (the item changed since, or is gone): said plainly to the user. Nothing was changed. */
export class UndoFailed extends Error {}

const CHANGED = "This has changed since, so I left it alone.";
const SHARED_KINDS = new Set(["change_calendar_shared"]);

/** Steps after the reversal (telling devices, logging) never undo the undo: failures are logged only. */
async function bestEffort(step: () => Promise<unknown>) {
  try {
    await step();
  } catch (error) {
    console.error("Undo: a step after the reversal failed (the undo stands):", error);
  }
}

/**
 * Reverses the action, checking first that the item still looks the way the action left it.
 * Returns the steps to run afterwards (devices refreshing); throws UndoFailed (nothing changed) or a
 * Google error.
 */
async function reverse(userId: string, plan: UndoPlan, shared: boolean): Promise<Array<() => Promise<unknown>>> {
  const calendarChanged = () => appendSyncEvent(userId, { entity: "event", entityId: "calendar", op: "upsert", data: { changedAt: new Date().toISOString() } }, null);
  switch (plan.kind) {
    case "task.delete":
    case "task.reopen": {
      // The task must still be as the action left it: open after "added", done after "finished".
      const [row] = await db
        .update(schema.tasks)
        .set({ status: plan.kind === "task.delete" ? "cancelled" : "open", updatedAt: new Date() })
        .where(and(eq(schema.tasks.id, plan.taskId), eq(schema.tasks.userId, userId), eq(schema.tasks.status, plan.kind === "task.delete" ? "open" : "done")))
        .returning({ id: schema.tasks.id, title: schema.tasks.title, dueAt: schema.tasks.dueAt, source: schema.tasks.source });
      if (!row) throw new UndoFailed(CHANGED);
      return [
        () =>
          appendSyncEvent(
            userId,
            plan.kind === "task.reopen"
              ? { entity: "task", entityId: row.id, op: "upsert", data: { title: row.title, dueAt: row.dueAt?.toISOString() ?? null, source: row.source } }
              : { entity: "task", entityId: row.id, op: "delete", data: { status: "cancelled" } },
            null,
          ),
      ];
    }
    case "reminder.delete":
    case "reminder.restore": {
      const [current] = await db
        .select()
        .from(schema.reminders)
        .where(and(eq(schema.reminders.id, plan.reminderId), eq(schema.reminders.userId, userId)));
      if (!current) throw new UndoFailed("That reminder no longer exists, so there is nothing to undo.");
      const expected = plan.kind === "reminder.delete" ? { remindAt: plan.after?.remindAt, done: false } : { remindAt: plan.after?.remindAt, done: plan.after?.done };
      if (expected.remindAt === undefined || expected.done === undefined) throw new UndoFailed(CHANGED);
      if (!sameTime(current.remindAt, expected.remindAt) || Boolean(current.doneAt) !== expected.done) throw new UndoFailed(CHANGED);
      const set =
        plan.kind === "reminder.delete" ? { doneAt: new Date() } : { remindAt: new Date(plan.remindAt), sentAt: null, doneAt: plan.done ? new Date() : null };
      // Guarded by the time it had, so a change made in between still wins.
      const [row] = await db
        .update(schema.reminders)
        .set(set)
        .where(
          and(
            eq(schema.reminders.id, plan.reminderId),
            eq(schema.reminders.remindAt, current.remindAt),
            current.doneAt ? isNotNull(schema.reminders.doneAt) : isNull(schema.reminders.doneAt),
          ),
        )
        .returning({ id: schema.reminders.id, doneAt: schema.reminders.doneAt });
      if (!row) throw new UndoFailed(CHANGED);
      return [() => appendSyncEvent(userId, { entity: "reminder", entityId: row.id, op: row.doneAt ? "delete" : "upsert", data: {} }, null)];
    }
    case "calendar.cancel": {
      // Undo "added": the event must still be there, at the time it was added for.
      const now = await getEvent(userId, plan.eventId).catch((e) => (e instanceof GoogleApiError && e.status === 404 ? null : Promise.reject(e)));
      if (!now || now.cancelled || !plan.after || !sameTime(now.start, plan.after.start) || !sameTime(now.end, plan.after.end)) throw new UndoFailed(CHANGED);
      await cancelEvent(userId, plan.eventId, shared);
      return [calendarChanged];
    }
    case "calendar.move": {
      const now = await getEvent(userId, plan.eventId).catch((e) => (e instanceof GoogleApiError && e.status === 404 ? null : Promise.reject(e)));
      if (!now || now.cancelled || !plan.after || !sameTime(now.start, plan.after.start) || !sameTime(now.end, plan.after.end)) throw new UndoFailed(CHANGED);
      await moveEvent(userId, plan.eventId, new Date(plan.start), new Date(plan.end), shared);
      return [calendarChanged];
    }
    case "calendar.create": {
      // Undo "cancelled": Google keeps the cancelled event, so restore it on its own id (guests and their replies
      // stay). Only if that event is gone is a new one made.
      if (plan.eventId) {
        const kept = await getEvent(userId, plan.eventId).catch((e) => (e instanceof GoogleApiError && (e.status === 404 || e.status === 410) ? null : Promise.reject(e)));
        if (kept && !kept.cancelled) throw new UndoFailed(CHANGED);
        if (kept) {
          await restoreEvent(userId, plan.eventId, shared || (plan.event.attendees?.length ?? 0) > 0);
          return [calendarChanged];
        }
      }
      await createEvent(userId, { ...plan.event, start: new Date(plan.event.start), end: new Date(plan.event.end) });
      return [calendarChanged];
    }
  }
}

/**
 * Undoes one action of this user's, if it is within 24 hours, not undone yet, and the item hasn't changed
 * since. The action is claimed first (status "done" to "undone" in one update), so two taps or two devices
 * can't undo it twice. If reversing fails, the claim is released; once reversing has succeeded the action stays
 * "undone" even if telling devices or logging fails, so a second tap can never act twice.
 */
export async function undoAction(userId: string, actionId: string, now = new Date()): Promise<{ summary: string }> {
  const [claimed] = await db
    .update(schema.actions)
    .set({ status: "undone" })
    .where(
      and(
        eq(schema.actions.id, actionId),
        eq(schema.actions.userId, userId),
        eq(schema.actions.status, "done"),
        isNotNull(schema.actions.undo),
        gt(schema.actions.createdAt, new Date(now.getTime() - UNDO_WINDOW_MS)),
      ),
    )
    .returning();
  if (!claimed) {
    const [exists] = await db
      .select({ id: schema.actions.id })
      .from(schema.actions)
      .where(and(eq(schema.actions.id, actionId), eq(schema.actions.userId, userId)));
    throw new NotUndoable(exists ? "expired_or_done" : "not_found");
  }
  const plan = parseUndo(claimed.undo);
  let after: Array<() => Promise<unknown>>;
  try {
    if (!plan) throw new UndoFailed("This action can't be undone.");
    after = await reverse(userId, plan, SHARED_KINDS.has(claimed.kind));
  } catch (error) {
    // Reversing failed: nothing changed, so the action can be tried again.
    await db.update(schema.actions).set({ status: "done" }).where(eq(schema.actions.id, actionId));
    throw error;
  }
  const summary = `Undid: ${claimed.summary}`;
  for (const step of after) await bestEffort(step);
  await bestEffort(async () => {
    const [row] = await db.insert(schema.actions).values({ userId, kind: "undo", summary }).returning({ id: schema.actions.id });
    await appendSyncEvent(userId, { entity: "task", entityId: `action:${actionId}`, op: "upsert", data: { kind: "activity", status: "undone" } }, null);
    await appendSyncEvent(userId, { entity: "task", entityId: `action:${row!.id}`, op: "upsert", data: { kind: "activity", summary } }, null);
  });
  return { summary };
}
