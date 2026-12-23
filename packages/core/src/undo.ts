/**
 * Undo anything for 24 hours (idea 5). Every action Aidra logs carries what is
 * needed to reverse it; for 24 hours after the action, one tap reverses it.
 * After that the option ends. Shared by the server and both apps.
 */

export const UNDO_WINDOW_MS = 24 * 60 * 60_000;

/** Start and end as the action left an event, to tell whether it has changed since. */
export interface EventTimes {
  start: string;
  end: string;
}

/**
 * How to reverse one action, and (`after`) how the item looked right after it:
 * an undo is refused when the item has changed since, so it never overwrites a
 * later change.
 */
export type UndoPlan =
  | { kind: "task.delete"; taskId: string } // the action added a task (it must still be open)
  | { kind: "task.reopen"; taskId: string } // the action finished a task (it must still be done)
  | { kind: "calendar.cancel"; eventId: string; after: EventTimes } // the action added an event
  | { kind: "calendar.move"; eventId: string; start: string; end: string; after: EventTimes } // the action moved an event
  | {
      kind: "calendar.create"; // the action cancelled an event; Google keeps it, so it is restored by id when it can be
      eventId?: string;
      event: { title: string; start: string; end: string; location?: string; attendees?: string[]; focus?: boolean };
    }
  | { kind: "reminder.delete"; reminderId: string; after: { remindAt: string } } // the action set a reminder
  | { kind: "reminder.restore"; reminderId: string; remindAt: string; done: boolean; after: { remindAt: string; done: boolean } }; // snoozed or completed one

const ID = /^[A-Za-z0-9_@.:-]{1,200}$/;
const isTime = (v: unknown): v is string => typeof v === "string" && !Number.isNaN(Date.parse(v));
const isId = (v: unknown): v is string => typeof v === "string" && ID.test(v);
const times = (v: unknown): EventTimes | undefined => {
  const t = v as Record<string, unknown> | undefined;
  return t && isTime(t.start) && isTime(t.end) ? { start: t.start, end: t.end } : undefined;
};

/** Reads a stored undo plan; anything malformed is null (no Undo offered). */
export function parseUndo(raw: unknown): UndoPlan | null {
  if (typeof raw !== "object" || raw === null) return null;
  const r = raw as Record<string, unknown>;
  switch (r.kind) {
    case "task.delete":
    case "task.reopen":
      return isId(r.taskId) ? { kind: r.kind, taskId: r.taskId } : null;
    case "calendar.cancel": {
      // Plans without the after-state (recorded before it existed) can't be checked, so they offer no Undo.
      const after = times(r.after);
      return isId(r.eventId) && after ? { kind: "calendar.cancel", eventId: r.eventId, after } : null;
    }
    case "calendar.move": {
      const after = times(r.after);
      return isId(r.eventId) && isTime(r.start) && isTime(r.end) && Date.parse(r.end) > Date.parse(r.start) && after
        ? { kind: "calendar.move", eventId: r.eventId, start: r.start, end: r.end, after }
        : null;
    }
    case "calendar.create": {
      const e = r.event as Record<string, unknown> | undefined;
      if (!e || typeof e.title !== "string" || !isTime(e.start) || !isTime(e.end) || Date.parse(e.end) <= Date.parse(e.start)) return null;
      const attendees = Array.isArray(e.attendees) ? e.attendees.filter((a): a is string => typeof a === "string" && a.includes("@")) : [];
      return {
        kind: "calendar.create",
        ...(isId(r.eventId) ? { eventId: r.eventId } : {}),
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
    case "reminder.delete": {
      const a = r.after as Record<string, unknown> | undefined;
      return isId(r.reminderId) && a && isTime(a.remindAt) ? { kind: "reminder.delete", reminderId: r.reminderId, after: { remindAt: a.remindAt } } : null;
    }
    case "reminder.restore": {
      const a = r.after as Record<string, unknown> | undefined;
      return isId(r.reminderId) && isTime(r.remindAt) && typeof r.done === "boolean" && a && isTime(a.remindAt) && typeof a.done === "boolean"
        ? { kind: "reminder.restore", reminderId: r.reminderId, remindAt: r.remindAt, done: r.done, after: { remindAt: a.remindAt, done: a.done } }
        : null;
    }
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

/** Two times are the same moment (stored strings may differ in format). */
export const sameTime = (a: string | Date, b: string | Date) => new Date(a).getTime() === new Date(b).getTime();
