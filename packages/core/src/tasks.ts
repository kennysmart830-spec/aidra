/**
 * Tasks and reminders (part 1.3, groundwork): repeat rules, the next time a
 * repeating task or reminder is due, and when a reminder may reach the user
 * (snooze, quiet hours). Pure functions, so every rule is tested here.
 *
 * Times are wall-clock times in the user's time zone, so "every Monday at
 * 9:00" stays at 9:00 when the clocks change. Two choices to know:
 * - A day number a month doesn't have (the 31st in February, 29 February in a
 *   short year) falls on that month's last day, so a monthly reminder is never
 *   skipped.
 * - A time the clocks skip (01:30 when they go forward at 01:00) moves forward
 *   by the skipped hour (02:30); a time that happens twice (when they go back)
 *   is the second one.
 */
import { localDate, timeZoneOffsetMinutes, zonedTime } from "./calendar";

export type Weekday = "mon" | "tue" | "wed" | "thu" | "fri" | "sat" | "sun";
export const WEEKDAYS: readonly Weekday[] = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];

/** Which week of the month: 1 to 4, or -1 for the last. */
export type WeekOfMonth = 1 | 2 | 3 | 4 | -1;

export type RepeatPattern =
  | { freq: "daily"; interval?: number }
  | { freq: "weekdays" }
  | { freq: "weekly"; days: Weekday[]; interval?: number }
  | { freq: "monthly"; day: number }
  | { freq: "monthly"; week: WeekOfMonth; weekday: Weekday }
  | { freq: "yearly"; month: number; day: number };

export type Repeat = RepeatPattern & {
  /** Wall-clock time, "HH:mm". */
  time: string;
  /** The first day it can happen, "YYYY-MM-DD" (also where "every 2 weeks" counts from). */
  start: string;
  /** The last day it can happen, "YYYY-MM-DD". */
  until?: string;
  /** How many times it happens in all. */
  count?: number;
};

// ---- dates as "YYYY-MM-DD" (no time zone involved) ----

const toUtc = (date: string) => {
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  return Date.UTC(y, m - 1, d);
};
const fromUtc = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const addDays = (date: string, n: number) => fromUtc(toUtc(date) + n * 86_400_000);
const daysBetween = (a: string, b: string) => Math.round((toUtc(b) - toUtc(a)) / 86_400_000);
/** 0 = Monday … 6 = Sunday. */
const weekdayIndex = (date: string) => (new Date(toUtc(date)).getUTCDay() + 6) % 7;
const daysInMonth = (year: number, month: number) => new Date(Date.UTC(year, month, 0)).getUTCDate();
const parts = (date: string) => date.split("-").map(Number) as [number, number, number];

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):([0-5]\d)$/;

function validDate(date: unknown): date is string {
  return typeof date === "string" && DATE.test(date) && fromUtc(toUtc(date)) === date;
}

/** True when the pattern (and start/until) allows this local date. Count is handled by the caller. */
function onDate(r: Repeat, date: string): boolean {
  if (date < r.start || (r.until && date > r.until)) return false;
  const [y, m, d] = parts(date);
  const wd = weekdayIndex(date);
  switch (r.freq) {
    case "daily":
      return daysBetween(r.start, date) % (r.interval ?? 1) === 0;
    case "weekdays":
      return wd < 5;
    case "weekly": {
      if (!r.days.some((day) => WEEKDAYS.indexOf(day) === wd)) return false;
      const weeks = Math.floor(daysBetween(addDays(r.start, -weekdayIndex(r.start)), addDays(date, -wd)) / 7);
      return weeks % (r.interval ?? 1) === 0;
    }
    case "monthly":
      if ("day" in r) return d === Math.min(r.day, daysInMonth(y, m));
      if (WEEKDAYS.indexOf(r.weekday) !== wd) return false;
      return r.week === -1 ? d + 7 > daysInMonth(y, m) : Math.ceil(d / 7) === r.week;
    case "yearly":
      return m === r.month && d === Math.min(r.day, daysInMonth(y, m));
  }
}

const at = (r: Repeat, date: string, timeZone: string) => {
  const [, h, min] = TIME.exec(r.time)!;
  return zonedTime(date, Number(h), Number(min), timeZone);
};

/** Days to look ahead before deciding a rule has no more dates (covers "every 52 weeks" and leap years). */
const HORIZON_DAYS = 8 * 366;
/** With a count, times are counted from the start; rules are followed for at most 40 years. */
const COUNT_HORIZON_DAYS = 40 * 366;

/**
 * The first time the rule happens strictly after `after`, or null when it
 * has ended (until date passed, or all `count` times used).
 */
export function nextOccurrence(r: Repeat, after: Date, timeZone: string): Date | null {
  if (r.count !== undefined) {
    // Count from the start, so "10 times" means the first ten.
    let seen = 0;
    for (let date = r.start, i = 0; i < COUNT_HORIZON_DAYS && seen < r.count; date = addDays(date, 1), i++) {
      if (!onDate(r, date)) continue;
      seen++;
      const when = at(r, date, timeZone);
      if (when > after) return when;
    }
    return null;
  }
  const afterDate = localDate(after, timeZone);
  let date = afterDate > r.start ? afterDate : r.start;
  for (let i = 0; i < HORIZON_DAYS; i++, date = addDays(date, 1)) {
    if (r.until && date > r.until) return null;
    if (!onDate(r, date)) continue;
    const when = at(r, date, timeZone);
    if (when > after) return when;
  }
  return null;
}

