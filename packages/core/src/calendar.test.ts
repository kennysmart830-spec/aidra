import { describe, expect, it } from "vitest";
import {
  affectsOthers,
  backToBack,
  clockTime,
  dayBounds,
  findClashes,
  freeSlots,
  localDate,
  mergeIntervals,
  dayPhrase,
  dayPhraseStart,
  suggestBuffer,
  timelineRows,
  timeZoneOffsetMinutes,
  zonedTime,
  type CalEvent,
} from "./calendar";

const at = (iso: string) => new Date(iso);
const ev = (id: string, start: string, end: string, extra: Partial<CalEvent> = {}): CalEvent => ({
  id,
  title: id,
  start: at(start),
  end: at(end),
  ...extra,
});

describe("time zones", () => {
  it("knows the offset, including summer time", () => {
    expect(timeZoneOffsetMinutes(at("2026-12-18T12:00:00Z"), "Europe/London")).toBe(0);
    expect(timeZoneOffsetMinutes(at("2026-07-01T12:00:00Z"), "Europe/London")).toBe(60);
    expect(timeZoneOffsetMinutes(at("2026-12-18T12:00:00Z"), "America/New_York")).toBe(-300);
    expect(timeZoneOffsetMinutes(at("2026-12-18T12:00:00Z"), "Africa/Lagos")).toBe(60);
  });

  it("finds the user's day, not the server's", () => {
    // 23:30 UTC on 17 Dec is already 18 Dec in Lagos.
    expect(localDate(at("2026-12-17T23:30:00Z"), "Africa/Lagos")).toBe("2026-12-18");
    const day = dayBounds(at("2026-12-18T10:00:00Z"), "America/New_York");
    expect(day.start.toISOString()).toBe("2026-12-18T05:00:00.000Z");
    expect(day.end.toISOString()).toBe("2026-12-19T05:00:00.000Z");
  });

  it("handles the day the clocks change (23-hour day)", () => {
    const day = dayBounds(at("2026-03-29T12:00:00Z"), "Europe/London");
    expect((day.end.getTime() - day.start.getTime()) / 3_600_000).toBe(23);
  });

  it("turns a wall-clock time into a moment", () => {
    expect(zonedTime("2026-12-18", 9, 30, "Europe/London").toISOString()).toBe("2026-12-18T09:30:00.000Z");
    expect(zonedTime("2026-07-01", 9, 30, "Europe/London").toISOString()).toBe("2026-07-01T08:30:00.000Z");
    expect(clockTime(at("2026-12-18T14:05:00Z"), "Africa/Lagos")).toBe("15:05");
  });
});

describe("clashes and back-to-back meetings", () => {
  const day = [
    ev("review", "2026-12-18T11:00:00Z", "2026-12-18T12:00:00Z"),
    ev("dentist", "2026-12-18T11:30:00Z", "2026-12-18T12:15:00Z"),
    ev("lunch", "2026-12-18T12:15:00Z", "2026-12-18T13:00:00Z"),
    ev("holiday", "2026-12-18T00:00:00Z", "2026-12-19T00:00:00Z", { allDay: true }),
    ev("declined", "2026-12-18T11:15:00Z", "2026-12-18T11:45:00Z", {
      attendees: [{ email: "me@x.com", self: true, responseStatus: "declined" }],
    }),
  ];

  it("finds overlapping events, ignoring all-day and declined ones", () => {
    const clashes = findClashes(day);
    expect(clashes.map((c) => [c.first.id, c.second.id, c.overlapMinutes])).toEqual([["review", "dentist", 30]]);
  });

  it("finds back-to-back meetings", () => {
    expect(backToBack(day).map((b) => [b.before.id, b.after.id, b.gapMinutes])).toEqual([["dentist", "lunch", 0]]);
    expect(backToBack([ev("a", "2026-12-18T09:00:00Z", "2026-12-18T10:00:00Z"), ev("b", "2026-12-18T10:30:00Z", "2026-12-18T11:00:00Z")])).toEqual([]);
  });

  it("knows when a change affects other people", () => {
    expect(affectsOthers({ attendees: [{ email: "me@x.com", self: true }] })).toBe(false);
    expect(affectsOthers({ attendees: [{ email: "me@x.com", self: true }, { email: "sarah@x.com" }] })).toBe(true);
    expect(affectsOthers({})).toBe(false);
  });
});

describe("finding free time", () => {
  const window = { start: at("2026-12-18T09:00:00Z"), end: at("2026-12-18T17:00:00Z") };

  it("merges busy times", () => {
    const merged = mergeIntervals([
      { start: at("2026-12-18T10:00:00Z"), end: at("2026-12-18T11:00:00Z") },
      { start: at("2026-12-18T10:30:00Z"), end: at("2026-12-18T11:30:00Z") },
      { start: at("2026-12-18T13:00:00Z"), end: at("2026-12-18T14:00:00Z") },
    ]);
    expect(merged.map((m) => [m.start.toISOString().slice(11, 16), m.end.toISOString().slice(11, 16)])).toEqual([
      ["10:00", "11:30"],
      ["13:00", "14:00"],
    ]);
  });

  it("finds slots that suit everyone", () => {
    const mine = [{ start: at("2026-12-18T09:00:00Z"), end: at("2026-12-18T10:00:00Z") }];
    const sarahs = [{ start: at("2026-12-18T10:00:00Z"), end: at("2026-12-18T12:00:00Z") }];
    const slots = freeSlots([...mine, ...sarahs], window, 30, { limit: 3 });
    expect(slots.map((s) => s.start.toISOString().slice(11, 16))).toEqual(["12:00", "12:15", "12:30"]);
  });

  it("keeps a buffer around meetings and returns nothing when the day is full", () => {
    const busy = [{ start: at("2026-12-18T09:00:00Z"), end: at("2026-12-18T10:00:00Z") }];
    expect(freeSlots(busy, window, 30, { bufferMinutes: 15, limit: 1 })[0]?.start.toISOString().slice(11, 16)).toBe("10:15");
    expect(freeSlots([{ start: window.start, end: window.end }], window, 30)).toEqual([]);
  });
});

