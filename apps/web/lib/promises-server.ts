import "server-only";
import {
  dueAtEndOfDay,
  isStale,
  parsePromisesAnswer,
  promiseCard,
  promiseKey,
  promisesSystemPrompt,
  promisesUserPrompt,
  type SentMail,
} from "@aidra/core";
import { and, eq, inArray } from "drizzle-orm";
import { askClaudeOnce, NoBrainAvailable } from "./assistant-server";
import { askUser } from "./calendar-actions";
import { db, schema } from "./db";
import { gmailAddress, listSentMessages } from "./gmail";

const JOB = "promises";
/** Sent messages per AI request (bodies are longer than inbox previews). */
const BATCH = 10;

export interface PromiseScan {
  /** Sent messages read by the AI this time. */
  read: number;
  /** Messages left for next time because the AI couldn't answer. */
  leftForLater: number;
  /** Cards put in "Needs you" (or already there for the same promise). */
  suggested: { needsYouId: string; title: string }[];
}

/**
 * Promises in the user's sent mail become suggested tasks (part 1.3,
 * groundwork: no screen calls this yet). Reads only sent mail from the last 7
 * days (read-only); each message goes to Claude Haiku once ("extract", cost in
 * ai_usage); each promise becomes one "Needs you" card ("Add a task: …?"),
 * asked once ever; approving it adds the task with source "email:<messageId>".
 * Throws GmailNotConnected when Gmail isn't connected.
 */
export async function suggestTasksFromPromises(userId: string, now = new Date()): Promise<PromiseScan> {
  const [user] = await db
    .select({ name: schema.users.name, email: schema.users.email, timeZone: schema.users.timeZone })
    .from(schema.users)
    .where(eq(schema.users.id, userId));
  if (!user) return { read: 0, leftForLater: 0, suggested: [] };
  const [mailbox, sent] = await Promise.all([gmailAddress(userId), listSentMessages(userId, { days: 7 })]);
  const me = new Set([user.email, mailbox].filter(Boolean).map((e) => e.toLowerCase()));
  const mine = sent.filter((m) => me.has(m.from.email.toLowerCase()));
  if (mine.length === 0) return { read: 0, leftForLater: 0, suggested: [] };

  const done = await db
    .select({ messageId: schema.processedMessages.messageId })
    .from(schema.processedMessages)
    .where(
      and(
        eq(schema.processedMessages.userId, userId),
        eq(schema.processedMessages.job, JOB),
        inArray(
          schema.processedMessages.messageId,
          mine.map((m) => m.id),
        ),
      ),
    );
  const seen = new Set(done.map((d) => d.messageId));
  const fresh: SentMail[] = mine
    .filter((m) => !seen.has(m.id))
    .map((m) => ({ id: m.id, to: [...m.to, ...m.cc], subject: m.subject, sentAt: m.sentAt, text: m.body ?? m.snippet }));

  const scan: PromiseScan = { read: 0, leftForLater: 0, suggested: [] };
  const ctx = { userName: user.name || user.email, timeZone: user.timeZone };
  for (let i = 0; i < fresh.length; i += BATCH) {
    const batch = fresh.slice(i, i + BATCH);
    let found;
    try {
      found = parsePromisesAnswer(
        await askClaudeOnce({ userId, job: "extract", system: promisesSystemPrompt(), user: promisesUserPrompt(batch, ctx) }),
        batch,
        user.timeZone,
      );
    } catch (error) {
      if (!(error instanceof NoBrainAvailable)) throw error;
      found = null;
    }
    if (found === null) {
      // No usable answer: no tasks (never a guess), and these messages are read again next time.
      scan.leftForLater += batch.length;
      continue;
    }
    for (const p of found) {
      if (isStale(p.due, now, user.timeZone)) continue;
      const message = batch.find((m) => m.id === p.messageId)!;
      const card = promiseCard(p, message, now, user.timeZone);
      const id = await askUser(userId, "remind_self", card.title, card.detail, {
        kind: "task.create",
        key: promiseKey(p),
        task: {
          title: p.title,
          notes: card.detail,
          ...(p.due ? { dueAt: dueAtEndOfDay(p.due, user.timeZone).toISOString() } : {}),
          source: `email:${p.messageId}`,
        },
      });
      scan.suggested.push({ needsYouId: id, title: card.title });
    }
    await db
      .insert(schema.processedMessages)
      .values(batch.map((m) => ({ userId, job: JOB, messageId: m.id })))
      .onConflictDoNothing();
    scan.read += batch.length;
  }
  return scan;
}
