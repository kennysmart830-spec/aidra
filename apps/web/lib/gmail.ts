import "server-only";
import { GMAIL_READ_SCOPE, parseAddressList, type MailMessage, type MailThread } from "@aidra/core";
import { and, eq } from "drizzle-orm";
import { headers } from "next/headers";
import { auth } from "./auth";
import { db, schema } from "./db";

/**
 * Read-only Gmail (part 1.2, groundwork: not on any screen yet, and sign-in
 * doesn't ask for Gmail access yet; that waits for the owner's step in Google
 * Cloud). Aidra never sends, deletes or changes mail through this file.
 *
 * Test seam: against a local test database only, AIDRA_TEST_GMAIL_API and
 * AIDRA_TEST_GMAIL_TOKEN point it at a fake Gmail (scripts/fake-gmail.mjs).
 * Ignored everywhere else.
 */
const testMode =
  Boolean(process.env.AIDRA_TEST_GMAIL_API && process.env.AIDRA_TEST_GMAIL_TOKEN) &&
  /@(localhost|127\.0\.0\.1)(:\d+)?\//.test(process.env.DATABASE_URL ?? "");

const API = testMode ? process.env.AIDRA_TEST_GMAIL_API! : "https://gmail.googleapis.com/gmail/v1";

export class GmailNotConnected extends Error {
  constructor() {
    super("Gmail is not connected.");
  }
}

export class GmailApiError extends Error {
  constructor(
    public status: number,
    message: string,
    /** True when Gmail asked Aidra to slow down (a rate limit), not a lost connection. */
    public rateLimited = false,
  ) {
    super(message);
  }
}

/** Gmail's reasons for refusing because of too many requests (it sends them as 403 or 429). */
const RATE_LIMIT_REASONS = new Set(["rateLimitExceeded", "userRateLimitExceeded"]);

/** The user's Google account row, if it has read access to Gmail. */
export async function gmailAccount(userId: string): Promise<{ id: string; accountId: string } | null> {
  const rows = await db
    .select({ id: schema.accounts.id, accountId: schema.accounts.accountId, scope: schema.accounts.scope })
    .from(schema.accounts)
    .where(and(eq(schema.accounts.userId, userId), eq(schema.accounts.providerId, "google")));
  const withMail = rows.find((r) => (r.scope ?? "").includes(GMAIL_READ_SCOPE));
  return withMail ? { id: withMail.id, accountId: withMail.accountId } : null;
}

async function accessToken(userId: string): Promise<string> {
  const account = await gmailAccount(userId);
  if (!account) throw new GmailNotConnected();
  if (testMode) return process.env.AIDRA_TEST_GMAIL_TOKEN!;
  const result = await auth.api.getAccessToken({ body: { accountId: account.id, userId }, headers: await headers() });
  if (!result?.accessToken) throw new GmailNotConnected();
  return result.accessToken;
}

/** GET only: this client can't change anything in the mailbox. */
async function gmail<T>(userId: string, path: string): Promise<T> {
  const token = await accessToken(userId);
  const res = await fetch(`${API}${path}`, { headers: { authorization: `Bearer ${token}` }, cache: "no-store" });
  const body = (await res.json().catch(() => ({}))) as { error?: { message?: string; errors?: { reason?: string }[] } } & T;
  if (!res.ok) {
    const rateLimited =
      res.status === 429 || (res.status === 403 && (body.error?.errors ?? []).some((e) => RATE_LIMIT_REASONS.has(e.reason ?? "")));
    if (rateLimited) throw new GmailApiError(res.status, "Gmail is busy just now. Please try again in a minute.", true);
    if (res.status === 401 || res.status === 403) throw new GmailNotConnected();
    throw new GmailApiError(res.status, body.error?.message ?? `Gmail error ${res.status}`);
  }
  return body;
}

interface GmailHeader {
  name: string;
  value: string;
}

interface GmailPart {
  mimeType?: string;
  headers?: GmailHeader[];
  body?: { data?: string; size?: number };
  parts?: GmailPart[];
}

interface GmailMessage {
  id: string;
  threadId: string;
  labelIds?: string[];
  snippet?: string;
  internalDate?: string;
  payload?: GmailPart;
}

/** The headers Aidra reads to sort mail. */
const METADATA_HEADERS = ["From", "To", "Cc", "Subject", "Date", "List-Unsubscribe", "List-Id", "Precedence", "Auto-Submitted"];

const header = (m: GmailMessage, name: string) =>
  m.payload?.headers?.find((h) => h.name.toLowerCase() === name.toLowerCase())?.value;

/** Gmail's preview text comes with HTML entities (&#39;, &amp;); turn them back into characters. */
export function decodeEntities(text: string): string {
  return text
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n: string) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

