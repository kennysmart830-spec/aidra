import "server-only";
import {
  affectsOthers,
  autonomyFor,
  backToBack,
  changeKey,
  clockTime,
  dayBounds,
  dayPhrase,
  findClashes,
  findSameEvent,
  freeSlots,
  localDate,
  suggestBuffer,
  zonedTime,
  type ActionKind,
  type CalEvent,
} from "@aidra/core";
import { and, eq, sql } from "drizzle-orm";
import { db, schema } from "./db";
import { cancelEvent, createEvent, getEvent, listEvents, moveEvent, type NewEvent } from "./google-calendar";
import { appendSyncEvent } from "./sync-server";

export type Proposal =
  | {
      kind: "calendar.create";
      key?: string;
      event: { title: string; start: string; end: string; attendees?: string[]; location?: string; focus?: boolean };
    }
  | { kind: "calendar.move"; key?: string; eventId: string; title: string; start: string; end: string }
  | { kind: "calendar.cancel"; key?: string; eventId: string; title: string }
  /** A task Aidra suggests (e.g. a promise found in sent mail); source is "email:<messageId>". */
  | { kind: "task.create"; key?: string; task: { title: string; notes?: string; dueAt?: string; source: string } };

/** The calendar changes (everything but tasks). */
export type CalendarProposal = Exclude<Proposal, { kind: "task.create" }>;

export type Outcome =
  | { done: true; summary: string; event?: CalEvent; /** Nothing changed: it was already so. */ alreadyDone?: boolean }
  | { done: false; needsYouId: string; title: string; /** The same change was already waiting for approval. */ alreadyWaiting?: boolean };

async function userContext(userId: string) {
  const [u] = await db
    .select({ timeZone: schema.users.timeZone, autonomy: schema.users.autonomy })
    .from(schema.users)
    .where(eq(schema.users.id, userId));
  return { timeZone: u?.timeZone ?? "UTC", autonomy: u?.autonomy ?? {} };
}

/** Records what Aidra did, with what is needed to undo it, and tells every device. */
async function logAction(userId: string, kind: ActionKind, summary: string, undo: unknown, { calendar = true } = {}) {
  const [row] = await db.insert(schema.actions).values({ userId, kind, summary, undo }).returning({ id: schema.actions.id });
  await appendSyncEvent(userId, { entity: "task", entityId: `action:${row!.id}`, op: "upsert", data: { kind: "activity", summary } }, null);
  // A calendar change: devices refresh their timeline.
  if (calendar)
    await appendSyncEvent(userId, { entity: "event", entityId: "calendar", op: "upsert", data: { changedAt: new Date().toISOString() } }, null);
}

/** An open "Needs you" card for the proposal with this key, if there is one. */
async function openCard(userId: string, key: string) {
  const [row] = await db
    .select({ id: schema.needsYou.id, title: schema.needsYou.title })
    .from(schema.needsYou)
    .where(
      and(
        eq(schema.needsYou.userId, userId),
        eq(schema.needsYou.status, "open"),
        sql`${schema.needsYou.proposal}->>'key' = ${key}`,
      ),
    )
    .limit(1);
  return row;
}

/**
 * Puts a proposal in "Needs you" and tells every device. With a key, it is
 * asked once: `once: "ever"` (Aidra's own suggestions) never asks again, even
 * after a decline; `once: "while-open"` (changes the user asked for) only
 * avoids a second card while the first is still waiting.
 */
export async function askUser(
  userId: string,
  actionKind: ActionKind,
  title: string,
  detail: string,
  proposal: Proposal,
  once: "ever" | "while-open" = "ever",
): Promise<string> {
  if (proposal.key && once === "while-open") {
    const existing = await openCard(userId, proposal.key);
    if (existing) return existing.id;
  } else if (proposal.key) {
    const [existing] = await db
      .select({ id: schema.needsYou.id })
      .from(schema.needsYou)
      .where(and(eq(schema.needsYou.userId, userId), sql`${schema.needsYou.proposal}->>'key' = ${proposal.key}`))
      .limit(1);
    if (existing) return existing.id;
  }
  // The database allows one open card per key (needs_you_open_key_idx): if a
  // request running at the same moment made it first, use that card.
  const [row] = await db
    .insert(schema.needsYou)
    .values({ userId, actionKind, title, detail, proposal })
    .onConflictDoNothing()
    .returning({ id: schema.needsYou.id });
  if (!row) {
    const existing = proposal.key ? await openCard(userId, proposal.key) : undefined;
    if (existing) return existing.id;
    throw new Error("Could not save the Needs you card.");
  }
  await appendSyncEvent(
    userId,
    { entity: "needs_you", entityId: row.id, op: "upsert", data: { title, detail, actionKind } },
    null,
  );
  return row.id;
}

/**
 * Carries out an approved (or allowed) proposal. An event that is already on
 * the calendar is not added again (two identical cards approved one after the
 * other); `checked` skips that look-up when the caller has just made it.
 */
