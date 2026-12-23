/**
 * Pre-meeting brief (idea 2) and "while you were away" catch-up (idea 3): the
 * facts Aidra gathers for each. The assistant turns them into a short brief;
 * these rules decide which meeting, which emails and which items count.
 */
import type { CalEvent } from "./calendar";
import type { MailThread } from "./mail";

/** The meeting a brief is for: the one under way (started up to 10 minutes ago) or the next one today or later. */
export function pickNextMeeting(events: readonly CalEvent[], now: Date): CalEvent | null {
  const timed = events.filter((e) => !e.allDay && !e.focus && !e.cancelled && e.end > now && e.start.getTime() >= now.getTime() - 10 * 60_000);
  timed.sort((a, b) => a.start.getTime() - b.start.getTime());
  return timed[0] ?? null;
}

/** The other people at a meeting (not the user), by email, lower case. */
export function otherPeople(event: CalEvent): { email: string; name?: string }[] {
  return (event.attendees ?? [])
    .filter((a) => !a.self && a.email.includes("@"))
    .map((a) => ({ email: a.email.toLowerCase(), ...(a.name ? { name: a.name } : {}) }));
}

export interface ThreadFact {
  threadId: string;
  subject: string;
  lastAt: Date;
  /** Who wrote the newest message: "you" or their name or address. */
  lastFrom: string;
  snippet: string;
}

/**
 * Recent email threads with any of these people (as sender or recipient),
 * newest first, at most `max`. `selfEmails` are the user's own addresses.
 */
export function threadsWith(threads: readonly MailThread[], people: readonly string[], selfEmails: readonly string[], max = 5): ThreadFact[] {
  const wanted = new Set(people.map((p) => p.toLowerCase()));
  const self = new Set(selfEmails.map((p) => p.toLowerCase()));
  if (wanted.size === 0) return [];
  const facts: ThreadFact[] = [];
  for (const t of threads) {
    const involved = t.messages.some((m) =>
      [m.from, ...m.to, ...m.cc].some((a) => wanted.has(a.email.toLowerCase())),
    );
    const last = t.messages[t.messages.length - 1];
    if (!involved || !last) continue;
    const fromSelf = self.has(last.from.email.toLowerCase());
    facts.push({
      threadId: t.id,
      subject: t.subject,
      lastAt: last.sentAt,
      lastFrom: fromSelf ? "you" : last.from.name || last.from.email,
      snippet: last.snippet.slice(0, 200),
    });
  }
  return facts.sort((a, b) => b.lastAt.getTime() - a.lastAt.getTime()).slice(0, max);
}

/** Words in a task or card that point at a person: their name's first word, or their address before the @. */
export function mentionsPerson(text: string, person: { email: string; name?: string }): boolean {
  const words = new Set(text.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length >= 3));
  const first = person.name?.trim().split(/\s+/)[0]?.toLowerCase();
  const local = person.email.split("@")[0]!.toLowerCase().split(/[._-]/)[0]!;
  return Boolean((first && first.length >= 3 && words.has(first)) || (local.length >= 3 && words.has(local)));
}

/** The catch-up window: 1 to 168 hours back (a week), 12 by default. */
export function catchUpSince(hours: unknown, now: Date): { ok: true; since: Date; hours: number } | { ok: false; error: string } {
  if (hours === undefined || hours === null) return { ok: true, since: new Date(now.getTime() - 12 * 3_600_000), hours: 12 };
  if (typeof hours !== "number" || !Number.isFinite(hours) || hours < 1 || hours > 168)
    return { ok: false, error: "hours must be a number from 1 to 168 (a week)." };
  const h = Math.round(hours);
  return { ok: true, since: new Date(now.getTime() - h * 3_600_000), hours: h };
}
