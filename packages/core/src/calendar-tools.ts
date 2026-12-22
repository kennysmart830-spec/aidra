/**
 * Calendar tools for the assistant: what Aidra may ask to do with the
 * calendar, and the checks on what it asks. Pure functions, so the rules are
 * tested here; the server (apps/web/lib/calendar-tools-server.ts) carries
 * them out through the single door, requestCalendarChange().
 */
import { clockTime, dayPhraseStart, dayPhrase, localDate, zonedTime, type CalEvent } from "./calendar";

/** A tool definition in the shape the Claude API expects. */
export interface ToolDefinition {
  name: string;
  description: string;
  input_schema: { type: "object"; properties: Record<string, unknown>; required?: string[] };
}

export type CalendarToolName = "list_events" | "create_event" | "move_event" | "cancel_event";

const LOCAL_TIME = "Local wall-clock time in the user's time zone, as YYYY-MM-DDTHH:mm (for example 2027-01-14T15:30).";

export const CALENDAR_TOOLS: readonly ToolDefinition[] = [
  {
    name: "list_events",
    description:
      "Lists the user's calendar events for one or more days, with each event's id. Call this before moving or cancelling an event, to find its id.",
    input_schema: {
      type: "object",
      properties: {
        date: { type: "string", description: "First day, as YYYY-MM-DD in the user's time zone." },
        days: { type: "integer", minimum: 1, maximum: 14, description: "How many days to list (default 1)." },
      },
      required: ["date"],
    },
  },
  {
    name: "create_event",
    description:
      "Adds an event to the user's calendar. Events with guests wait for the user's approval before invitations go out; private events may be added at once, depending on the user's settings. The result says which happened.",
    input_schema: {
      type: "object",
      properties: {
        title: { type: "string", description: "Short title, as the user would write it." },
        start: { type: "string", description: LOCAL_TIME },
        end: { type: "string", description: `${LOCAL_TIME} Give end or duration_minutes.` },
        duration_minutes: { type: "integer", minimum: 5, maximum: 1440 },
        attendees: { type: "array", items: { type: "string" }, description: "Guests' email addresses. Only addresses the user gave." },
        location: { type: "string" },
        focus: {
          type: "boolean",
          description:
            "True for a focus block: private time the user wants kept free for deep work. Aidra protects it (when something clashes with it, Aidra suggests moving the other event). No guests.",
        },
      },
      required: ["title", "start"],
    },
  },
  {
    name: "move_event",
    description:
      "Moves an event to a new time. Keeps its length unless a new end is given. If other people are invited, the move waits for the user's approval.",
    input_schema: {
      type: "object",
      properties: {
        event_id: { type: "string", description: "The id from list_events." },
        start: { type: "string", description: LOCAL_TIME },
        end: { type: "string", description: `Optional. ${LOCAL_TIME}` },
      },
      required: ["event_id", "start"],
    },
  },
  {
    name: "cancel_event",
    description:
      "Cancels (deletes) an event. If other people are invited, the cancellation waits for the user's approval. Only cancel an event the user clearly asked to cancel.",
    input_schema: {
      type: "object",
      properties: { event_id: { type: "string", description: "The id from list_events." } },
      required: ["event_id"],
    },
  },
];

export function isCalendarTool(name: string): name is CalendarToolName {
  return CALENDAR_TOOLS.some((t) => t.name === name);
}

const LOCAL = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}):(\d{2})(?::\d{2})?$/;
const WITH_OFFSET = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_LENGTH_MS = 24 * 60 * 60_000;