export async function execute(
  userId: string,
  proposal: Proposal,
  { checked = false }: { checked?: boolean } = {},
): Promise<{ summary: string; event?: CalEvent }> {
  const { timeZone } = await userContext(userId);
  if (proposal.kind === "task.create") {
    const t = proposal.task;
    const [task] = await db
      .insert(schema.tasks)
      .values({ userId, title: t.title, notes: t.notes ?? null, dueAt: t.dueAt ? new Date(t.dueAt) : null, source: t.source })
      .returning({ id: schema.tasks.id });
    await appendSyncEvent(userId, { entity: "task", entityId: task!.id, op: "upsert", data: { title: t.title, dueAt: t.dueAt ?? null, source: t.source } }, null);
    const summary = `Added the task ${t.title}${t.dueAt ? `, due ${dayPhrase(new Date(t.dueAt), timeZone)}` : ""}`;
    await logAction(userId, "remind_self", summary, { kind: "task.delete", taskId: task!.id }, { calendar: false });
    return { summary };
  }
  if (proposal.kind === "calendar.create") {
    const e = proposal.event;
    if (!checked) {
      const same = findSameEvent(await listEvents(userId, { start: new Date(e.start), end: new Date(e.end) }), e);
      if (same)
        return {
          event: same,
          summary: `${same.title} is already on your calendar at ${clockTime(same.start, timeZone)} ${dayPhrase(same.start, timeZone)}`,
        };
    }
    const created = await createEvent(userId, { ...e, start: new Date(e.start), end: new Date(e.end) });
    const summary = `Added ${created.title} at ${clockTime(created.start, timeZone)} ${dayPhrase(created.start, timeZone)}`;
    await logAction(userId, (e.attendees?.length ?? 0) > 0 ? "change_calendar_shared" : "change_calendar_self", summary, {
      kind: "calendar.cancel",
      eventId: created.id,
      after: { start: created.start.toISOString(), end: created.end.toISOString() },
    });
    return { summary, event: created };
  }
  if (proposal.kind === "calendar.move") {
    const before = await getEvent(userId, proposal.eventId);
    const moved = await moveEvent(userId, proposal.eventId, new Date(proposal.start), new Date(proposal.end), affectsOthers(before));
    // A break before the next meeting only moves the end: say so, rather than "moved".
    const summary =
      moved.start.getTime() === before.start.getTime()
        ? `Ended ${moved.title} at ${clockTime(moved.end, timeZone)} ${dayPhrase(moved.end, timeZone)}`
        : `Moved ${moved.title} to ${clockTime(moved.start, timeZone)} ${dayPhrase(moved.start, timeZone)}`;
    await logAction(userId, affectsOthers(before) ? "change_calendar_shared" : "change_calendar_self", summary, {
      kind: "calendar.move",
      eventId: before.id,
      start: before.start.toISOString(),
      end: before.end.toISOString(),
      after: { start: moved.start.toISOString(), end: moved.end.toISOString() },
    });
    return { summary, event: moved };
  }
  const before = await getEvent(userId, proposal.eventId);
  await cancelEvent(userId, proposal.eventId, affectsOthers(before));
  const summary = `Cancelled ${before.title}`;
  await logAction(userId, affectsOthers(before) ? "change_calendar_shared" : "change_calendar_self", summary, {
    kind: "calendar.create",
    // Google keeps a cancelled event: Undo restores this one (same id, guests' replies kept).
    eventId: before.id,
    event: {
      title: before.title,
      start: before.start.toISOString(),
      end: before.end.toISOString(),
      location: before.location,
      // Guests come back too, so Undo restores the meeting as it was (they get the invitation again).
      ...(before.attendees?.some((a) => !a.self) ? { attendees: before.attendees.filter((a) => !a.self).map((a) => a.email) } : {}),
      ...(before.focus ? { focus: true } : {}),
    },
  });
  return { summary };
}

/**
 * The single door for calendar changes. Changes only you are affected by run
 * at once (if your autonomy settings allow); changes that notify other people
 * wait in "Needs you" for your approval.
 */
