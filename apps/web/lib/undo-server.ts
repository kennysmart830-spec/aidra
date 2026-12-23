import "server-only";
import { parseUndo, UNDO_WINDOW_MS, type UndoPlan } from "@aidra/core";
import { and, eq, gt, isNotNull } from "drizzle-orm";
import { db, schema } from "./db";
import { cancelEvent, createEvent, moveEvent } from "./google-calendar";
import { appendSyncEvent } from "./sync-server";

/** Undo anything for 24 hours (idea 5): reverses one logged action, once. */

export class NotUndoable extends Error {
  constructor(readonly why: "not_found" | "expired_or_done") {
    super(why === "not_found" ? "No such action." : "This can no longer be undone.");
  }
}

/** Reversing isn't possible any more (the task or reminder is gone): said plainly to the user. */
export class UndoFailed extends Error {}

const SHARED_KINDS = new Set(["change_calendar_shared"]);

async function runPlan(userId: string, plan: UndoPlan, shared: boolean): Promise<void> {
  switch (plan.kind) {
    case "task.delete":
    case "task.reopen": {
      const status = plan.kind === "task.delete" ? ("cancelled" as const) : ("open" as const);
      const [row] = await db
        .update(schema.tasks)
        .set({ status, updatedAt: new Date() })
        .where(and(eq(schema.tasks.id, plan.taskId), eq(schema.tasks.userId, userId)))
        .returning({ id: schema.tasks.id, title: schema.tasks.title, dueAt: schema.tasks.dueAt, source: schema.tasks.source });
      if (!row) throw new UndoFailed("That task no longer exists, so there is nothing to undo.");
      await appendSyncEvent(
        userId,
        status === "open"
          ? { entity: "task", entityId: row.id, op: "upsert", data: { title: row.title, dueAt: row.dueAt?.toISOString() ?? null, source: row.source } }
          : { entity: "task", entityId: row.id, op: "delete", data: { status } },
        null,
      );
      return;
    }
    case "reminder.delete":
    case "reminder.restore": {
      const set =
        plan.kind === "reminder.delete"
          ? { doneAt: new Date() }
          : { remindAt: new Date(plan.remindAt), sentAt: null, doneAt: plan.done ? new Date() : null };
      const [row] = await db
        .update(schema.reminders)
        .set(set)
        .where(and(eq(schema.reminders.id, plan.reminderId), eq(schema.reminders.userId, userId)))
        .returning({ id: schema.reminders.id, doneAt: schema.reminders.doneAt });
      if (!row) throw new UndoFailed("That reminder no longer exists, so there is nothing to undo.");
      await appendSyncEvent(userId, { entity: "reminder", entityId: row.id, op: row.doneAt ? "delete" : "upsert", data: {} }, null);
      return;
    }
    case "calendar.cancel":
      await cancelEvent(userId, plan.eventId, shared);
      break;
    case "calendar.move":
      await moveEvent(userId, plan.eventId, new Date(plan.start), new Date(plan.end), shared);
      break;
    case "calendar.create":
      await createEvent(userId, { ...plan.event, start: new Date(plan.event.start), end: new Date(plan.event.end) });
      break;
  }
  // A calendar change: devices refresh their timeline.
  await appendSyncEvent(userId, { entity: "event", entityId: "calendar", op: "upsert", data: { changedAt: new Date().toISOString() } }, null);
}

/**
 * Undoes one action of this user's, if it is within 24 hours and not undone
 * yet. The action is claimed first (status "done" to "undone" in one update),
 * so two taps or two devices can't undo it twice; if reversing fails, the claim
 * is released and the error passed on. The undo itself goes in Activity.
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
  try {
    if (!plan) throw new UndoFailed("This action can't be undone.");
    await runPlan(userId, plan, SHARED_KINDS.has(claimed.kind));
  } catch (error) {
    await db.update(schema.actions).set({ status: "done" }).where(eq(schema.actions.id, actionId));
    throw error;
  }
  const summary = `Undid: ${claimed.summary}`;
  const [row] = await db.insert(schema.actions).values({ userId, kind: "undo", summary }).returning({ id: schema.actions.id });
  await appendSyncEvent(userId, { entity: "task", entityId: `action:${actionId}`, op: "upsert", data: { kind: "activity", status: "undone" } }, null);
  await appendSyncEvent(userId, { entity: "task", entityId: `action:${row!.id}`, op: "upsert", data: { kind: "activity", summary } }, null);
  return { summary };
}
