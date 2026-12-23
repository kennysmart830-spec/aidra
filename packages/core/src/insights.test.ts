import { describe, expect, it } from "vitest";
import type { CalEvent } from "./calendar";
import { searchDecisions, searchWords, timeAudit, type DecisionRecord } from "./insights";

const LONDON = "Europe/London";

describe("decision search", () => {
  const at = (d: number) => new Date(Date.UTC(2027, 0, d, 10));
  const records: DecisionRecord[] = [
    { id: "1", outcome: "declined", text: "Accept the Lagos offer from Zenith?", at: at(3) },
    { id: "2", outcome: "approved", text: "Move the board meeting to Thursday?", at: at(5) },
    { id: "3", outcome: "did", text: "Added Lagos trip planning at 10:00", at: at(8) },
    { id: "4", outcome: "approved", text: "Add a task: Send the Lagos offer letter to Ada?", at: at(9) },
  ];

  it("keeps the words that matter", () => {
    expect(searchWords("Why did we decline the Lagos offer?")).toEqual(["decline", "lagos", "offer"]);
    expect(searchWords("what did I decide?")).toEqual([]);
  });

  it("finds the best match first, then the newest", () => {
    expect(searchDecisions(records, "Why did we decline the Lagos offer?").map((r) => r.id)).toEqual(["1", "4", "3"]);
    expect(searchDecisions(records, "board meeting").map((r) => r.id)).toEqual(["2"]);
    expect(searchDecisions(records, "Lagos", 2).map((r) => r.id)).toEqual(["4", "3"]);
  });

  it("finds nothing for nothing", () => {
    expect(searchDecisions(records, "what did I decide?")).toEqual([]);
    expect(searchDecisions(records, "Nairobi")).toEqual([]);
  });
});

describe("weekly time audit", () => {
  const now = new Date("2027-01-15T12:00:00Z"); // Friday
  const ev = (id: string, start: string, end: string, extra: Partial<CalEvent> = {}): CalEvent => ({ id, title: id, start: new Date(start), end: new Date(end), ...extra });
  const guest = [{ email: "me@x.com", self: true }, { email: "ada@x.com" }];

  it("adds up meetings and focus over the last 7 days, in the user's time zone", () => {
    const events = [
      ev("a", "2027-01-11T09:00:00Z", "2027-01-11T10:00:00Z", { attendees: guest }),
      ev("b", "2027-01-11T10:00:00Z", "2027-01-11T11:30:00Z"), // back to back with a
      ev("c", "2027-01-11T11:33:00Z", "2027-01-11T12:00:00Z", { attendees: guest }), // back to back (3 min)
      ev("focus", "2027-01-12T13:00:00Z", "2027-01-12T15:00:00Z", { focus: true }),
      ev("late", "2027-01-13T19:00:00Z", "2027-01-13T20:00:00Z"), // after 18:00 on a weekday
      ev("holiday", "2027-01-14T00:00:00Z", "2027-01-15T00:00:00Z", { allDay: true }),
      ev("gone", "2027-01-14T10:00:00Z", "2027-01-14T11:00:00Z", { cancelled: true }),
      ev("too old", "2027-01-07T10:00:00Z", "2027-01-07T11:00:00Z"),
      ev("today", "2027-01-15T09:00:00Z", "2027-01-15T10:00:00Z"), // today isn't in the last 7 days
    ];
    const a = timeAudit(events, now, LONDON);
    expect(a.days).toEqual(["2027-01-08", "2027-01-09", "2027-01-10", "2027-01-11", "2027-01-12", "2027-01-13", "2027-01-14"]);
    expect(a).toMatchObject({ meetingHours: 4, focusHours: 2, meetingCount: 4, withOthers: 2, backToBack: 2, outsideHoursMeetingHours: 1 });
    expect(a.busiestDay).toEqual({ date: "2027-01-11", hours: 3 });
  });

  it("doesn't count an overlapping meeting as back to back twice", () => {
    const events = [
      ev("long", "2027-01-11T09:00:00Z", "2027-01-11T12:00:00Z"),
      ev("inside", "2027-01-11T10:00:00Z", "2027-01-11T10:30:00Z"),
      ev("after", "2027-01-11T12:00:00Z", "2027-01-11T12:30:00Z"),
    ];
    expect(timeAudit(events, now, LONDON).backToBack).toBe(1);
  });

  it("is empty for an empty week", () => {
    expect(timeAudit([], now, LONDON)).toMatchObject({ meetingHours: 0, focusHours: 0, meetingCount: 0, backToBack: 0, busiestDay: null });
  });
});
