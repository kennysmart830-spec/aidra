import { describe, expect, it } from "vitest";
import { UNDO_WINDOW_MS, parseUndo, undoNotifiesOthers, undoState } from "./undo";

const at = new Date("2027-01-14T10:00:00Z");

describe("undo for 24 hours", () => {
  it("offers Undo for 24 hours after the action, then not", () => {
    const action = { status: "done", createdAt: at, undo: { kind: "task.delete", taskId: "t1" } };
    expect(undoState(action, new Date(at.getTime() + 60_000))).toEqual({ canUndo: true, until: new Date(at.getTime() + UNDO_WINDOW_MS) });
    expect(undoState(action, new Date(at.getTime() + UNDO_WINDOW_MS - 1)).canUndo).toBe(true);
    expect(undoState(action, new Date(at.getTime() + UNDO_WINDOW_MS))).toEqual({ canUndo: false, why: "expired" });
  });

  it("never twice, and not for actions that can't be reversed", () => {
    expect(undoState({ status: "undone", createdAt: at, undo: { kind: "task.delete", taskId: "t1" } }, at)).toEqual({ canUndo: false, why: "undone" });
    expect(undoState({ status: "done", createdAt: at, undo: null }, at)).toEqual({ canUndo: false, why: "not_undoable" });
    expect(undoState({ status: "failed", createdAt: at, undo: { kind: "task.delete", taskId: "t1" } }, at).canUndo).toBe(false);
  });

  it("reads every kind of stored plan, and refuses malformed ones", () => {
    expect(parseUndo({ kind: "task.reopen", taskId: "t1" })).toEqual({ kind: "task.reopen", taskId: "t1" });
    expect(parseUndo({ kind: "calendar.cancel", eventId: "abc123" })).toEqual({ kind: "calendar.cancel", eventId: "abc123" });
    expect(parseUndo({ kind: "calendar.move", eventId: "e1", start: "2027-01-14T10:00:00Z", end: "2027-01-14T11:00:00Z" })?.kind).toBe("calendar.move");
    expect(parseUndo({ kind: "calendar.move", eventId: "e1", start: "2027-01-14T11:00:00Z", end: "2027-01-14T10:00:00Z" })).toBeNull();
    expect(parseUndo({ kind: "reminder.restore", reminderId: "r1", remindAt: "2027-01-14T09:00:00Z", done: false })?.kind).toBe("reminder.restore");
    expect(parseUndo({ kind: "reminder.restore", reminderId: "r1", remindAt: "soon", done: false })).toBeNull();
    expect(parseUndo({ kind: "task.delete", taskId: "../../etc" })).toBeNull();
    expect(parseUndo({ kind: "drop.tables" })).toBeNull();
    expect(parseUndo("task.delete")).toBeNull();
    expect(parseUndo(null)).toBeNull();
  });

  it("keeps a cancelled event's guests and focus mark, dropping anything odd", () => {
    const plan = parseUndo({
      kind: "calendar.create",
      event: { title: "Board", start: "2027-01-14T10:00:00Z", end: "2027-01-14T11:00:00Z", attendees: ["a@x.com", 5, "nobody"], focus: "yes", extra: 1 },
    });
    expect(plan).toEqual({ kind: "calendar.create", event: { title: "Board", start: "2027-01-14T10:00:00Z", end: "2027-01-14T11:00:00Z", attendees: ["a@x.com"] } });
  });

  it("knows when undoing reaches other people", () => {
    expect(undoNotifiesOthers({ kind: "task.delete", taskId: "t" }, false)).toBe(false);
    expect(undoNotifiesOthers({ kind: "calendar.cancel", eventId: "e" }, false)).toBe(false);
    expect(undoNotifiesOthers({ kind: "calendar.cancel", eventId: "e" }, true)).toBe(true);
    expect(undoNotifiesOthers({ kind: "calendar.create", event: { title: "B", start: "2027-01-14T10:00:00Z", end: "2027-01-14T11:00:00Z", attendees: ["a@x.com"] } }, false)).toBe(true);
  });
});
