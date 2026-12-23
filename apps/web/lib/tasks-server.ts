import "server-only";
import { dayPhrase, zonedTime } from "@aidra/core";
import { and, asc, eq, sql } from "drizzle-orm";
import { db, schema } from "./db";
import { appendSyncEvent } from "./sync-server";

/** The user's task list (part 1.3). */

export interface TaskView {
  id: string;
  title: string;
  notes: string | null;
  dueAt: string | null;
  /** The due day in plain words ("today", "tomorrow", "on Friday 25 December"), or null. */
  dueText: string | null;
  overdue: boolean;
  /** Where it came from: "user", "assistant", or "email:<messageId>". */
  source: string;
}

export class TaskNotFound extends Error {}

/** Source of a task Aidra added while reading the user's mail or calendar. */
export const PRIVATE_ASSISTANT_SOURCE = "assistant:private";

/** A task taken from the user's mail (a promise) or made from their mail or calendar: never shown to an AI service that may train. */
export const taskFromPrivate = (source: string) => source.startsWith("email:") || source === PRIVATE_ASSISTANT_SOURCE;

async function timeZoneOf(userId: string) {
  const [u] = await db.select({ timeZone: schema.users.timeZone }).from(schema.users).where(eq(schema.users.id, userId));
  return u?.timeZone ?? "UTC";
}

function view(t: typeof schema.tasks.$inferSelect, timeZone: string, now: Date): TaskView {
  return {
    id: t.id,
    title: t.title,
    notes: t.notes,
    dueAt: t.dueAt?.toISOString() ?? null,
    dueText: t.dueAt ? dayPhrase(t.dueAt, timeZone, now) : null,
    overdue: Boolean(t.dueAt && t.dueAt < now),
    source: t.source,
  };
}

/** Open tasks: the ones with a due day first (soonest first), then the rest, newest first. */
export async function listTasks(userId: string, now = new Date()): Promise<TaskView[]> {
  const timeZone = await timeZoneOf(userId);
  const rows = await db
    .select()
    .from(schema.tasks)
    .where(and(eq(schema.tasks.userId, userId), eq(schema.tasks.status, "open")))
    .orderBy(sql`${schema.tasks.dueAt} asc nulls last`, asc(schema.tasks.createdAt))
    .limit(300);
  return rows.map((t) => view(t, timeZone, now));
}

/** Adds a task. A due day ("YYYY-MM-DD") means 17:00 that day in the user's time zone. */
export async function addTask(
  userId: string,
  input: { title: string; due?: string; notes?: string; source?: string },
  now = new Date(),
): Promise<TaskView> {
  const timeZone = await timeZoneOf(userId);
  const [row] = await db
    .insert(schema.tasks)
    .values({
      userId,
      title: input.title,
      notes: input.notes ?? null,
      dueAt: input.due ? zonedTime(input.due, 17, 0, timeZone) : null,
      source: input.source ?? "user",
    })
    .returning();
  await appendSyncEvent(userId, { entity: "task", entityId: row!.id, op: "upsert", data: { title: row!.title, dueAt: row!.dueAt?.toISOString() ?? null, source: row!.source } }, null);
  return view(row!, timeZone, now);
}

/** Marks a task done (or cancels it). */
export async function finishTask(userId: string, id: string, status: "done" | "cancelled" = "done"): Promise<void> {
  const [row] = await db
    .update(schema.tasks)
    .set({ status, updatedAt: new Date() })
    .where(and(eq(schema.tasks.id, id), eq(schema.tasks.userId, userId), eq(schema.tasks.status, "open")))
    .returning({ id: schema.tasks.id });
  if (!row) throw new TaskNotFound();
  await appendSyncEvent(userId, { entity: "task", entityId: id, op: "delete", data: { status } }, null);
}