/** The next `n` times after `after` (fewer if the rule ends). */
export function upcoming(r: Repeat, after: Date, timeZone: string, n: number): Date[] {
  const out: Date[] = [];
  let from = after;
  while (out.length < n) {
    const next = nextOccurrence(r, from, timeZone);
    if (!next) break;
    out.push(next);
    from = next;
  }
  return out;
}

// ---- plain words ----

const DAY_NAMES: Readonly<Record<Weekday, string>> = {
  mon: "Monday",
  tue: "Tuesday",
  wed: "Wednesday",
  thu: "Thursday",
  fri: "Friday",
  sat: "Saturday",
  sun: "Sunday",
};
const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const WEEK_NAMES: Readonly<Record<string, string>> = { "1": "first", "2": "second", "3": "third", "4": "fourth", "-1": "last" };

const ordinal = (n: number) => {
  const s = n % 100 >= 11 && n % 100 <= 13 ? "th" : ({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[n % 10] ?? "th";
  return `${n}${s}`;
};
const list = (items: string[]) => (items.length <= 1 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`);
const clock = (time: string) => time.replace(/^0(\d)/, "$1");
const longDate = (date: string) => {
  const [y, m, d] = parts(date);
  return `${d} ${MONTH_NAMES[m - 1]} ${y}`;
};

/** The rule in plain words: "every Monday at 9:00", "on the last Friday of each month at 17:00". */
export function describeRepeat(r: Repeat): string {
  const time = `at ${clock(r.time)}`;
  let words: string;
  switch (r.freq) {
    case "daily":
      words = (r.interval ?? 1) === 1 ? `every day ${time}` : `every ${r.interval} days ${time}`;
      break;
    case "weekdays":
      words = `every weekday ${time}`;
      break;
    case "weekly": {
      const days = list(WEEKDAYS.filter((d) => r.days.includes(d)).map((d) => DAY_NAMES[d]));
      words = (r.interval ?? 1) === 1 ? `every ${days} ${time}` : `every ${r.interval} weeks on ${days} ${time}`;
      break;
    }
    case "monthly":
      words =
        "day" in r
          ? `on the ${ordinal(r.day)} of each month ${time}${r.day > 28 ? " (the last day in shorter months)" : ""}`
          : `on the ${WEEK_NAMES[String(r.week)]} ${DAY_NAMES[r.weekday]} of each month ${time}`;
      break;
    case "yearly":
      words = `every year on ${r.day} ${MONTH_NAMES[r.month - 1]} ${time}`;
      break;
  }
  if (r.until) words += `, until ${longDate(r.until)}`;
  if (r.count !== undefined) words += r.count === 1 ? ", once" : `, ${r.count} times`;
  return words;
}

// ---- checking a rule from outside (the assistant, an API call) ----

/** Checks a repeat rule given by someone else. Returns the rule, or a plain reason it can't be used. */
export function parseRepeat(input: unknown): { ok: true; repeat: Repeat } | { ok: false; error: string } {
  if (!input || typeof input !== "object") return { ok: false, error: "A repeat rule is needed." };
  const r = input as Record<string, unknown>;
  if (typeof r.time !== "string" || !TIME.test(r.time)) return { ok: false, error: "time must be HH:mm (24-hour)." };
  if (!validDate(r.start)) return { ok: false, error: "start must be a date, YYYY-MM-DD." };
  if (r.until !== undefined && (!validDate(r.until) || r.until < r.start)) return { ok: false, error: "until must be a date on or after start." };
  if (r.count !== undefined && (!Number.isInteger(r.count) || (r.count as number) < 1 || (r.count as number) > 1000))
    return { ok: false, error: "count must be a whole number from 1 to 1000." };
  if (r.until !== undefined && r.count !== undefined) return { ok: false, error: "Give until or count, not both." };
  const base = { time: r.time, start: r.start as string, ...(r.until ? { until: r.until as string } : {}), ...(r.count ? { count: r.count as number } : {}) };
  const interval = r.interval === undefined ? undefined : Number(r.interval);
  if (interval !== undefined && (!Number.isInteger(interval) || interval < 1 || interval > 52))
    return { ok: false, error: "interval must be a whole number from 1 to 52." };
  const isDay = (d: unknown): d is Weekday => typeof d === "string" && (WEEKDAYS as readonly string[]).includes(d);
  switch (r.freq) {
    case "daily":
      return { ok: true, repeat: { freq: "daily", ...(interval && interval > 1 ? { interval } : {}), ...base } };
    case "weekdays":
      return { ok: true, repeat: { freq: "weekdays", ...base } };
    case "weekly": {
      if (!Array.isArray(r.days) || r.days.length === 0 || !r.days.every(isDay)) return { ok: false, error: "days must list weekdays: mon … sun." };
      const days = WEEKDAYS.filter((d) => (r.days as string[]).includes(d));
      return { ok: true, repeat: { freq: "weekly", days, ...(interval && interval > 1 ? { interval } : {}), ...base } };
    }
    case "monthly":
      if (r.day !== undefined) {
        if (!Number.isInteger(r.day) || (r.day as number) < 1 || (r.day as number) > 31) return { ok: false, error: "day must be from 1 to 31." };
        return { ok: true, repeat: { freq: "monthly", day: r.day as number, ...base } };
      }
      if (![1, 2, 3, 4, -1].includes(r.week as number) || !isDay(r.weekday))
        return { ok: false, error: "Monthly needs a day (1 to 31), or a week (1 to 4, or -1 for the last) and a weekday." };
      return { ok: true, repeat: { freq: "monthly", week: r.week as WeekOfMonth, weekday: r.weekday, ...base } };
    case "yearly": {
      if (!Number.isInteger(r.month) || (r.month as number) < 1 || (r.month as number) > 12) return { ok: false, error: "month must be from 1 to 12." };
      if (!Number.isInteger(r.day) || (r.day as number) < 1 || (r.day as number) > daysInMonth(2028, r.month as number))
        return { ok: false, error: "day must exist in that month." };
      return { ok: true, repeat: { freq: "yearly", month: r.month as number, day: r.day as number, ...base } };
    }
    default:
      return { ok: false, error: "freq must be daily, weekdays, weekly, monthly or yearly." };
  }
}

// ---- reminder timing ----

export interface QuietHours {
  /** Hour the user goes to sleep (0–23), from users.sleep_hour. */
  sleepHour: number;
  /** Hour the user wakes (0–23), from users.wake_hour. */
  wakeHour: number;
}

const hourIn = (when: Date, timeZone: string) => {
  const local = new Date(when.getTime() + timeZoneOffsetMinutes(when, timeZone) * 60_000);
  return local.getUTCHours();
};

/** True when `when` falls in the user's sleeping hours (sleep hour up to, not including, wake hour). */
export function isQuietTime(when: Date, timeZone: string, q: QuietHours): boolean {
  const h = hourIn(when, timeZone);
  if (q.sleepHour === q.wakeHour) return false;
  return q.sleepHour < q.wakeHour ? h >= q.sleepHour && h < q.wakeHour : h >= q.sleepHour || h < q.wakeHour;
}

/** The first wake-up time (wake hour, on the hour) strictly after `after`. */
export function nextWake(after: Date, timeZone: string, wakeHour: number): Date {
  const today = localDate(after, timeZone);
  const t = zonedTime(today, wakeHour, 0, timeZone);
  return t > after ? t : zonedTime(addDays(today, 1), wakeHour, 0, timeZone);
}

/**
 * When a reminder set for `remindAt` should reach the user: then, unless it
 * falls in quiet hours and isn't urgent, in which case at the next wake-up.
 */
export function deliveryTime(remindAt: Date, timeZone: string, q: QuietHours, urgent = false): Date {
  if (urgent || !isQuietTime(remindAt, timeZone, q)) return remindAt;
  return nextWake(remindAt, timeZone, q.wakeHour);
}

/**
 * True when a reminder should go out now: its delivery time has come, and
 * (unless urgent) it isn't quiet time now. So a reminder set for 22:50 that is
 * still unsent at 23:10, after the sleep hour, waits until morning.
 */
export function reminderDue(remindAt: Date, now: Date, timeZone: string, q: QuietHours, urgent = false): boolean {
  if (deliveryTime(remindAt, timeZone, q, urgent) > now) return false;
  return urgent || !isQuietTime(now, timeZone, q);
}

export type SnoozeOption = "10m" | "1h" | "morning";

export const SNOOZE_LABELS: Readonly<Record<SnoozeOption, string>> = {
  "10m": "10 minutes",
  "1h": "1 hour",
  morning: "Tomorrow morning",
};

/**
 * The new reminder time for a snooze. "morning" is the coming wake-up: before
 * the wake hour (say 00:30 or 02:00) that's today's; from the wake hour on,
 * the next day's.
 */
export function snoozeUntil(option: SnoozeOption, now: Date, timeZone: string, q: QuietHours): Date {
  if (option === "10m") return new Date(now.getTime() + 10 * 60_000);
  if (option === "1h") return new Date(now.getTime() + 60 * 60_000);
  return nextWake(now, timeZone, q.wakeHour);
}

/**
 * A repeating reminder nobody marked done keeps an old time. This moves it to
 * the latest time the rule had at or before now (one catch-up, however many
 * times were missed). Times still ahead, and the rule's own first time, stay.
 */
export function catchUp(r: Repeat, remindAt: Date, now: Date, timeZone: string): Date {
  if (remindAt > now) return remindAt;
  let latest = remindAt;
  for (let i = 0; i < 20_000; i++) {
    const next = nextOccurrence(r, latest, timeZone);
    if (!next || next > now) break;
    latest = next;
  }
  return latest;
}
