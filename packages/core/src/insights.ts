/**
 * Decision search (idea 9) and the weekly time audit (idea 18): pure rules.
 * The open-loops tool (idea 1) reuses the inbox sort and task list.
 */
import { localDate, type CalEvent } from "./calendar";

// ---- decision search ----

export interface DecisionRecord {
  id: string;
  /** "approved", "declined", "expired", or "did" for something Aidra did. */
  outcome: string;
  text: string;
  at: Date;
}

const STOP = new Set(["the", "and", "for", "with", "what", "did", "why", "was", "were", "about", "that", "this", "our", "you", "your", "from", "when", "how", "who", "decide", "decided", "decision", "say", "said", "yes", "no"]);

/** The words of a question worth matching on ("why did we decline the Lagos offer?" → lagos, offer, decline). */
export function searchWords(query: string): string[] {
  return [...new Set(query.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length >= 3 && !STOP.has(w)))];
}

/**
 * Records matching the question, best first: the most words matched, then the
 * newest. A word matches a whole word or the start of one ("declin" in
 * "declined"), so "decline" finds "Declined". At most `max`.
 */
export function searchDecisions(records: readonly DecisionRecord[], query: string, max = 10): DecisionRecord[] {
  const words = searchWords(query);
  if (words.length === 0) return [];
  const stems = words.map((w) => (w.length > 5 ? w.slice(0, w.length - 2) : w));
  const scored = records
    .map((r) => {
      const tokens = `${r.text} ${r.outcome}`.toLowerCase().split(/[^a-z0-9]+/);
      const score = stems.filter((s) => tokens.some((t) => t.startsWith(s))).length;
      return { r, score };
    })
    .filter((x) => x.score > 0);
  scored.sort((a, b) => b.score - a.score || b.r.at.getTime() - a.r.at.getTime());
  return scored.slice(0, max).map((x) => x.r);
}

// ---- weekly time audit ----

export interface TimeAudit {
  /** The days counted, "YYYY-MM-DD", oldest first. */
  days: string[];
  meetingHours: number;
  focusHours: number;
  meetingCount: number;
  /** Meetings with at least one other person. */
  withOthers: number;
  /** Times a meeting started within 5 minutes of the previous one ending. */
  backToBack: number;
  /** The day with the most meeting time, and its hours. */
  busiestDay: { date: string; hours: number } | null;
  /** Weekday meeting hours that fell before 09:00 or after 18:00. */
  outsideHoursMeetingHours: number;
}

const hoursBetween = (a: Date, b: Date) => (b.getTime() - a.getTime()) / 3_600_000;
const round1 = (n: number) => Math.round(n * 10) / 10;

/**
 * Where the last 7 days went (the 7 days before `now`, in the user's time
 * zone). All-day and cancelled events don't count; focus blocks count as focus,
 * not meetings; overlapping meetings aren't double-counted for back-to-back.
 */
export function timeAudit(events: readonly CalEvent[], now: Date, timeZone: string): TimeAudit {
  const days: string[] = [];
  for (let i = 7; i >= 1; i--) days.push(localDate(new Date(now.getTime() - i * 86_400_000), timeZone));
  const inWindow = new Set(days);
  const counted = events.filter((e) => !e.allDay && !e.cancelled && inWindow.has(localDate(e.start, timeZone)) && e.end > e.start);
  const meetings = counted.filter((e) => !e.focus).sort((a, b) => a.start.getTime() - b.start.getTime());
  const focus = counted.filter((e) => e.focus);
  const perDay = new Map<string, number>();
  let outside = 0;
  const hourIn = (d: Date) =>
    Number(new Intl.DateTimeFormat("en-GB", { timeZone, hour: "numeric", hourCycle: "h23" }).format(d));
  const weekday = (d: Date) => new Intl.DateTimeFormat("en-GB", { timeZone, weekday: "short" }).format(d);
  for (const m of meetings) {
    const h = hoursBetween(m.start, m.end);
    const day = localDate(m.start, timeZone);
    perDay.set(day, (perDay.get(day) ?? 0) + h);
    const wd = weekday(m.start);
    if (wd !== "Sat" && wd !== "Sun" && (hourIn(m.start) < 9 || hourIn(m.start) >= 18)) outside += h;
  }
  let backToBack = 0;
  let lastEnd: Date | null = null;
  for (const m of meetings) {
    if (lastEnd && m.start.getTime() >= lastEnd.getTime() - 0 && m.start.getTime() - lastEnd.getTime() <= 5 * 60_000) backToBack++;
    if (!lastEnd || m.end > lastEnd) lastEnd = m.end;
  }
  let busiest: { date: string; hours: number } | null = null;
  for (const [date, hours] of perDay) if (!busiest || hours > busiest.hours) busiest = { date, hours: round1(hours) };
  return {
    days,
    meetingHours: round1(meetings.reduce((s, m) => s + hoursBetween(m.start, m.end), 0)),
    focusHours: round1(focus.reduce((s, f) => s + hoursBetween(f.start, f.end), 0)),
    meetingCount: meetings.length,
    withOthers: meetings.filter((m) => (m.attendees ?? []).some((a) => !a.self)).length,
    backToBack,
    busiestDay: busiest,
    outsideHoursMeetingHours: round1(outside),
  };
}