/** A time the assistant gave: local wall-clock time in the user's zone, or a full time with an offset. */
export function parseToolTime(value: unknown, timeZone: string): Date | null {
  if (typeof value !== "string") return null;
  const text = value.trim();
  const local = LOCAL.exec(text);
  if (local) {
    const [, date, h, m] = local as unknown as [string, string, string, string];
    const hour = Number(h);
    const minute = Number(m);
    if (hour > 23 || minute > 59 || !validDate(date)) return null;
    return zonedTime(date, hour, minute, timeZone);
  }
  if (WITH_OFFSET.test(text)) {
    const d = new Date(text);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  return null;
}

function validDate(date: string): boolean {
  const d = new Date(`${date}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === date;
}

function text(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const t = value.trim().replace(/\s+/g, " ");
  return t.length > 0 && t.length <= max ? t : null;
}

/** A refusal the assistant reads (and passes on in plain words). */
export interface ToolProblem {
  ok: false;
  error: string;
}

export interface ListRequest {
  ok: true;
  date: string;
  days: number;
}

export function parseListInput(input: Record<string, unknown>): ListRequest | ToolProblem {
  const date = typeof input.date === "string" ? input.date.trim() : "";
  if (!DATE.test(date) || !validDate(date)) return { ok: false, error: "date must be YYYY-MM-DD." };
  const days = input.days === undefined ? 1 : Number(input.days);
  if (!Number.isInteger(days) || days < 1 || days > 14) return { ok: false, error: "days must be a whole number from 1 to 14." };
  return { ok: true, date, days };
}

export interface CreateRequest {
  ok: true;
  event: { title: string; start: string; end: string; attendees?: string[]; location?: string; focus?: boolean };
  ask: { title: string; detail: string };
}

/** Checks a create_event request. Times in the past (more than 5 minutes ago) are refused. */
export function parseCreateInput(input: Record<string, unknown>, timeZone: string, now: Date): CreateRequest | ToolProblem {
  const title = text(input.title, 200);
  if (!title) return { ok: false, error: "A title of up to 200 characters is needed." };
  const start = parseToolTime(input.start, timeZone);
  if (!start) return { ok: false, error: "start must be YYYY-MM-DDTHH:mm in the user's time zone." };
  let end: Date | null = null;
  if (input.end !== undefined) {
    end = parseToolTime(input.end, timeZone);
    if (!end) return { ok: false, error: "end must be YYYY-MM-DDTHH:mm in the user's time zone." };
  } else if (input.duration_minutes !== undefined) {
    const minutes = Number(input.duration_minutes);
    if (!Number.isInteger(minutes) || minutes < 5 || minutes > 1440) return { ok: false, error: "duration_minutes must be from 5 to 1440." };
    end = new Date(start.getTime() + minutes * 60_000);
  } else {
    end = new Date(start.getTime() + 30 * 60_000);
  }
  const length = end.getTime() - start.getTime();
  if (length <= 0) return { ok: false, error: "The event must end after it starts." };
  if (length > MAX_LENGTH_MS) return { ok: false, error: "Events longer than a day can't be added this way." };
  if (start.getTime() < now.getTime() - 5 * 60_000) return { ok: false, error: "That time has already passed." };

  let attendees: string[] | undefined;
  if (input.attendees !== undefined) {
    if (!Array.isArray(input.attendees) || input.attendees.length > 50) return { ok: false, error: "attendees must be a list of up to 50 email addresses." };
    const list = input.attendees.map((a) => (typeof a === "string" ? a.trim().toLowerCase() : ""));
    const bad = list.find((a) => !EMAIL.test(a));
    if (bad !== undefined) return { ok: false, error: `"${bad}" is not an email address. Ask the user for the guest's email.` };
    attendees = [...new Set(list)];
    if (attendees.length === 0) attendees = undefined;
  }
  if (input.focus !== undefined && typeof input.focus !== "boolean") return { ok: false, error: "focus must be true or false." };
  const focus = input.focus === true;
  if (focus && attendees) return { ok: false, error: "A focus block is private time, so it can't have guests." };
  const location = input.location === undefined ? undefined : text(input.location, 300);
  if (input.location !== undefined && !location) return { ok: false, error: "location must be up to 300 characters." };

  const when = `${dayPhraseStart(start, timeZone, now)} at ${clockTime(start, timeZone)}`;
  const guests = attendees ? ` with ${attendees.join(", ")}` : "";
  return {
    ok: true,
    event: {
      title,
      start: start.toISOString(),
      end: end.toISOString(),
      ...(attendees ? { attendees } : {}),
      ...(location ? { location } : {}),
      ...(focus ? { focus: true } : {}),
    },
    ask: {
      title: `Add ${title}${guests}?`,
      detail: `${when}, until ${clockTime(end, timeZone)}.${attendees ? " Guests get an invitation when you approve." : ""}`,
    },
  };
}

export interface MoveRequest {
  ok: true;
  start: string;
  end: string;
  ask: { title: string; detail: string };
}

/** Checks a move_event request against the event as it is now. */
export function parseMoveInput(
  input: Record<string, unknown>,
  event: Pick<CalEvent, "title" | "start" | "end" | "allDay">,
  timeZone: string,
  now: Date,
): MoveRequest | ToolProblem {
  if (event.allDay) return { ok: false, error: "All-day events can't be moved this way yet." };
  const start = parseToolTime(input.start, timeZone);
  if (!start) return { ok: false, error: "start must be YYYY-MM-DDTHH:mm in the user's time zone." };
  let end: Date;
  if (input.end !== undefined) {
    const e = parseToolTime(input.end, timeZone);
    if (!e) return { ok: false, error: "end must be YYYY-MM-DDTHH:mm in the user's time zone." };
    end = e;
  } else {
    end = new Date(start.getTime() + (event.end.getTime() - event.start.getTime()));
  }
  const length = end.getTime() - start.getTime();
  if (length <= 0) return { ok: false, error: "The event must end after it starts." };
  if (length > MAX_LENGTH_MS) return { ok: false, error: "Events longer than a day can't be moved this way." };
  if (start.getTime() < now.getTime() - 5 * 60_000) return { ok: false, error: "That time has already passed." };
  if (start.getTime() === event.start.getTime() && end.getTime() === event.end.getTime())
    return { ok: false, error: "The event is already at that time." };
  return {
    ok: true,
    start: start.toISOString(),
    end: end.toISOString(),
    ask: {
      title: `Move ${event.title} to ${clockTime(start, timeZone)}?`,
      detail: `From ${clockTime(event.start, timeZone)} ${dayPhrase(event.start, timeZone, now)} to ${clockTime(start, timeZone)} ${dayPhrase(start, timeZone, now)}.`,
    },
  };
}

/** The approval card for cancelling an event. */
export function cancelAsk(
  event: Pick<CalEvent, "title" | "start">,
  timeZone: string,
  now: Date = new Date(),
): { title: string; detail: string } {
  return {
    title: `Cancel ${event.title}?`,
    detail: `${dayPhraseStart(event.start, timeZone, now)} at ${clockTime(event.start, timeZone)}. Guests are told it's cancelled when you approve.`,
  };
}

/** An event as the assistant sees it: local times, no private details beyond what it needs. */
export function eventForTool(e: CalEvent, timeZone: string) {
  return {
    id: e.id,
    title: e.title,
    date: localDate(e.start, timeZone),
    start: e.allDay ? "all day" : clockTime(e.start, timeZone),
    end: e.allDay ? "" : clockTime(e.end, timeZone),
    guests: (e.attendees ?? []).filter((a) => !a.self).length,
    youOrganise: e.organizerSelf ?? false,
    ...(e.focus ? { protectedFocus: true } : {}),
    ...(e.location ? { location: e.location } : {}),
  };
}

/** The parts of a calendar change that decide whether two requests are the same change. */
export type ChangeRequest =
  | { kind: "calendar.create"; event: { title: string; start: string; end: string; attendees?: string[] } }
  | { kind: "calendar.move"; eventId: string; start: string; end: string }
  | { kind: "calendar.cancel"; eventId: string };

/**
 * A fingerprint of a change, so the same request sent twice (a resent message,
 * or the assistant asking twice) is recognised and not carried out twice.
 */
export function changeKey(change: ChangeRequest): string {
  const t = (iso: string) => new Date(iso).toISOString();
  if (change.kind === "calendar.create") {
    const e = change.event;
    const guests = [...(e.attendees ?? [])].map((a) => a.toLowerCase()).sort().join(",");
    return `ask:create:${e.title.trim().toLowerCase()}:${t(e.start)}:${t(e.end)}:${guests}`;
  }
  if (change.kind === "calendar.move") return `ask:move:${change.eventId}:${t(change.start)}:${t(change.end)}`;
  return `ask:cancel:${change.eventId}`;
}

/** An event already on the calendar that is the one being added (same title, same start and end). */
export function findSameEvent(
  events: readonly CalEvent[],
  wanted: { title: string; start: string; end: string },
): CalEvent | undefined {
  const title = wanted.title.trim().toLowerCase();
  const start = new Date(wanted.start).getTime();
  const end = new Date(wanted.end).getTime();
  return events.find((e) => e.title.trim().toLowerCase() === title && e.start.getTime() === start && e.end.getTime() === end);
}
