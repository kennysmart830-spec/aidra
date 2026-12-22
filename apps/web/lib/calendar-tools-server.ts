import "server-only";
import {
  cancelAsk,
  dayBounds,
  eventForTool,
  isCalendarTool,
  parseCreateInput,
  parseListInput,
  parseMoveInput,
  zonedTime,
} from "@aidra/core";
import { requestCalendarChange, type Outcome } from "./calendar-actions";
import { calendarAccount, CalendarNotConnected, getEvent, GoogleApiError, listEvents } from "./google-calendar";

/** True when the user's Google Calendar is connected, so Aidra can be given the calendar tools. */
export async function hasCalendar(userId: string): Promise<boolean> {
  return (await calendarAccount(userId)) !== null;
}

/** What a tool call did, for the reply and in case the reply is cut off. */
export interface ToolRun {
  /** Text handed back to the assistant (JSON). */
  result: string;
  isError: boolean;
  /** Set when the calendar changed or a "Needs you" card was made, in plain words. */
  acted?: string;
}

function outcomeResult(outcome: Outcome): ToolRun {
  if (outcome.done && outcome.alreadyDone)
    return { result: JSON.stringify({ status: "already_done", summary: `Nothing changed: ${outcome.summary}` }), isError: false };
  if (outcome.done) return { result: JSON.stringify({ status: "done", summary: outcome.summary }), isError: false, acted: outcome.summary };
  if (outcome.alreadyWaiting)
    return {
      result: JSON.stringify({ status: "already_waiting_for_approval", summary: `Already waiting in Needs you: ${outcome.title}` }),
      isError: false,
    };
  return {
    result: JSON.stringify({
      status: "waiting_for_approval",
      summary: `Waiting in Needs you: ${outcome.title}`,
    }),
    isError: false,
    acted: `Waiting for your OK: ${outcome.title}`,
  };
}

const problem = (error: string): ToolRun => ({ result: JSON.stringify({ error }), isError: true });

/**
 * Carries out one calendar tool call from the assistant. Every change goes
 * through requestCalendarChange(), so the autonomy rules apply: changes that
 * notify other people wait in "Needs you".
 */
export async function runCalendarTool(
  userId: string,
  timeZone: string,
  name: string,
  input: Record<string, unknown>,
  now = new Date(),
): Promise<ToolRun> {
  if (!isCalendarTool(name)) return problem(`Unknown tool ${name}.`);
  try {
    if (name === "list_events") {
      const req = parseListInput(input);
      if (!req.ok) return problem(req.error);
      const first = zonedTime(req.date, 12, 0, timeZone);
      const range = {
        start: dayBounds(first, timeZone).start,
        end: dayBounds(new Date(first.getTime() + (req.days - 1) * 86_400_000), timeZone).end,
      };
      const events = await listEvents(userId, range);
      return {
        result: JSON.stringify({ events: events.slice(0, 60).map((e) => eventForTool(e, timeZone)), more: events.length > 60 }),
        isError: false,
      };
    }
    if (name === "create_event") {
      const req = parseCreateInput(input, timeZone, now);
      if (!req.ok) return problem(req.error);
      return outcomeResult(await requestCalendarChange(userId, { kind: "calendar.create", event: req.event }, req.ask));
    }
    const eventId = typeof input.event_id === "string" ? input.event_id.trim() : "";
    if (!eventId) return problem("event_id is needed. Look it up with list_events.");
    const event = await getEvent(userId, eventId);
    if (name === "move_event") {
      const req = parseMoveInput(input, event, timeZone, now);
      if (!req.ok) return problem(req.error);
      return outcomeResult(
        await requestCalendarChange(
          userId,
          { kind: "calendar.move", eventId: event.id, title: event.title, start: req.start, end: req.end },
          req.ask,
        ),
      );
    }
    return outcomeResult(
      await requestCalendarChange(userId, { kind: "calendar.cancel", eventId: event.id, title: event.title }, cancelAsk(event, timeZone, now)),
    );
  } catch (error) {
    if (error instanceof CalendarNotConnected) return problem("The user's Google Calendar isn't connected. Ask them to connect it on the Today page.");
    if (error instanceof GoogleApiError)
      return problem(error.status === 404 ? "No event with that id. Look it up again with list_events." : `Google Calendar said: ${error.message}`);
    console.error("Calendar tool failed:", error);
    return problem("Something went wrong with the calendar. Tell the user to check their calendar before asking again.");
  }
}
