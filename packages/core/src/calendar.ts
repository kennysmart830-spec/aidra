/**
 * Calendar rules: days in the user's time zone, clashes, back-to-back
 * meetings and finding free time. Pure functions, shared by server and apps.
 */

export interface Attendee {
  email: string;
  name?: string;
  self?: boolean;
  responseStatus?: "needsAction" | "declined" | "tentative" | "accepted";
}

export interface CalEvent {
  id: string;
  title: string;
  start: Date;
  end: Date;
  allDay?: boolean;
  location?: string;
  meetingLink?: string;
  attendees?: Attendee[];
  /** True when the user organises it (so Aidra may move it, with approval if others are invited). */
  organizerSelf?: boolean;
  /** A focus block Aidra added and protects: when something clashes with it, Aidra moves the other event. */
  focus?: boolean;
  /** Already cancelled (Google still returns a cancelled event for a while when asked for it by id). */
  cancelled?: boolean;
}

export interface Interval {
  start: Date;
  end: Date;
}

/** Minutes the time zone is ahead of UTC at a moment (London in summer: 60; New York in winter: -300). */
export function timeZoneOffsetMinutes(at: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(at);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
  return Math.round((asUtc - Math.floor(at.getTime() / 1000) * 1000) / 60_000);
}

/** The calendar date (YYYY-MM-DD) of a moment in a time zone. */
export function localDate(at: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(at);
}

/**
 * The day of a moment in plain words, for messages to the user: "today",
 * "tomorrow", or "on Wednesday 23 December" (with the year when it isn't this year).
 */
export function dayPhrase(at: Date, timeZone: string, now: Date = new Date()): string {
  const day = localDate(at, timeZone);
  const today = localDate(now, timeZone);
  if (day === today) return "today";
  const next = new Date(`${today}T12:00:00Z`);
  next.setUTCDate(next.getUTCDate() + 1);
  if (day === next.toISOString().slice(0, 10)) return "tomorrow";
  const sameYear = day.slice(0, 4) === today.slice(0, 4);
  const words = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    weekday: "long",
    day: "numeric",
    month: "long",
    ...(sameYear ? {} : { year: "numeric" }),
  }).format(at);
  return `on ${words.replace(",", "")}`;
}

/** The same, starting a sentence: "Today", "Tomorrow", "On Wednesday 23 December". */
export function dayPhraseStart(at: Date, timeZone: string, now: Date = new Date()): string {
  const p = dayPhrase(at, timeZone, now);
  return p.charAt(0).toUpperCase() + p.slice(1);
}

/** A wall-clock time on a date in a time zone, as a real moment. */
export function zonedTime(date: string, hour: number, minute: number, timeZone: string): Date {
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  const guess = new Date(Date.UTC(y, m - 1, d, hour, minute));
  // Two passes handle days when the clocks change.
  const first = new Date(guess.getTime() - timeZoneOffsetMinutes(guess, timeZone) * 60_000);
  return new Date(guess.getTime() - timeZoneOffsetMinutes(first, timeZone) * 60_000);
}

/** Start and end of the user's day containing `at`. */
export function dayBounds(at: Date, timeZone: string): Interval {
  const date = localDate(at, timeZone);
  const start = zonedTime(date, 0, 0, timeZone);
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  const next = new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
  return { start, end: zonedTime(next, 0, 0, timeZone) };
}

/** "09:30" in the user's time zone. */
export function clockTime(at: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(at);
}

const declinedBySelf = (e: CalEvent) => e.attendees?.some((a) => a.self && a.responseStatus === "declined") ?? false;

/** Events that take up the user's time: timed, not declined. Sorted by start. */
export function busyEvents(events: readonly CalEvent[]): CalEvent[] {
  return events
    .filter((e) => !e.allDay && !declinedBySelf(e) && e.end > e.start)
    .sort((a, b) => a.start.getTime() - b.start.getTime() || a.end.getTime() - b.end.getTime());
}

export interface Clash {
  first: CalEvent;
  second: CalEvent;
  overlapMinutes: number;
}

/** Every pair of events that overlap. */
export function findClashes(events: readonly CalEvent[]): Clash[] {
  const list = busyEvents(events);
  const clashes: Clash[] = [];
  for (let i = 0; i < list.length; i++) {
    for (let j = i + 1; j < list.length; j++) {
      const a = list[i]!;
      const b = list[j]!;
      if (b.start >= a.end) break; // sorted by start: nothing later overlaps a
      const overlap = (Math.min(a.end.getTime(), b.end.getTime()) - b.start.getTime()) / 60_000;
      if (overlap > 0) clashes.push({ first: a, second: b, overlapMinutes: Math.round(overlap) });
    }
  }
  return clashes;
}

export interface BackToBack {
  before: CalEvent;
  after: CalEvent;
  gapMinutes: number;
}

/** Meetings with less than `minGap` minutes between them (no time to breathe, travel or prepare). */
export function backToBack(events: readonly CalEvent[], minGap = 5): BackToBack[] {
  const list = busyEvents(events);
  const out: BackToBack[] = [];
  for (let i = 0; i + 1 < list.length; i++) {
    const before = list[i]!;
    const after = list[i + 1]!;
    const gap = (after.start.getTime() - before.end.getTime()) / 60_000;
    if (gap >= 0 && gap < minGap) out.push({ before, after, gapMinutes: Math.round(gap) });
  }
  return out;
}

