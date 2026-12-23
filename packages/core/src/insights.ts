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
  /** Time in meetings (events with at least one other person); overlapping meetings count once. */
  meetingHours: number;
  focusHours: number;
  meetingCount: number;
  /** Meetings with at least one other person (every counted meeting has one). */
  withOthers: number;
  /** Events with nobody else (gym, travel, a block for yourself, not marked as focus): not meetings. */
  soloBlocks: number;
  soloHours: number;
  /** Times a meeting started within 5 minutes of the previous one ending. */
  backToBack: number;
  /** The day with the most meeting time, and its hours. */
  busiestDay: { date: string; hours: number } | null;
  /** Meeting time on weekdays outside the working hours (only the part that falls outside). */
  outsideHoursMeetingHours: number;
  /** The working hours used, e.g. "09:00–18:00". */
  workingHours: string;
}

/** Working hours as whole hours of the day, start inclusive, end exclusive. */
export interface WorkingHours {
  start: number;
  end: number;
}

export const DEFAULT_WORKING_HOURS: WorkingHours = { start: 9, end: 18 };

const hoursBetween = (a: Date, b: Date) => (b.getTime() - a.getTime()) / 3_600_000;
const round1 = (n: number) => Math.round(n * 10) / 10;
const pad = (n: number) => String(n).padStart(2, "0");

/** Joins overlapping or touching time ranges, so time is never counted twice. */
export function mergeRanges(ranges: ReadonlyArray<{ start: Date; end: Date }>): Array<{ start: Date; end: Date }> {
  const sorted = [...ranges].filter((r) => r.end > r.start).sort((a, b) => a.start.getTime() - b.start.getTime());
  const out: Array<{ start: Date; end: Date }> = [];
  for (const r of sorted) {
    const last = out[out.length - 1];
    if (last && r.start <= last.end) {
      if (r.end > last.end) last.end = r.end;
    } else out.push({ start: r.start, end: r.end });
  }
  return out;
}

/**
 * Where the last 7 days went (the 7 days before `now`, in the user's time
 * zone). All-day and cancelled events don't count; focus blocks count as
 * focus; events with nobody else are solo blocks, not meetings. Overlapping
 * meetings count once, and each minute is put on the day and side of the
 * working hours it falls in.
 */
export function timeAudit(
  events: readonly CalEvent[],
  now: Date,
  timeZone: string,
  working: WorkingHours = DEFAULT_WORKING_HOURS,
): TimeAudit {
  const days: string[] = [];
  for (let i = 7; i >= 1; i--) days.push(localDate(new Date(now.getTime() - i * 86_400_000), timeZone));
  const inWindow = new Set(days);
  const counted = events.filter((e) => !e.allDay && !e.cancelled && inWindow.has(localDate(e.start, timeZone)) && e.end > e.start);
  const withOthers = (e: CalEvent) => (e.attendees ?? []).some((a) => !a.self);
  const meetings = counted.filter((e) => !e.focus && withOthers(e)).sort((a, b) => a.start.getTime() - b.start.getTime());
  const solo = counted.filter((e) => !e.focus && !withOthers(e));
  const focus = mergeRanges(counted.filter((e) => e.focus));
  const merged = mergeRanges(meetings);

  // Walk the merged meeting time minute by minute (a week is at most 10,080 minutes), putting each minute on its
  // local day and inside or outside the working hours.
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone, weekday: "short", hour: "numeric", hourCycle: "h23" });
  const perDay = new Map<string, number>();
  let outsideMinutes = 0;
  for (const r of merged) {
    for (let t = r.start.getTime(); t < r.end.getTime(); t += 60_000) {
      const d = new Date(t);
      const day = localDate(d, timeZone);
      perDay.set(day, (perDay.get(day) ?? 0) + 1);
      const p = parts.formatToParts(d);
      const wd = p.find((x) => x.type === "weekday")?.value;
      const hour = Number(p.find((x) => x.type === "hour")?.value);
      if (wd !== "Sat" && wd !== "Sun" && (hour < working.start || hour >= working.end)) outsideMinutes++;
    }
  }

  let backToBack = 0;
  let lastEnd: Date | null = null;
  for (const m of meetings) {
    if (lastEnd && m.start.getTime() >= lastEnd.getTime() && m.start.getTime() - lastEnd.getTime() <= 5 * 60_000) backToBack++;
    if (!lastEnd || m.end > lastEnd) lastEnd = m.end;
  }
  let busiest: { date: string; hours: number } | null = null;
  for (const [date, minutes] of perDay) if (!busiest || minutes / 60 > busiest.hours) busiest = { date, hours: round1(minutes / 60) };
  return {
    days,
    meetingHours: round1(merged.reduce((s, m) => s + hoursBetween(m.start, m.end), 0)),
    focusHours: round1(focus.reduce((s, f) => s + hoursBetween(f.start, f.end), 0)),
    meetingCount: meetings.length,
    withOthers: meetings.length,
    soloBlocks: solo.length,
    soloHours: round1(mergeRanges(solo).reduce((s, m) => s + hoursBetween(m.start, m.end), 0)),
    backToBack,
    busiestDay: busiest,
    outsideHoursMeetingHours: round1(outsideMinutes / 60),
    workingHours: `${pad(working.start)}:00–${pad(working.end)}:00`,
  };
}

/** How long ago, in plain words: "40 minutes ago", "5 hours ago", "yesterday", "3 days ago". */
export function timeSince(then: Date, now: Date): string {
  const minutes = Math.max(0, Math.floor((now.getTime() - then.getTime()) / 60_000));
  if (minutes < 1) return "just now";
  if (minutes < 60) return minutes === 1 ? "1 minute ago" : `${minutes} minutes ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return hours === 1 ? "1 hour ago" : `${hours} hours ago`;
  const days = Math.floor(hours / 24);
  return days === 1 ? "yesterday" : `${days} days ago`;
}