/** The plain-text body of a message (the first text/plain part), shortened. Empty when there is none. */
function plainText(part: GmailPart | undefined, max = 20_000): string {
  if (!part) return "";
  if (part.mimeType === "text/plain" && part.body?.data) return Buffer.from(part.body.data, "base64url").toString("utf8").slice(0, max);
  for (const p of part.parts ?? []) {
    const t = plainText(p, max);
    if (t) return t;
  }
  return "";
}

export function fromGmail(m: GmailMessage): MailMessage & { body?: string } {
  const sentAt = m.internalDate ? new Date(Number(m.internalDate)) : new Date(header(m, "Date") ?? 0);
  const body = plainText(m.payload);
  return {
    id: m.id,
    threadId: m.threadId,
    from: parseAddressList(header(m, "From"))[0] ?? { email: "" },
    to: parseAddressList(header(m, "To")),
    cc: parseAddressList(header(m, "Cc")),
    subject: header(m, "Subject") ?? "(no subject)",
    snippet: decodeEntities(m.snippet ?? ""),
    sentAt,
    labels: m.labelIds ?? [],
    bulk: {
      ...(header(m, "List-Unsubscribe") ? { listUnsubscribe: true } : {}),
      ...(header(m, "List-Id") ? { listId: header(m, "List-Id") } : {}),
      ...(header(m, "Precedence") ? { precedence: header(m, "Precedence") } : {}),
      ...(header(m, "Auto-Submitted") ? { autoSubmitted: header(m, "Auto-Submitted") } : {}),
    },
    ...(body ? { body } : {}),
  };
}

/** The address of the connected Gmail account (it can differ from the Aidra sign-in email). */
export async function gmailAddress(userId: string): Promise<string> {
  const profile = await gmail<{ emailAddress?: string }>(userId, "/users/me/profile");
  return profile.emailAddress ?? "";
}

/**
 * One thread. With `body: false` (the default) only the headers and a short
 * preview come back, which is all sorting needs; `body: true` adds each
 * message's plain-text body.
 */
export async function getThread(userId: string, threadId: string, { body = false } = {}): Promise<MailThread> {
  const query = body
    ? "format=full"
    : `format=metadata&${METADATA_HEADERS.map((h) => `metadataHeaders=${encodeURIComponent(h)}`).join("&")}`;
  const t = await gmail<{ id: string; messages?: GmailMessage[] }>(userId, `/users/me/threads/${encodeURIComponent(threadId)}?${query}`);
  const messages = (t.messages ?? []).map(fromGmail).sort((a, b) => a.sentAt.getTime() - b.sentAt.getTime());
  return { id: t.id, subject: messages[0]?.subject ?? "(no subject)", messages };
}

/**
 * Recent inbox threads, newest first (default: the last 7 days, at most 30),
 * read with headers and previews only.
 */
export async function listRecentThreads(userId: string, { days = 7, max = 30 } = {}): Promise<MailThread[]> {
  const q = encodeURIComponent(`in:inbox newer_than:${Math.max(1, Math.floor(days))}d`);
  const list = await gmail<{ threads?: { id: string }[] }>(userId, `/users/me/threads?maxResults=${Math.min(100, Math.max(1, max))}&q=${q}`);
  const ids = (list.threads ?? []).map((t) => t.id);
  // A few at a time, to stay well within Gmail's limits.
  const threads: MailThread[] = [];
  for (let i = 0; i < ids.length; i += 5) {
    threads.push(...(await Promise.all(ids.slice(i, i + 5).map((id) => getThread(userId, id)))));
  }
  return threads;
}

/**
 * Messages the user sent in the last `days` days (default 7), oldest first,
 * with their plain-text bodies. Read-only, like everything here.
 */
export async function listSentMessages(userId: string, { days = 7, max = 50 } = {}): Promise<(MailMessage & { body?: string })[]> {
  const q = encodeURIComponent(`in:sent newer_than:${Math.max(1, Math.floor(days))}d`);
  const list = await gmail<{ threads?: { id: string }[] }>(userId, `/users/me/threads?maxResults=${Math.min(100, Math.max(1, max))}&q=${q}`);
  const ids = (list.threads ?? []).map((t) => t.id);
  const since = Date.now() - days * 86_400_000;
  const out: (MailMessage & { body?: string })[] = [];
  for (let i = 0; i < ids.length; i += 5) {
    const threads = await Promise.all(ids.slice(i, i + 5).map((id) => getThread(userId, id, { body: true })));
    for (const t of threads)
      for (const m of t.messages) if (m.labels.includes("SENT") && m.sentAt.getTime() >= since) out.push(m as MailMessage & { body?: string });
  }
  return out.sort((a, b) => a.sentAt.getTime() - b.sentAt.getTime());
}
