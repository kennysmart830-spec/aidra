import "server-only";
import {
  affectsOthers,
  autonomyFor,
  backToBack,
  clockTime,
  dayBounds,
  findClashes,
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
  | { kind: "calendar.cancel"; key?: string; eventId: string; title: string };

export type Outcome =
  | { done: true; summary: string; event?: CalEvent }
  | { done: false; needsYouId: string; title: string };

async function userContext(userId: string) {
  const [u] = await db
    .select({ timeZone: schema.users.timeZone, autonomy: schema.users.autonomy })
    .from(schema.users)
    .where(eq(schema.users.id, userId));
  return { timeZone: u?.timeZone ?? "UTC", autonomy: u?.autonomy ?? {} };
}

/** Records what Aidra did, with what is needed to undo it, and tells every device. */
async function logAction(userId: string, kind: ActionKind, summary: string, undo: unknown) {
  const [row] = await db.insert(schema.actions).values({ userId, kind, summary, undo }).returning({ id: schema.actions.id });
  await appendSyncEvent(userId, { entity: "task", entityId: `action:${row!.id}`, op: "upsert", data: { kind: "activity", summary } }, null);
  // A calendar change: devices refresh their timeline.
  await appendSyncEvent(userId, { entity: "event", entityId: "calendar", op: "upsert", data: { changedAt: new Date().toISOString() } }, null);
}

/** Puts a proposal in "Needs you" (once per key) and tells every device. */
export async function askUser(
  userId: string,
  actionKind: ActionKind,
  title: string,
  detail: string,
  proposal: Proposal,
): Promise<string> {
  if (proposal.key) {
    const [existing] = await db
      .select({ id: schema.needsYou.id })
      .from(schema.needsYou)
      .where(and(eq(schema.needsYou.userId, userId), sql`${schema.needsYou.proposal}->>'key' = ${proposal.key}`))
      .limit(1);
    if (existing) return existing.id;
  }
  const [row] = await db
    .insert(schema.needsYou)
    .values({ userId, actionKind, title, detail, proposal })
    .returning({ id: schema.needsYou.id });
  await appendSyncEvent(
    userId,
    { entity: "needs_you", entityId: row!.id, op: "upsert", data: { title, detail, actionKind } },
    null,
  );
  return row!.id;
}

/** Carries out an approved (or allowed) proposal. */
export async function execute(userId: string, proposal: Proposal): Promise<{ summary: string; event?: CalEvent }> {
  const { timeZone } = await userContext(userId);
  if (proposal.kind === "calendar.create") {
    const e = proposal.event;
    const created = await createEvent(userId, { ...e, start: new Date(e.start), end: new Date(e.end) });
    const summary = `Added ${created.title} at ${clockTime(created.start, timeZone)} on ${localDate(created.start, timeZone)}`;
    await logAction(userId, (e.attendees?.length ?? 0) > 0 ? "change_calendar_shared" : "change_calendar_self", summary, {
      kind: "calendar.cancel",
      eventId: created.id,
    });
    return { summary, event: created };
  }
  if (proposal.kind === "calendar.move") {
    const before = await getEvent(userId, proposal.eventId);
    const moved = await moveEvent(userId, proposal.eventId, new Date(proposal.start), new Date(proposal.end), affectsOthers(before));
    // A break before the next meeting only moves the end: say so, rather than "moved".
    const summary =
      moved.start.getTime() === before.start.getTime()
        ? `Ended ${moved.title} at ${clockTime(moved.end, timeZone)} on ${localDate(moved.end, timeZone)}`
        : `Moved ${moved.title} to ${clockTime(moved.start, timeZone)} on ${localDate(moved.start, timeZone)}`;
    await logAction(userId, affectsOthers(before) ? "change_calendar_shared" : "change_calendar_self", summary, {
      kind: "calendar.move",
      eventId: before.id,
      start: before.start.toISOString(),
      end: before.end.toISOString(),
    });
    return { summary, event: moved };
  }
  const before = await getEvent(userId, proposal.eventId);
  await cancelEvent(userId, proposal.eventId, affectsOthers(before));
  const summary = `Cancelled ${before.title}`;
  await logAction(userId, affectsOthers(before) ? "change_calendar_shared" : "change_calendar_self", summary, {
    kind: "calendar.create",
    event: {
      title: before.title,
      start: before.start.toISOString(),
      end: before.end.toISOString(),
      location: before.location,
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
  proposal: Proposal,
  ask: { title: string; detail: string },
): Promise<Outcome> {
  const { autonomy } = await userContext(userId);
  let others: boolean;
  if (proposal.kind === "calendar.create") others = (proposal.event.attendees?.length ?? 0) > 0;
  else others = affectsOthers(await getEvent(userId, proposal.eventId));
  const kind: ActionKind = others ? "change_calendar_shared" : "change_calendar_self";
  if (autonomyFor(kind, autonomy) === "do") {
    const result = await execute(userId, proposal);
    return { done: true, ...result };
  }
  const id = await askUser(userId, kind, ask.title, ask.detail, proposal);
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
