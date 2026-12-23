import "server-only";
import {
  catchUp,
  deliveryTime,
  describeRepeat,
  isQuietTime,
  nextOccurrence,
  reminderDue,
  snoozeUntil,
  type QuietHours,
  type Repeat,
  type SnoozeOption,
} from "@aidra/core";
import { and, asc, eq, isNull } from "drizzle-orm";
import { db, schema } from "./db";
import { appendSyncEvent } from "./sync-server";

/**
 * Reminders (part 1.3, groundwork: no screen and no notifications yet; sending
 * needs the owner's Expo token). Times follow the rules in
 * packages/core/src/tasks.ts: repeat rules, quiet hours and snooze.
 */

export interface ReminderView {
  id: string;
  title: string;
  /** When it is set for. */
  remindAt: string;
  /** When it will actually reach the user (later if remindAt falls in quiet hours and it isn't urgent). */
  deliverAt: string;
  heldForQuietHours: boolean;
  urgent: boolean;
  repeat: Repeat | null;
  /** The repeat rule in plain words. */
  repeatText: string | null;
  /** True when it should go out now. */
  dueNow: boolean;
  /** Made from the user's mail or calendar (kept from AI services that may train). */
  fromPrivate: boolean;
}

export class ReminderNotFound extends Error {}

async function userTiming(userId: string): Promise<QuietHours & { timeZone: string }> {
  const [u] = await db
    .select({ timeZone: schema.users.timeZone, sleepHour: schema.users.sleepHour, wakeHour: schema.users.wakeHour })
    .from(schema.users)
    .where(eq(schema.users.id, userId));
  return u ?? { timeZone: "UTC", sleepHour: 23, wakeHour: 7 };
}

/** When a reminder stands now: a repeating one nobody marked done is caught up to its latest time. */
function currentTime(r: typeof schema.reminders.$inferSelect, timeZone: string, now: Date): Date {
  const repeat = r.repeat as Repeat | null;
  return repeat ? catchUp(repeat, r.remindAt, now, timeZone) : r.remindAt;
}

function view(r: typeof schema.reminders.$inferSelect, t: QuietHours & { timeZone: string }, now: Date): ReminderView {
  const remindAt = currentTime(r, t.timeZone, now);
  const deliverAt = deliveryTime(remindAt, t.timeZone, t, r.urgent);
  const repeat = (r.repeat as Repeat | null) ?? null;
  return {
    id: r.id,
    title: r.title,
    remindAt: remindAt.toISOString(),
    deliverAt: deliverAt.toISOString(),
    heldForQuietHours: deliverAt.getTime() !== remindAt.getTime(),
    urgent: r.urgent,
    repeat,
    repeatText: repeat ? describeRepeat(repeat) : null,
    dueNow: reminderDue(remindAt, now, t.timeZone, t, r.urgent),
    fromPrivate: r.fromPrivate,
  };
}

async function announce(userId: string, id: string, op: "upsert" | "delete") {
  await appendSyncEvent(userId, { entity: "reminder", entityId: id, op, data: { changedAt: new Date().toISOString() } }, null);
}

/** The user's open reminders, soonest first. */
export async function listReminders(userId: string, now = new Date()): Promise<ReminderView[]> {
  const t = await userTiming(userId);
  const rows = await db
    .select()
    .from(schema.reminders)
    .where(and(eq(schema.reminders.userId, userId), isNull(schema.reminders.doneAt)))
    .orderBy(asc(schema.reminders.remindAt))
    .limit(200);
  return rows.map((r) => view(r, t, now));
}

/**
 * Adds a reminder: at a set time, or repeating (its first time is the rule's
 * next time from now). Returns null when a repeat rule has no times left.
 */
export async function createReminder(
  userId: string,
  input: { title: string; remindAt?: Date; repeat?: Repeat; urgent?: boolean; fromPrivate?: boolean },
  now = new Date(),
): Promise<ReminderView | null> {
  const t = await userTiming(userId);
  const remindAt = input.repeat ? nextOccurrence(input.repeat, new Date(now.getTime() - 1), t.timeZone) : input.remindAt;
  if (!remindAt) return null;
  const [row] = await db
    .insert(schema.reminders)
    .values({ userId, title: input.title, remindAt, urgent: input.urgent ?? false, repeat: input.repeat ?? null, payload: "self", fromPrivate: input.fromPrivate ?? false })
    .returning();
  await announce(userId, row!.id, "upsert");
  return view(row!, t, now);
}

async function own(userId: string, id: string) {
  const [row] = await db
    .select()
    .from(schema.reminders)
    .where(and(eq(schema.reminders.id, id), eq(schema.reminders.userId, userId), isNull(schema.reminders.doneAt)));
  if (!row) throw new ReminderNotFound();
  return row;
}

/** Snoozes a reminder: 10 minutes, an hour, or tomorrow morning at the user's wake hour. */
export async function snoozeReminder(userId: string, id: string, option: SnoozeOption, now = new Date()): Promise<ReminderView> {
  await own(userId, id);
  const t = await userTiming(userId);
  const [row] = await db
    .update(schema.reminders)
    .set({ remindAt: snoozeUntil(option, now, t.timeZone, t), sentAt: null })
    .where(eq(schema.reminders.id, id))
    .returning();
  await announce(userId, id, "upsert");
  return view(row!, t, now);
}

/**
 * Marks a reminder done. A repeating one moves on to its next time instead,
 * and is finished only when its rule has no times left.
 */
export async function completeReminder(userId: string, id: string, now = new Date()): Promise<{ done: boolean; next?: ReminderView }> {
  const current = await own(userId, id);
  const t = await userTiming(userId);
  const repeat = current.repeat as Repeat | null;
  const standing = currentTime(current, t.timeZone, now);
  const from = standing > now ? standing : now;
  const next = repeat ? nextOccurrence(repeat, from, t.timeZone) : null;
  if (next) {
    const [row] = await db.update(schema.reminders).set({ remindAt: next, sentAt: null }).where(eq(schema.reminders.id, id)).returning();
    await announce(userId, id, "upsert");
    return { done: false, next: view(row!, t, now) };
  }
  await db.update(schema.reminders).set({ doneAt: now }).where(eq(schema.reminders.id, id));
  await announce(userId, id, "delete");
  return { done: true };
}

/** True when the user is in their quiet hours right now (for later: holding non-urgent notifications). */
export async function inQuietHours(userId: string, now = new Date()): Promise<boolean> {
  const t = await userTiming(userId);
  return isQuietTime(now, t.timeZone, t);
}
