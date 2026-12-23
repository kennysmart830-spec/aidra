/**
 * Undo anything for 24 hours (idea 5). Every action Aidra logs carries what is
 * needed to reverse it; for 24 hours after the action, one tap reverses it.
 * After that the option ends. Shared by the server and both apps.
 */

export const UNDO_WINDOW_MS = 24 * 60 * 60_000;

/** How to reverse one action. */
export type UndoPlan =
  | { kind: "task.delete"; taskId: string } // the action added a task
  | { kind: "task.reopen"; taskId: string } // the action finished a task
  | { kind: "calendar.cancel"; eventId: string } // the action added an event
  | { kind: "calendar.move"; eventId: string; start: string; end: string } // the action moved an event
  | {
      kind: "calendar.create"; // the action cancelled an event
      event: { title: string; start: string; end: string; location?: string; attendees?: string[]; focus?: boolean };
    }
  | { kind: "reminder.delete"; reminderId: string } // the action set a reminder
  | { kind: "reminder.restore"; reminderId: string; remindAt: string; done: boolean }; // snoozed or completed one

const ID = /^[A-Za-z0-9_@.:-]{1,200}$/;
const isTime = (v: unknown): v is string => typeof v === "string" && !Number.isNaN(Date.parse(v));
const isId = (v: unknown): v is string => typeof v === "string" && ID.test(v);

/** Reads a stored undo plan; anything malformed is null (no Undo offered). */
export function parseUndo(raw: unknown): UndoPlan | null {
  if (typeof raw !== "object" || raw === null) return null;
  const r = raw as Record<string, unknown>;
  switch (r.kind) {
    case "task.delete":
    case "task.reopen":
      return isId(r.taskId) ? { kind: r.kind, taskId: r.taskId } : null;
    case "calendar.cancel":
      return isId(r.eventId) ? { kind: "calendar.cancel", eventId: r.eventId } : null;
    case "calendar.move":
      return isId(r.eventId) && isTime(r.start) && isTime(r.end) && Date.parse(r.end) > Date.parse(r.start)
        ? { kind: "calendar.move", eventId: r.eventId, start: r.start, end: r.end }
        : null;
    case "calendar.create": {
      const e = r.event as Record<string, unknown> | undefined;
      if (!e || typeof e.title !== "string" || !isTime(e.start) || !isTime(e.end) || Date.parse(e.end) <= Date.parse(e.start)) return null;
      const attendees = Array.isArray(e.attendees) ? e.attendees.filter((a): a is string => typeof a === "string" && a.includes("@")) : [];
      return {
        kind: "calendar.create",
        event: {
          title: e.title,
          start: e.start,
          end: e.end,
          ...(typeof e.location === "string" && e.location ? { location: e.location } : {}),
          ...(attendees.length > 0 ? { attendees } : {}),
          ...(e.focus === true ? { focus: true } : {}),
        },
      };
    }
    case "reminder.delete":
      return isId(r.reminderId) ? { kind: "reminder.delete", reminderId: r.reminderId } : null;
    case "reminder.restore":
      return isId(r.reminderId) && isTime(r.remindAt) && typeof r.done === "boolean"
        ? { kind: "reminder.restore", reminderId: r.reminderId, remindAt: r.remindAt, done: r.done }
        : null;
    default:
      return null;
  }
}

export type UndoState =
  | { canUndo: true; until: Date }
  | { canUndo: false; why: "undone" | "expired" | "not_undoable" };

/** Whether an action can still be undone, and until when. */
export function undoState(action: { status: string; createdAt: Date; undo: unknown }, now: Date): UndoState {
  if (action.status === "undone") return { canUndo: false, why: "undone" };
  if (action.status !== "done" || !parseUndo(action.undo)) return { canUndo: false, why: "not_undoable" };
  const until = new Date(action.createdAt.getTime() + UNDO_WINDOW_MS);
  return until > now ? { canUndo: true, until } : { canUndo: false, why: "expired" };
}

/** True when undoing it changes something other people see (invitations, a shared event). */
export const undoNotifiesOthers = (plan: UndoPlan, sharedAction: boolean) =>
  plan.kind.startsWith("calendar.") && (sharedAction || (plan.kind === "calendar.create" && (plan.event.attendees?.length ?? 0) > 0));
