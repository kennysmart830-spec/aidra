import "server-only";
import { needsSummary, parseSummaryAnswer, summarySystemPrompt, summaryUserPrompt, summaryVersion, type ThreadMessage } from "@aidra/core";
import { and, eq } from "drizzle-orm";
import { askClaudeOnce, NoBrainAvailable } from "./assistant-server";
import { db, schema } from "./db";
import { getThread, gmailAddress } from "./gmail";

export type SummaryResult =
  | { status: "short" } // the thread doesn't need a summary
  | { status: "ready"; summary: string; askedOfYou: string | null; cached: boolean }
  | { status: "unavailable"; reason: "unusable" | "ai_down" }; // no summary rather than a wrong one

/**
 * A short summary of one long thread (part 1.2, groundwork: no screen calls
 * this yet). Kept per thread and newest message, so an unchanged thread is
 * never summarised twice; Claude Haiku writes it (job "summary", cost in
 * ai_usage). Throws GmailNotConnected when Gmail isn't connected.
 */
export async function threadSummary(userId: string, threadId: string): Promise<SummaryResult> {
  const thread = await getThread(userId, threadId, { body: true });
  if (!needsSummary(thread)) return { status: "short" };
  const version = summaryVersion(thread);
  const [kept] = await db
    .select()
    .from(schema.threadSummaries)
    .where(and(eq(schema.threadSummaries.userId, userId), eq(schema.threadSummaries.threadId, threadId)));
  if (kept && kept.version === version) {
    return kept.summary
      ? { status: "ready", summary: kept.summary, askedOfYou: kept.askedOfYou, cached: true }
      : { status: "unavailable", reason: "unusable" };
  }

  const [user] = await db
    .select({ name: schema.users.name, email: schema.users.email, timeZone: schema.users.timeZone })
    .from(schema.users)
    .where(eq(schema.users.id, userId));
  const mailbox = await gmailAddress(userId);
  const userEmails = [...new Set([user?.email ?? "", mailbox].filter(Boolean).map((e) => e.toLowerCase()))];
  let answer: string;
  try {
    answer = await askClaudeOnce({
      userId,
      job: "summary",
      system: summarySystemPrompt(),
      user: summaryUserPrompt(thread as { subject: string; messages: ThreadMessage[] }, {
        userName: user?.name || user?.email || "the user",
        userEmails,
        timeZone: user?.timeZone ?? "UTC",
      }),
      maxTokens: 600,
    });
  } catch (error) {
    if (error instanceof NoBrainAvailable) return { status: "unavailable", reason: "ai_down" }; // not kept: try again later
    throw error;
  }
  const result = parseSummaryAnswer(answer, thread as { subject: string; messages: ThreadMessage[] });
  const row = { userId, threadId, version, summary: result?.summary ?? null, askedOfYou: result?.askedOfYou ?? null, createdAt: new Date() };
  await db
    .insert(schema.threadSummaries)
    .values(row)
    .onConflictDoUpdate({
      target: [schema.threadSummaries.userId, schema.threadSummaries.threadId],
      set: { version: row.version, summary: row.summary, askedOfYou: row.askedOfYou, createdAt: row.createdAt },
    });
  return result ? { status: "ready", ...result, cached: false } : { status: "unavailable", reason: "unusable" };
}