describe("buffers between back-to-back meetings", () => {
  const mine = { organizerSelf: true };
  it("ends a meeting you organise 5 minutes early, or 10 after an hour or more", () => {
    const short = suggestBuffer(backToBack([ev("a", "2027-01-14T09:00:00Z", "2027-01-14T09:30:00Z", mine), ev("b", "2027-01-14T09:30:00Z", "2027-01-14T10:00:00Z")])[0]!);
    expect(short).toMatchObject({ trim: "end", bufferMinutes: 5 });
    expect(short?.event.id).toBe("a");
    expect(short?.end.toISOString()).toBe("2027-01-14T09:25:00.000Z");
    const long = suggestBuffer(backToBack([ev("a", "2027-01-14T09:00:00Z", "2027-01-14T10:00:00Z", mine), ev("b", "2027-01-14T10:02:00Z", "2027-01-14T11:00:00Z")])[0]!);
    expect(long).toMatchObject({ trim: "end", bufferMinutes: 10 });
    expect(long?.end.toISOString()).toBe("2027-01-14T09:52:00.000Z"); // 8 more minutes on top of the 2 already free
  });

  it("starts the second meeting later when you only organise that one", () => {
    const s = suggestBuffer(backToBack([ev("a", "2027-01-14T09:00:00Z", "2027-01-14T09:30:00Z"), ev("b", "2027-01-14T09:30:00Z", "2027-01-14T10:00:00Z", mine)])[0]!);
    expect(s).toMatchObject({ trim: "start", bufferMinutes: 5 });
    expect(s?.start.toISOString()).toBe("2027-01-14T09:35:00.000Z");
    expect(s?.end.toISOString()).toBe("2027-01-14T10:00:00.000Z");
  });

  it("leaves alone meetings you don't organise and ones that would get too short", () => {
    expect(suggestBuffer(backToBack([ev("a", "2027-01-14T09:00:00Z", "2027-01-14T09:30:00Z"), ev("b", "2027-01-14T09:30:00Z", "2027-01-14T10:00:00Z")])[0]!)).toBeNull();
    expect(suggestBuffer(backToBack([ev("a", "2027-01-14T09:00:00Z", "2027-01-14T09:20:00Z", mine), ev("b", "2027-01-14T09:20:00Z", "2027-01-14T09:40:00Z", mine)])[0]!)).toBeNull();
  });

  it("never trims a protected focus block", () => {
    const focus = { ...ev("b", "2027-01-14T09:30:00Z", "2027-01-14T11:00:00Z", mine), focus: true };
    expect(suggestBuffer(backToBack([ev("a", "2027-01-14T09:00:00Z", "2027-01-14T09:30:00Z"), focus])[0]!)).toBeNull();
    // When the meeting before it is yours, that one ends early instead.
    const s = suggestBuffer(backToBack([ev("a", "2027-01-14T09:00:00Z", "2027-01-14T09:30:00Z", mine), focus])[0]!);
    expect(s?.event.id).toBe("a");
  });
});

describe("focus blocks on the timeline", () => {
  it("shows a focus block as protected by Aidra", () => {
    const rows = timelineRows(
      [ev("f", "2027-01-14T14:00:00Z", "2027-01-14T16:00:00Z", { focus: true }), ev("m", "2027-01-14T16:00:00Z", "2027-01-14T16:30:00Z")],
      "Europe/London",
      new Date("2027-01-14T09:00:00Z"),
    );
    expect(rows.map((r) => r.detail)).toEqual(["Protected by Aidra", "30 min"]);
  });
});

describe("days in plain words", () => {
  const now = new Date("2026-12-22T16:00:00Z");
  it("says today, tomorrow, or the day by name", () => {
    expect(dayPhrase(new Date("2026-12-22T19:00:00Z"), "Europe/London", now)).toBe("today");
    expect(dayPhrase(new Date("2026-12-23T09:00:00Z"), "Europe/London", now)).toBe("tomorrow");
    expect(dayPhrase(new Date("2026-12-30T09:00:00Z"), "Europe/London", now)).toBe("on Wednesday 30 December");
    expect(dayPhrase(new Date("2027-01-04T09:00:00Z"), "Europe/London", now)).toBe("on Monday 4 January 2027");
    expect(dayPhraseStart(new Date("2026-12-23T09:00:00Z"), "Europe/London", now)).toBe("Tomorrow");
  });
  it("counts days in the user's time zone", () => {
    // 01:00 on the 23rd in London is still the 22nd in New York.
    expect(dayPhrase(new Date("2026-12-23T01:00:00Z"), "America/New_York", now)).toBe("today");
  });
});
