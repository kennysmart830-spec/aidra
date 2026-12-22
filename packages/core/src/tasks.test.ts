import { describe, expect, it } from "vitest";
import {
  catchUp,
  deliveryTime,
  describeRepeat,
  isQuietTime,
  nextOccurrence,
  nextWake,
  parseRepeat,
  reminderDue,
  snoozeUntil,
  upcoming,
  type Repeat,
} from "./tasks";

const LONDON = "Europe/London";
const NEW_YORK = "America/New_York";
const iso = (d: Date | null) => d?.toISOString() ?? null;
const times = (r: Repeat, after: string, tz: string, n: number) => upcoming(r, new Date(after), tz, n).map((d) => d.toISOString());

describe("repeat rules: the next time", () => {
  it("daily, and every N days counted from the start", () => {
    const daily: Repeat = { freq: "daily", time: "09:00", start: "2027-01-01" };
    expect(iso(nextOccurrence(daily, new Date("2027-01-14T08:00:00Z"), LONDON))).toBe("2027-01-14T09:00:00.000Z");
    expect(iso(nextOccurrence(daily, new Date("2027-01-14T09:00:00Z"), LONDON))).toBe("2027-01-15T09:00:00.000Z"); // strictly after
    const every3: Repeat = { freq: "daily", interval: 3, time: "09:00", start: "2027-01-01" };
    expect(times(every3, "2027-01-02T00:00:00Z", LONDON, 2)).toEqual(["2027-01-04T09:00:00.000Z", "2027-01-07T09:00:00.000Z"]);
  });

  it("doesn't start before its start day", () => {
    const r: Repeat = { freq: "daily", time: "09:00", start: "2027-02-01" };
    expect(iso(nextOccurrence(r, new Date("2027-01-01T00:00:00Z"), LONDON))).toBe("2027-02-01T09:00:00.000Z");
  });

  it("weekdays skip the weekend", () => {
    const r: Repeat = { freq: "weekdays", time: "08:30", start: "2027-01-01" };
    // Friday 15 January 2027, after 08:30 -> Monday 18th
    expect(iso(nextOccurrence(r, new Date("2027-01-15T09:00:00Z"), LONDON))).toBe("2027-01-18T08:30:00.000Z");
  });

  it("weekly on chosen days, and every 2 weeks from the start's week", () => {
    const r: Repeat = { freq: "weekly", days: ["mon", "thu"], time: "09:00", start: "2027-01-04" };
    expect(times(r, "2027-01-04T10:00:00Z", LONDON, 3)).toEqual([
      "2027-01-07T09:00:00.000Z",
      "2027-01-11T09:00:00.000Z",
      "2027-01-14T09:00:00.000Z",
    ]);
    const fortnight: Repeat = { freq: "weekly", days: ["wed"], interval: 2, time: "09:00", start: "2027-01-04" };
    expect(times(fortnight, "2027-01-01T00:00:00Z", LONDON, 3)).toEqual([
      "2027-01-06T09:00:00.000Z",
      "2027-01-20T09:00:00.000Z",
      "2027-02-03T09:00:00.000Z",
    ]);
  });

  it("monthly on the 31st falls on the last day of shorter months", () => {
    const r: Repeat = { freq: "monthly", day: 31, time: "09:00", start: "2027-01-01" };
    expect(times(r, "2027-01-01T00:00:00Z", LONDON, 4).map((d) => d.slice(0, 10))).toEqual(["2027-01-31", "2027-02-28", "2027-03-31", "2027-04-30"]);
    expect(iso(nextOccurrence(r, new Date("2028-02-01T00:00:00Z"), LONDON))?.slice(0, 10)).toBe("2028-02-29"); // leap year
  });

  it("monthly on the last Friday, and on the first Monday", () => {
    const last: Repeat = { freq: "monthly", week: -1, weekday: "fri", time: "17:00", start: "2027-01-01" };
    expect(times(last, "2027-01-01T00:00:00Z", LONDON, 3).map((d) => d.slice(0, 10))).toEqual(["2027-01-29", "2027-02-26", "2027-03-26"]);
    const first: Repeat = { freq: "monthly", week: 1, weekday: "mon", time: "09:00", start: "2027-01-01" };
    expect(times(first, "2027-01-01T00:00:00Z", LONDON, 3).map((d) => d.slice(0, 10))).toEqual(["2027-01-04", "2027-02-01", "2027-03-01"]);
  });

  it("yearly on 29 February falls on the 28th in other years", () => {
    const r: Repeat = { freq: "yearly", month: 2, day: 29, time: "09:00", start: "2027-01-01" };
    expect(times(r, "2027-01-01T00:00:00Z", LONDON, 2).map((d) => d.slice(0, 10))).toEqual(["2027-02-28", "2028-02-29"]);
  });

  it("keeps the wall-clock time across clock changes", () => {
    const london: Repeat = { freq: "weekly", days: ["mon"], time: "09:00", start: "2027-03-01" };
    // Clocks go forward on Sunday 28 March 2027 in London.
    expect(times(london, "2027-03-22T00:00:00Z", LONDON, 2)).toEqual(["2027-03-22T09:00:00.000Z", "2027-03-29T08:00:00.000Z"]);
    const ny: Repeat = { freq: "daily", time: "09:00", start: "2027-03-01" };
    // New York goes forward on 14 March 2027 and back on 7 November 2027.
    expect(times(ny, "2027-03-13T12:00:00Z", NEW_YORK, 2)).toEqual(["2027-03-13T14:00:00.000Z", "2027-03-14T13:00:00.000Z"]);
    expect(times(ny, "2027-11-06T12:00:00Z", NEW_YORK, 2)).toEqual(["2027-11-06T13:00:00.000Z", "2027-11-07T14:00:00.000Z"]);
  });

  it("moves a time the clocks skip forward by the skipped hour, and picks the second of a repeated time", () => {
    const skipped: Repeat = { freq: "daily", time: "01:30", start: "2027-03-01" };
    // 01:30 doesn't exist in London on 28 March 2027: it happens at 02:30 BST (01:30 UTC).
    expect(iso(nextOccurrence(skipped, new Date("2027-03-28T00:00:00Z"), LONDON))).toBe("2027-03-28T01:30:00.000Z");
    // 01:30 happens twice on 31 October 2027 (BST, then GMT): the second one.
    expect(iso(nextOccurrence(skipped, new Date("2027-10-30T12:00:00Z"), LONDON))).toBe("2027-10-31T01:30:00.000Z");
  });

  it("stops at an end date or after a number of times", () => {
    const until: Repeat = { freq: "daily", time: "09:00", start: "2027-01-01", until: "2027-01-03" };
    expect(times(until, "2027-01-01T00:00:00Z", LONDON, 10)).toHaveLength(3);
    expect(nextOccurrence(until, new Date("2027-01-03T10:00:00Z"), LONDON)).toBeNull();
    const count: Repeat = { freq: "weekly", days: ["mon"], time: "09:00", start: "2027-01-04", count: 3 };
    expect(times(count, "2027-01-01T00:00:00Z", LONDON, 10).map((d) => d.slice(0, 10))).toEqual(["2027-01-04", "2027-01-11", "2027-01-18"]);
    expect(nextOccurrence(count, new Date("2027-01-12T00:00:00Z"), LONDON)?.toISOString().slice(0, 10)).toBe("2027-01-18");
    expect(nextOccurrence(count, new Date("2027-01-19T00:00:00Z"), LONDON)).toBeNull();
  });
});

