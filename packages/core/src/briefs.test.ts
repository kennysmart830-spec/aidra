import { describe, expect, it } from "vitest";
import type { CalEvent } from "./calendar";
import type { MailThread } from "./mail";
import { catchUpSince, mentionsPerson, otherPeople, pickNextMeeting, threadsWith } from "./briefs";

const now = new Date("2027-01-14T10:00:00Z");
const ev = (id: string, startMin: number, durMin: number, extra: Partial<CalEvent> = {}): CalEvent => ({
  id,
  title: id,
  start: new Date(now.getTime() + startMin * 60_000),
  end: new Date(now.getTime() + (startMin + durMin) * 60_000),
  ...extra,
});

describe("pre-meeting brief", () => {
  it("picks the meeting under way (up to 10 minutes in) or the next one", () => {
    expect(pickNextMeeting([ev("later", 60, 30), ev("now", -5, 30)], now)?.id).toBe("now");
    expect(pickNextMeeting([ev("later", 60, 30), ev("started", -20, 60)], now)?.id).toBe("later");
    expect(pickNextMeeting([ev("past", -90, 30)], now)).toBeNull();
  });

  it("skips all-day events, focus blocks and cancelled events", () => {
    const events = [ev("holiday", 0, 1440, { allDay: true }), ev("focus", 10, 60, { focus: true }), ev("gone", 15, 30, { cancelled: true }), ev("board", 30, 60)];
    expect(pickNextMeeting(events, now)?.id).toBe("board");
  });

  it("lists the other people, not the user", () => {
    const e = ev("sync", 0, 30, { attendees: [{ email: "Me@x.com", self: true }, { email: "Ada@Partner.com", name: "Ada Obi" }, { email: "nobody" }] });
    expect(otherPeople(e)).toEqual([{ email: "ada@partner.com", name: "Ada Obi" }]);
  });

  it("finds recent threads with those people, newest first, saying who wrote last", () => {
    const msg = (from: string, to: string, minutesAgo: number, snippet = "Hi") => ({
      id: `${from}${minutesAgo}`,
      threadId: "t",
      from: { email: from, name: from.split("@")[0] },
      to: [{ email: to }],
      cc: [],
      subject: "s",
      snippet,
      sentAt: new Date(now.getTime() - minutesAgo * 60_000),
      labels: [],
      bulk: {},
    });
    const threads: MailThread[] = [
      { id: "old", subject: "Contract", messages: [msg("ada@partner.com", "me@x.com", 600)] },
      { id: "new", subject: "Agenda", messages: [msg("ada@partner.com", "me@x.com", 120), msg("me@x.com", "ada@partner.com", 60, "Here it is")] },
      { id: "other", subject: "Lunch", messages: [msg("femi@x.com", "me@x.com", 30)] },
    ];
    const facts = threadsWith(threads, ["Ada@partner.com"], ["me@x.com"]);
    expect(facts.map((f) => f.threadId)).toEqual(["new", "old"]);
    expect(facts[0]).toMatchObject({ subject: "Agenda", lastFrom: "you", snippet: "Here it is" });
    expect(facts[1]!.lastFrom).toBe("ada");
    expect(threadsWith(threads, [], ["me@x.com"])).toEqual([]);
  });

  it("matches tasks and cards that mention a person by first name or address", () => {
    const ada = { email: "ada.obi@partner.com", name: "Ada Obi" };
    expect(mentionsPerson("Send the deck to Ada by Friday", ada)).toBe(true);
    expect(mentionsPerson("Call ada.obi about the lease", ada)).toBe(true);
    expect(mentionsPerson("Adapt the slides", ada)).toBe(false);
    expect(mentionsPerson("Anything", { email: "jo@x.com" })).toBe(false);
  });
});

describe("catch-up window", () => {
  it("is 12 hours by default, 1 to 168 when given", () => {
    expect(catchUpSince(undefined, now)).toEqual({ ok: true, since: new Date(now.getTime() - 12 * 3_600_000), hours: 12 });
    expect(catchUpSince(36.4, now)).toEqual({ ok: true, since: new Date(now.getTime() - 36 * 3_600_000), hours: 36 });
    expect(catchUpSince(0, now).ok).toBe(false);
    expect(catchUpSince(200, now).ok).toBe(false);
    expect(catchUpSince("12", now).ok).toBe(false);
  });
});
