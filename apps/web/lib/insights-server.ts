import "server-only";
import { DEFAULT_WORKING_HOURS, searchDecisions, timeAudit, timeSince, type DecisionRecord } from "@aidra/core";
import { and, desc, eq, ne } from "drizzle-orm";
import { db, schema } from "./db";
import { listEvents } from "./google-calendar";
import { sortedInbox } from "./mail-triage-server";
import { listTasks } from "./tasks-server";

/** Close the loop (idea 1), decision search (idea 9) and the weekly time audit (idea 18). */

export class InsightProblem extends Error {}

/** Promises the user made (tasks that came from their email) and threads where they're waiting on someone. */
export async function openLoops(userId: string, now = new Date()) {
  const [tasks, threads] = await Promise.all([listTasks(userId, now), sortedInbox(userId, { days: 14, max: 50 })]);
  const promises = tasks.filter((t) => t.source.startsWith("email:"));
  const waiting = threads.filter((t) => t.bucket === "waiting_on");
  return {
    youPromised: promises.map((t) => ({ title: t.title, due: t.dueText, overdue: t.overdue })),
    othersOweYou: waiting.map((t) => ({
      subject: t.subject,
      waitingOn: t.waitingOn ?? "the people you wrote to",
      lastMessage: timeSince(new Date(t.lastAt), now),
      timeToChase: Boolean(t.chaseDue),
      threadId: t.id,
    })),
    ...(promises.length === 0 && waiting.length === 0 ? { note: "Nothing open: no promises from your email, and nobody you're waiting on in the last 14 days." } : {}),
  };
}

/** Decisions in Needs you (approved, declined, expired) and what Aidra did, matched to the question. */
export async function findDecisions(userId: string, query: unknown) {
  if (typeof query !== "string" || query.trim().length < 2 || query.length > 200) throw new InsightProblem("query must be 2 to 200 characters.");
  const [cards, done] = await Promise.all([
    db
      .select({ id: schema.needsYou.id, title: schema.needsYou.title, detail: schema.needsYou.detail, status: schema.needsYou.status, at: schema.needsYou.resolvedAt })
      .from(schema.needsYou)
      .where(and(eq(schema.needsYou.userId, userId), ne(schema.needsYou.status, "open")))
      .orderBy(desc(schema.needsYou.resolvedAt))
      .limit(500),
    db
      .select({ id: schema.actions.id, summary: schema.actions.summary, at: schema.actions.createdAt })
      .from(schema.actions)
      .where(eq(schema.actions.userId, userId))
      .orderBy(desc(schema.actions.createdAt))
      .limit(500),
  ]);
  const records: DecisionRecord[] = [
    ...cards.filter((c) => c.at).map((c) => ({ id: c.id, outcome: c.status, text: `${c.title} ${c.detail ?? ""}`.trim(), at: c.at! })),
    ...done.map((a) => ({ id: a.id, outcome: "did", text: a.summary, at: a.at })),
  ];
  const found = searchDecisions(records, query);
  return {
    matches: found.map((r) => ({
      what: r.text,
      outcome: r.outcome === "did" ? "done by Aidra" : r.outcome === "approved" ? "you approved" : r.outcome === "declined" ? "you said no" : "expired without an answer",
      on: r.at.toISOString().slice(0, 10),
    })),
    ...(found.length === 0 ? { note: "Nothing recorded matches. Reasons are not recorded yet, only what was decided." } : { note: "Reasons are not recorded yet, only what was decided and when." }),
  };
}

/** The last 7 days from the calendar. */
export async function weekAudit(userId: string, timeZone: string, now = new Date()) {
  const events = await listEvents(userId, { start: new Date(now.getTime() - 8 * 86_400_000), end: now });
  // Settings have no working hours yet (only wake and sleep times), so the usual 09:00 to 18:00.
  return timeAudit(events, now, timeZone, DEFAULT_WORKING_HOURS);
}