describe("repeat rules in plain words", () => {
  const base = { time: "09:00", start: "2027-01-01" };
  it("describes each kind", () => {
    expect(describeRepeat({ freq: "weekly", days: ["mon"], ...base })).toBe("every Monday at 9:00");
    expect(describeRepeat({ freq: "weekly", days: ["thu", "mon"], ...base })).toBe("every Monday and Thursday at 9:00");
    expect(describeRepeat({ freq: "weekly", days: ["mon", "wed", "fri"], interval: 2, ...base })).toBe("every 2 weeks on Monday, Wednesday and Friday at 9:00");
    expect(describeRepeat({ freq: "daily", ...base })).toBe("every day at 9:00");
    expect(describeRepeat({ freq: "daily", interval: 3, ...base })).toBe("every 3 days at 9:00");
    expect(describeRepeat({ freq: "weekdays", ...base, time: "08:30" })).toBe("every weekday at 8:30");
    expect(describeRepeat({ freq: "monthly", week: -1, weekday: "fri", ...base, time: "17:00" })).toBe("on the last Friday of each month at 17:00");
    expect(describeRepeat({ freq: "monthly", day: 1, ...base })).toBe("on the 1st of each month at 9:00");
    expect(describeRepeat({ freq: "monthly", day: 31, ...base })).toBe("on the 31st of each month at 9:00 (the last day in shorter months)");
    expect(describeRepeat({ freq: "yearly", month: 2, day: 14, ...base })).toBe("every year on 14 February at 9:00");
  });
  it("adds the end", () => {
    expect(describeRepeat({ freq: "daily", ...base, until: "2027-03-31" })).toBe("every day at 9:00, until 31 March 2027");
    expect(describeRepeat({ freq: "daily", ...base, count: 10 })).toBe("every day at 9:00, 10 times");
  });
});

