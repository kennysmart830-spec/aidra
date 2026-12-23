import "server-only";
import { MAIL_BUCKET_LABELS, sortThreads, type MailBucket, type MailSort } from "@aidra/core";
import { eq } from "drizzle-orm";
import { askClaudeOnce } from "./assistant-server";
import { db, schema } from "./db";
import { gmailAddress, listRecentThreads } from "./gmail";

export interface SortedThread {
  id: string;
  subject: string;
  from: string;
  lastAt: string;
  preview: string;
  bucket: MailBucket;
  bucketLabel: string;
  reason: string;
  source: MailSort["source"];
  chaseDue?: boolean;
  /** For Waiting on: who the user is waiting on (the people they wrote to last). */
  waitingOn?: string;
}

/**
 * The user's recent inbox, sorted into the four buckets (part 1.2,
 * groundwork). Rules sort the obvious threads; Claude Haiku sorts the rest
 * ("triage" in packages/core/src/models.ts, cost recorded in ai_usage); if no
 * AI answers, the safe fallback applies. Throws GmailNotConnected when Gmail
 * isn't connected.
 */
export async function sortedInbox(userId: string, { days = 7, max = 30 } = {}): Promise<SortedThread[]> {
  const [user] = await db
    .select({ name: schema.users.name, email: schema.users.email, timeZone: schema.users.timeZone })
    .from(schema.users)
    .where(eq(schema.users.id, userId));
  if (!user) return [];
  // Both addresses count as the user: the Aidra sign-in email and the connected Gmail address, which can differ.
  const [mailbox, threads] = await Promise.all([gmailAddress(userId), listRecentThreads(userId, { days, max })]);
  const userEmails = [...new Set([user.email, mailbox].filter(Boolean).map((e) => e.toLowerCase()))];
  const ctx = { userEmails, userName: user.name || user.email, now: new Date(), timeZone: user.timeZone };
  const sorts = await sortThreads(threads, ctx, (system, text) =>
    askClaudeOnce({ userId, job: "triage", system, user: text }),
  );
  return threads.map((t, i) => {
    const s = sorts[i]!;
    const last = t.messages[t.messages.length - 1];
    return {
      id: t.id,
      subject: t.subject,
      from: last ? (last.from.name ?? last.from.email) : "",
      lastAt: (last?.sentAt ?? new Date(0)).toISOString(),
      preview: last?.snippet ?? "",
      bucket: s.bucket,
      bucketLabel: MAIL_BUCKET_LABELS[s.bucket],
      reason: s.reason,
      source: s.source,
      ...(s.chaseDue !== undefined ? { chaseDue: s.chaseDue } : {}),
      ...(s.bucket === "waiting_on" && last && last.to.length > 0 ? { waitingOn: last.to.map((a) => a.name || a.email).join(", ") } : {}),
    };
  });
}