/** A suggested short break between back-to-back meetings: one meeting you organise gets a little shorter. */
export interface BufferSuggestion {
  /** The meeting to shorten. */
  event: CalEvent;
  /** The other meeting of the pair. */
  other: CalEvent;
  start: Date;
  end: Date;
  /** Minutes of break there will be between the two. */
  bufferMinutes: number;
  /** Which end of the meeting moves. */
  trim: "end" | "start";
}

/**
 * For back-to-back meetings, suggests a break of 5 minutes (10 after a meeting
 * of an hour or more) by ending the first meeting earlier, or, if you don't
 * organise the first, starting the second later. Only meetings you organise
 * are touched, never a protected focus block, and never one that would be left
 * shorter than 20 minutes.
 */
export function suggestBuffer(pair: BackToBack): BufferSuggestion | null {
  const lengthOf = (e: CalEvent) => (e.end.getTime() - e.start.getTime()) / 60_000;
  const bufferMinutes = lengthOf(pair.before) >= 60 ? 10 : 5;
  const cut = (bufferMinutes - pair.gapMinutes) * 60_000;
  if (cut <= 0) return null;
  // A protected focus block is never trimmed: it is already time away from meetings.
  const fits = (e: CalEvent) => !e.allDay && !e.focus && lengthOf(e) - cut / 60_000 >= 20;
  if (pair.before.organizerSelf && fits(pair.before)) {
    return {
      event: pair.before,
      other: pair.after,
      start: pair.before.start,
      end: new Date(pair.before.end.getTime() - cut),
      bufferMinutes,
      trim: "end",
    };
  }
  if (pair.after.organizerSelf && fits(pair.after)) {
    return {
      event: pair.after,
      other: pair.before,
      start: new Date(pair.after.start.getTime() + cut),
      end: pair.after.end,
      bufferMinutes,
      trim: "start",
    };
  }
  return null;
}

/** Merges overlapping intervals. */
export function mergeIntervals(intervals: readonly Interval[]): Interval[] {
  const sorted = [...intervals].filter((i) => i.end > i.start).sort((a, b) => a.start.getTime() - b.start.getTime());
  const out: Interval[] = [];
  for (const i of sorted) {
    const last = out[out.length - 1];
    if (last && i.start <= last.end) {
      if (i.end > last.end) last.end = i.end;
    } else out.push({ start: new Date(i.start), end: new Date(i.end) });
  }
  return out;
}

/**
 * Free slots of `minutes` length inside `window`, avoiding everyone's busy
 * times (pass all attendees' busy intervals together). Slots start on
 * `stepMinutes` boundaries; at most `limit` are returned, earliest first.
 */
export function freeSlots(
  busy: readonly Interval[],
  window: Interval,
  minutes: number,
  options: { stepMinutes?: number; limit?: number; bufferMinutes?: number } = {},
): Interval[] {
  const step = (options.stepMinutes ?? 15) * 60_000;
  const length = minutes * 60_000;
  const buffer = (options.bufferMinutes ?? 0) * 60_000;
  const limit = options.limit ?? 5;
  const blocked = mergeIntervals(
    busy.map((b) => ({ start: new Date(b.start.getTime() - buffer), end: new Date(b.end.getTime() + buffer) })),
  );
  const slots: Interval[] = [];
  let t = Math.ceil(window.start.getTime() / step) * step;
  while (t + length <= window.end.getTime() && slots.length < limit) {
    const s = t;
    const e = t + length;
    const hit = blocked.find((b) => b.start.getTime() < e && b.end.getTime() > s);
    if (hit) {
      t = Math.ceil(hit.end.getTime() / step) * step;
      continue;
    }
    slots.push({ start: new Date(s), end: new Date(e) });
    t += step;
  }
  return slots;
}

/** True when moving or changing this event affects other people (so it needs approval). */
export function affectsOthers(event: Pick<CalEvent, "attendees">): boolean {
  return (event.attendees ?? []).some((a) => !a.self);
}

/** Google permissions Aidra asks for to read and change the calendar. */
export const GOOGLE_CALENDAR_SCOPES = [
  "https://www.googleapis.com/auth/calendar.events",
  "https://www.googleapis.com/auth/calendar.freebusy",
] as const;

/** One line of the Today timeline, the same on web and phone. */
export interface TimelineRow {
  id: string;
  time: string;
  title: string;
  detail: string;
  /** The next event still to come (or happening now). */
  highlight?: boolean;
  /** Already over: shown faded. */
  past?: boolean;
  /** Video call link, while the event is not over. */
  joinUrl?: string;
}

function durationLabel(e: CalEvent): string {
  const m = Math.round((e.end.getTime() - e.start.getTime()) / 60_000);
  return m < 60 ? `${m} min` : m % 60 === 0 ? `${m / 60} h` : `${Math.floor(m / 60)} h ${m % 60} min`;
}

/** Turns the day's events into timeline rows in the user's time zone. */
export function timelineRows(events: CalEvent[], timeZone: string, now: Date): TimelineRow[] {
  const next = events.find((e) => !e.allDay && e.end > now);
  return events.map((e) => {
    const guests = (e.attendees ?? []).filter((a) => !a.self).length;
    const parts = e.focus ? ["Protected by Aidra"] : [e.allDay ? "All day" : durationLabel(e)];
    if (e.location) parts.push(e.location);
    if (guests > 0) parts.push(`${guests} ${guests === 1 ? "guest" : "guests"}`);
    return {
      id: e.id,
      time: e.allDay ? "All day" : clockTime(e.start, timeZone),
      title: e.title,
      detail: parts.join(" · "),
      highlight: e === next,
      past: !e.allDay && e.end <= now,
      joinUrl: e.meetingLink && e.end > now ? e.meetingLink : undefined,
    };
  });
}