describe("checking a repeat rule from outside", () => {
  const base = { time: "09:00", start: "2027-01-01" };
  it("accepts good rules and puts weekdays in order", () => {
    const r = parseRepeat({ freq: "weekly", days: ["fri", "mon"], ...base });
    expect(r).toEqual({ ok: true, repeat: { freq: "weekly", days: ["mon", "fri"], ...base } });
    expect(parseRepeat({ freq: "monthly", week: -1, weekday: "fri", ...base }).ok).toBe(true);
    expect(parseRepeat({ freq: "yearly", month: 2, day: 29, ...base }).ok).toBe(true);
  });
  it("refuses bad ones with a reason", () => {
    const bad = [
      { freq: "hourly", ...base },
      { freq: "daily", time: "9am", start: "2027-01-01" },
      { freq: "daily", time: "09:00", start: "2027-02-30" },
      { freq: "daily", ...base, until: "2026-12-31" },
      { freq: "daily", ...base, count: 0 },
      { freq: "daily", ...base, count: 2, until: "2027-02-01" },
      { freq: "weekly", days: [], ...base },
      { freq: "weekly", days: ["monday"], ...base },
      { freq: "monthly", day: 32, ...base },
      { freq: "monthly", week: 5, weekday: "fri", ...base },
      { freq: "yearly", month: 2, day: 30, ...base },
      { freq: "daily", interval: 0, ...base },
    ];
    for (const b of bad) {
      const r = parseRepeat(b);
      expect(r.ok, JSON.stringify(b)).toBe(false);
      if (!r.ok) expect(r.error.length).toBeGreaterThan(5);
    }
  });
});