export async function requestCalendarChange(
  userId: string,
  proposal: CalendarProposal,
  ask: { title: string; detail: string },
): Promise<Outcome> {
  const { autonomy, timeZone } = await userContext(userId);
  // The same request twice (a resent message, or Aidra asking twice) must not change the calendar twice.
  const key = changeKey(proposal);
  const waiting = await openCard(userId, key);
  if (waiting) return { done: false, needsYouId: waiting.id, title: waiting.title, alreadyWaiting: true };

  let others: boolean;
  if (proposal.kind === "calendar.create") {
    const e = proposal.event;
    const same = findSameEvent(await listEvents(userId, { start: new Date(e.start), end: new Date(e.end) }), e);
    if (same)
      return {
        done: true,
        alreadyDone: true,
        event: same,
        summary: `${same.title} is already on your calendar at ${clockTime(same.start, timeZone)} ${dayPhrase(same.start, timeZone)}`,
      };
    others = (e.attendees?.length ?? 0) > 0;
  } else {
    const event = await getEvent(userId, proposal.eventId);
    if (proposal.kind === "calendar.cancel" && event.cancelled)
      return { done: true, alreadyDone: true, summary: `${event.title} is already cancelled` };
    if (
      proposal.kind === "calendar.move" &&
      event.start.getTime() === new Date(proposal.start).getTime() &&
      event.end.getTime() === new Date(proposal.end).getTime()
    )
      return { done: true, alreadyDone: true, event, summary: `${event.title} is already at ${clockTime(event.start, timeZone)}` };
    others = affectsOthers(event);
  }
  const kind: ActionKind = others ? "change_calendar_shared" : "change_calendar_self";
  if (autonomyFor(kind, autonomy) === "do") {
    const result = await execute(userId, proposal, { checked: true });
    return { done: true, ...result };
  }
  const id = await askUser(userId, kind, ask.title, ask.detail, { ...proposal, key }, "while-open");
  return { done: false, needsYouId: id, title: ask.title };
}

export interface TodayView {
  date: string;
  timeZone: string;
  events: CalEvent[];
  clashCount: number;
  backToBackCount: number;
}

/**
 * Today's events. For each clash where you organise the later event, Aidra
 * proposes moving it to the free slot closest to its planned time (between 09:00 and 19:00) and
 * puts that proposal in "Needs you" once. For back-to-back meetings it
 * suggests a short break the same way (see suggestBuffer in core).
 */
export async function today(userId: string, now = new Date()): Promise<TodayView> {
  const { timeZone } = await userContext(userId);
  const day = dayBounds(now, timeZone);
  const events = await listEvents(userId, day);
  const clashes = findClashes(events);
  const date = localDate(now, timeZone);
  const workday = { start: zonedTime(date, 9, 0, timeZone), end: zonedTime(date, 19, 0, timeZone) };

  for (const clash of clashes) {
    // Move an event you organise, the later one first; a protected focus block only if nothing else can move.
    const yours = [clash.second, clash.first].filter((e) => e.organizerSelf);
    const movable = yours.find((e) => !e.focus) ?? yours[0] ?? null;
    if (!movable) continue;
    const other = movable === clash.second ? clash.first : clash.second;
    const minutes = Math.round((movable.end.getTime() - movable.start.getTime()) / 60_000);
    const from = new Date(Math.max(workday.start.getTime(), now.getTime()));
    // Like a good assistant: suggest the free time closest to when it was planned.
    const options = freeSlots(
      events.filter((e) => e.id !== movable.id && !e.allDay),
      { start: from, end: workday.end },
      minutes,
      { limit: 60, bufferMinutes: 5 },
    );
    const slot = options.sort(
      (a, b) =>
        Math.abs(a.start.getTime() - movable.start.getTime()) - Math.abs(b.start.getTime() - movable.start.getTime()),
    )[0];
    if (!slot) continue;
    const at = clockTime(slot.start, timeZone);
    await askUser(
      userId,
      affectsOthers(movable) ? "change_calendar_shared" : "change_calendar_self",
      `Move ${movable.title} to ${at}?`,
      `It clashes with ${other.title} at ${clockTime(other.start, timeZone)}.`,
      {
        kind: "calendar.move",
        key: `clash:${date}:${movable.id}:${other.id}`,
        eventId: movable.id,
        title: movable.title,
        start: slot.start.toISOString(),
        end: slot.end.toISOString(),
      },
    );
  }
  // Back-to-back meetings: suggest a short break by trimming a meeting you organise (once, as a "Needs you" card).
  const tight = backToBack(events);
  for (const pair of tight) {
    const buffer = suggestBuffer(pair);
    if (!buffer || buffer.event.start.getTime() <= now.getTime()) continue;
    const others = affectsOthers(buffer.event);
    const at = clockTime(buffer.trim === "end" ? buffer.end : buffer.start, timeZone);
    await askUser(
      userId,
      others ? "change_calendar_shared" : "add_buffer",
      buffer.trim === "end" ? `End ${buffer.event.title} at ${at}?` : `Start ${buffer.event.title} at ${at}?`,
      `It runs straight ${buffer.trim === "end" ? "into" : "after"} ${buffer.other.title}. This gives you ${buffer.bufferMinutes} minutes in between.${others ? " Guests are told when you approve." : ""}`,
      {
        kind: "calendar.move",
        key: `buffer:${date}:${pair.before.id}:${pair.after.id}`,
        eventId: buffer.event.id,
        title: buffer.event.title,
        start: buffer.start.toISOString(),
        end: buffer.end.toISOString(),
      },
    );
  }
  return { date, timeZone, events, clashCount: clashes.length, backToBackCount: tight.length };
}

export type { NewEvent };
