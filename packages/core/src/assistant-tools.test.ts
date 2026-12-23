import { describe, expect, it } from "vitest";
import { MAIL_TOOLS, REMINDER_TOOLS, TASK_TOOLS, isAssistantTool, parseReminderInput, parseSnoozeInput, parseTaskInput } from "./assistant-tools";

const LONDON = "Europe/London";
const LAGOS = "Africa/Lagos";
const now = new Date("2027-01-14T12:00:00Z"); // Thursday, 12:00 in London, 13:00 in Lagos

describe("assistant tools", () => {
  it("knows its own tool names, and no others", () => {
    for (const t of [...REMINDER_TOOLS, ...TASK_TOOLS, ...MAIL_TOOLS]) expect(isAssistantTool(t.name)).toBe(true);
    expect(isAssistantTool("create_event")).toBe(false);
    expect(isAssistantTool("delete_everything")).toBe(false);
  });

  describe("create_reminder", () => {
    it("reads a local time in the user's own time zone", () => {
      const london = parseReminderInput({ title: "Call the bank", at: "2027-01-15T09:30" }, LONDON, now);
      expect(london).toEqual({ ok: true, title: "Call the bank", at: new Date("2027-01-15T09:30:00Z"), urgent: false });
      const lagos = parseReminderInput({ title: "Call the bank", at: "2027-01-15T09:30" }, LAGOS, now);
      expect(lagos.ok && lagos.at?.toISOString()).toBe("2027-01-15T08:30:00.000Z");
    });

    it("tidies the title and keeps urgent only when it is true", () => {
      const r = parseReminderInput({ title: "  Pay   the nanny ", at: "2027-01-15T09:30", urgent: true }, LONDON, now);
      expect(r.ok && [r.title, r.urgent]).toEqual(["Pay the nanny", true]);
      expect(parseReminderInput({ title: "X", at: "2027-01-15T09:30", urgent: "yes" }, LONDON, now)).toEqual({ ok: false, error: "urgent must be true or false." });
    });

    it("refuses a missing or overlong title", () => {
      expect(parseReminderInput({ at: "2027-01-15T09:30" }, LONDON, now).ok).toBe(false);
      expect(parseReminderInput({ title: "   ", at: "2027-01-15T09:30" }, LONDON, now).ok).toBe(false);
      expect(parseReminderInput({ title: "x".repeat(201), at: "2027-01-15T09:30" }, LONDON, now).ok).toBe(false);
      expect(parseReminderInput({ title: 7, at: "2027-01-15T09:30" }, LONDON, now).ok).toBe(false);
    });

    it("refuses times that are invalid or already past, allowing five minutes of slack", () => {
      expect(parseReminderInput({ title: "X", at: "2027-02-30T09:00" }, LONDON, now).ok).toBe(false);
      expect(parseReminderInput({ title: "X", at: "2027-01-15T25:00" }, LONDON, now).ok).toBe(false);
      expect(parseReminderInput({ title: "X", at: "tomorrow" }, LONDON, now).ok).toBe(false);
      expect(parseReminderInput({ title: "X" }, LONDON, now).ok).toBe(false);
      expect(parseReminderInput({ title: "X", at: "2027-01-14T11:50" }, LONDON, now)).toEqual({ ok: false, error: "That time has already passed." });
      expect(parseReminderInput({ title: "X", at: "2027-01-14T11:56" }, LONDON, now).ok).toBe(true);
    });

    it("takes a repeat rule instead of a time, never both", () => {
      const weekly = parseReminderInput({ title: "Weekly review", repeat: { freq: "weekly", days: ["mon"], time: "09:00", start: "2027-01-18" } }, LONDON, now);
      expect(weekly.ok && weekly.repeat).toEqual({ freq: "weekly", days: ["mon"], time: "09:00", start: "2027-01-18" });
      expect(weekly.ok && weekly.at).toBeUndefined();
      expect(parseReminderInput({ title: "X", at: "2027-01-15T09:30", repeat: { freq: "daily", time: "09:00", start: "2027-01-15" } }, LONDON, now)).toEqual({
        ok: false,
        error: "Give at or repeat, not both.",
      });
      expect(parseReminderInput({ title: "X", repeat: { freq: "hourly", time: "09:00", start: "2027-01-15" } }, LONDON, now).ok).toBe(false);
      expect(parseReminderInput({ title: "X", repeat: null, at: "2027-01-15T09:30" }, LONDON, now).ok).toBe(true);
    });
  });

  describe("snooze_reminder", () => {
    it("takes the three snooze options only", () => {
      expect(parseSnoozeInput({ reminder_id: " r1 ", option: "morning" })).toEqual({ ok: true, id: "r1", option: "morning" });
      expect(parseSnoozeInput({ reminder_id: "r1", option: "10m" }).ok).toBe(true);
      expect(parseSnoozeInput({ reminder_id: "r1", option: "1h" }).ok).toBe(true);
      expect(parseSnoozeInput({ reminder_id: "r1", option: "2d" }).ok).toBe(false);
      expect(parseSnoozeInput({ option: "1h" })).toEqual({ ok: false, error: "reminder_id is needed. Look it up with list_reminders." });
    });
  });

  describe("add_task", () => {
    it("takes a title, and an optional real due day and notes", () => {
      expect(parseTaskInput({ title: "Send the Q1 deck" })).toEqual({ ok: true, title: "Send the Q1 deck" });
      expect(parseTaskInput({ title: "Send the deck", due: "2027-01-15", notes: "To Femi" })).toEqual({ ok: true, title: "Send the deck", due: "2027-01-15", notes: "To Femi" });
      expect(parseTaskInput({ title: "Send the deck", due: "", notes: "" })).toEqual({ ok: true, title: "Send the deck" });
      expect(parseTaskInput({ title: "Send the deck", due: null })).toEqual({ ok: true, title: "Send the deck" });
    });

    it("refuses impossible days and bad input", () => {
      expect(parseTaskInput({ title: "X", due: "2027-02-30" })).toEqual({ ok: false, error: "due must be a date, YYYY-MM-DD." });
      expect(parseTaskInput({ title: "X", due: "15/01/2027" }).ok).toBe(false);
      expect(parseTaskInput({ title: "X", due: 20270115 }).ok).toBe(false);
      expect(parseTaskInput({ title: "" }).ok).toBe(false);
      expect(parseTaskInput({ title: "X", notes: "n".repeat(1001) })).toEqual({ ok: false, error: "notes must be up to 1,000 characters." });
    });
  });
});