describe("reminder timing", () => {
  const q = { sleepHour: 23, wakeHour: 7 };
  it("knows quiet hours, across midnight or not", () => {
    expect(isQuietTime(new Date("2027-01-14T23:30:00Z"), LONDON, q)).toBe(true);
    expect(isQuietTime(new Date("2027-01-15T06:59:00Z"), LONDON, q)).toBe(true);
    expect(isQuietTime(new Date("2027-01-15T07:00:00Z"), LONDON, q)).toBe(false);
    expect(isQuietTime(new Date("2027-01-15T12:00:00Z"), LONDON, q)).toBe(false);
    const late = { sleepHour: 1, wakeHour: 9 };
    expect(isQuietTime(new Date("2027-01-15T00:30:00Z"), LONDON, late)).toBe(false);
    expect(isQuietTime(new Date("2027-01-15T03:00:00Z"), LONDON, late)).toBe(true);
    // In the user's own time zone: 23:30 in New York is 04:30 UTC.
    expect(isQuietTime(new Date("2027-01-15T04:30:00Z"), NEW_YORK, q)).toBe(true);
  });

  it("holds a non-urgent reminder until the user wakes; an urgent one goes at once", () => {
    const night = new Date("2027-01-15T02:00:00Z");
    expect(iso(deliveryTime(night, LONDON, q))).toBe("2027-01-15T07:00:00.000Z");
    expect(iso(deliveryTime(night, LONDON, q, true))).toBe("2027-01-15T02:00:00.000Z");
    expect(iso(deliveryTime(new Date("2027-01-15T23:30:00Z"), LONDON, q))).toBe("2027-01-16T07:00:00.000Z");
    expect(iso(deliveryTime(new Date("2027-01-15T12:00:00Z"), LONDON, q))).toBe("2027-01-15T12:00:00.000Z");
    expect(reminderDue(night, new Date("2027-01-15T06:00:00Z"), LONDON, q)).toBe(false);
    expect(reminderDue(night, new Date("2027-01-15T07:00:00Z"), LONDON, q)).toBe(true);
    // Set for 22:50 but still unsent at 23:10: it waits until morning, unless urgent.
    const beforeBed = new Date("2027-01-15T22:50:00Z");
    expect(reminderDue(beforeBed, new Date("2027-01-15T23:10:00Z"), LONDON, q)).toBe(false);
    expect(reminderDue(beforeBed, new Date("2027-01-15T23:10:00Z"), LONDON, q, true)).toBe(true);
    expect(reminderDue(beforeBed, new Date("2027-01-16T07:00:00Z"), LONDON, q)).toBe(true);
  });

  it("wakes at the wake hour in local time across clock changes", () => {
    // 28 March 2027, London goes to BST: 07:00 local is 06:00 UTC.
    expect(iso(nextWake(new Date("2027-03-28T00:30:00Z"), LONDON, 7))).toBe("2027-03-28T06:00:00.000Z");
  });

  it("snoozes for 10 minutes, an hour, or until tomorrow morning", () => {
    const now = new Date("2027-01-15T15:00:00Z");
    expect(iso(snoozeUntil("10m", now, LONDON, q))).toBe("2027-01-15T15:10:00.000Z");
    expect(iso(snoozeUntil("1h", now, LONDON, q))).toBe("2027-01-15T16:00:00.000Z");
    expect(iso(snoozeUntil("morning", now, LONDON, q))).toBe("2027-01-16T07:00:00.000Z");
    // Late at night it's still "tomorrow morning"; at 02:00 (asleep) it's this morning.
    expect(iso(snoozeUntil("morning", new Date("2027-01-15T23:30:00Z"), LONDON, q))).toBe("2027-01-16T07:00:00.000Z");
    expect(iso(snoozeUntil("morning", new Date("2027-01-16T02:00:00Z"), LONDON, q))).toBe("2027-01-16T07:00:00.000Z");
    // Just after midnight it's the coming 07:00, whether the user is already asleep or not.
    expect(iso(snoozeUntil("morning", new Date("2027-01-16T00:30:00Z"), LONDON, { sleepHour: 1, wakeHour: 7 }))).toBe("2027-01-16T07:00:00.000Z");
    expect(iso(snoozeUntil("morning", new Date("2027-01-16T00:30:00Z"), LONDON, { sleepHour: 23, wakeHour: 7 }))).toBe("2027-01-16T07:00:00.000Z");
    // Early but awake (06:30 with a 06:00 wake): the next day.
    expect(iso(snoozeUntil("morning", new Date("2027-01-16T06:30:00Z"), LONDON, { sleepHour: 22, wakeHour: 6 }))).toBe("2027-01-17T06:00:00.000Z");
  });
});

describe("catching up a repeating reminder nobody marked done", () => {
  const daily: Repeat = { freq: "daily", time: "09:00", start: "2027-01-01" };
  const threeDaysAgo = new Date("2027-01-12T09:00:00Z");
  it("moves it to the latest time at or before now, once", () => {
    expect(iso(catchUp(daily, threeDaysAgo, new Date("2027-01-15T12:00:00Z"), LONDON))).toBe("2027-01-15T09:00:00.000Z");
    expect(iso(catchUp(daily, threeDaysAgo, new Date("2027-01-15T08:00:00Z"), LONDON))).toBe("2027-01-14T09:00:00.000Z");
    expect(iso(catchUp(daily, threeDaysAgo, new Date("2027-01-15T09:00:00Z"), LONDON))).toBe("2027-01-15T09:00:00.000Z"); // at now counts
  });
  it("leaves a time still ahead, or one with no later time, as it is", () => {
    const ahead = new Date("2027-01-16T09:00:00Z");
    expect(catchUp(daily, ahead, new Date("2027-01-15T12:00:00Z"), LONDON)).toBe(ahead);
    const ended: Repeat = { ...daily, until: "2027-01-12" };
    expect(iso(catchUp(ended, threeDaysAgo, new Date("2027-01-15T12:00:00Z"), LONDON))).toBe("2027-01-12T09:00:00.000Z");
  });
  it("works for weekly rules missed for weeks, across a clock change", () => {
    const monday: Repeat = { freq: "weekly", days: ["mon"], time: "09:00", start: "2027-03-01" };
    // Missed since 8 March; on Wednesday 31 March the latest was Monday 29 March, 09:00 BST.
    expect(iso(catchUp(monday, new Date("2027-03-08T09:00:00Z"), new Date("2027-03-31T12:00:00Z"), LONDON))).toBe("2027-03-29T08:00:00.000Z");
  });
});
