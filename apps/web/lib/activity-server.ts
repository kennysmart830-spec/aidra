import "server-only";
import { dayPhrase, clockTime } from "@aidra/core";
import { and, desc, eq, ne } from "drizzle-orm";
import { db, schema } from "./db";
import { appendSyncEvent } from "./sync-server";

/** Activity: everything Aidra did for the user, and what they decided on in Needs you. */

export interface ActivityItem {
  id: string;
  kind: "did" | "approved" | "declined" | "expired";
  summary: string;
  at: string;
  /** "10:05 today", "16:40 yesterday". */
  when: string;
  /** For things Aidra did: the kind of action (e.g. "create_reminder", "change_calendar_self"). */
  source?: string;
}

/** Records something Aidra did (outside the calendar, which logs its own), and tells every device. */
export async function logActivity(userId: string, kind: string, summary: string): Promise<void> {
  const [row] = await db.insert(schema.actions).values({ userId, kind, summary }).returning({ id: schema.actions.id });
  await appendSyncEvent(userId, { entity: "task", entityId: `action:${row!.id}`, op: "upsert", data: { kind: "activity", summary } }, null);
}

/** The newest 100 things, newest first. */
export async function listActivity(userId: string, now = new Date()): Promise<ActivityItem[]> {
  const [user] = await db.select({ timeZone: schema.users.timeZone }).from(schema.users).where(eq(schema.users.id, userId));
  const timeZone = user?.timeZone ?? "UTC";
  const [did, decided] = await Promise.all([
    db
      .select({ id: schema.actions.id, summary: schema.actions.summary, at: schema.actions.createdAt, kind: schema.actions.kind })
      .from(schema.actions)
      .where(eq(schema.actions.userId, userId))
      .orderBy(desc(schema.actions.createdAt))
      .limit(100),
    db
      .select({ id: schema.needsYou.id, title: schema.needsYou.title, status: schema.needsYou.status, at: schema.needsYou.resolvedAt })
      .from(schema.needsYou)
      .where(and(eq(schema.needsYou.userId, userId), ne(schema.needsYou.status, "open")))
      .orderBy(desc(schema.needsYou.resolvedAt))
      .limit(100),
  ]);
  const when = (d: Date) => `${clockTime(d, timeZone)} ${dayPhrase(d, timeZone, now)}`;
  const items: ActivityItem[] = [
    ...did.map((a) => ({ id: a.id, kind: "did" as const, summary: a.summary, at: a.at.toISOString(), when: when(a.at), source: a.kind })),
    ...decided
      .filter((n) => n.at)
      .map((n) => ({
        id: n.id,
        kind: n.status as "approved" | "declined" | "expired",
        summary: n.title,
        at: n.at!.toISOString(),
        when: when(n.at!),
      })),
  ];
  return items.sort((a, b) => b.at.localeCompare(a.at)).slice(0, 100);
}
