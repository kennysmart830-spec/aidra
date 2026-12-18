import { clockTime } from "@aidra/core";
import { requestCalendarChange } from "@/lib/calendar-actions";
import { calendarError, parseTime } from "@/lib/calendar-http";
import { getEvent } from "@/lib/google-calendar";
import { getProfile } from "@/lib/profile";
import { requireSession } from "@/lib/session";

type Params = { params: Promise<{ id: string }> };

/** PATCH /api/calendar/events/:id — move an event. Body: { start, end }. */
export async function PATCH(request: Request, { params }: Params) {
  const { session, response } = await requireSession();
  if (response) return response;
  const { id } = await params;
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const start = parseTime(body?.start);
  const end = parseTime(body?.end);
  if (!start || !end || end <= start) return Response.json({ error: "Start and end must be valid, with end after start." }, { status: 400 });
  const tz = (await getProfile(session.user.id))?.timeZone ?? "UTC";
  try {
    const event = await getEvent(session.user.id, id);
    const outcome = await requestCalendarChange(
      session.user.id,
      { kind: "calendar.move", eventId: id, title: event.title, start: start.toISOString(), end: end.toISOString() },
      { title: `Move ${event.title} to ${clockTime(start, tz)}?`, detail: "Everyone invited will get the update." },
    );
    return Response.json(outcome, { status: outcome.done ? 200 : 202 });
  } catch (error) {
    return calendarError(error);
  }
}

/** DELETE /api/calendar/events/:id — cancel an event. */
export async function DELETE(_request: Request, { params }: Params) {
  const { session, response } = await requireSession();
  if (response) return response;
  const { id } = await params;
  try {
    const event = await getEvent(session.user.id, id);
    const outcome = await requestCalendarChange(
      session.user.id,
      { kind: "calendar.cancel", eventId: id, title: event.title },
      { title: `Cancel ${event.title}?`, detail: "Everyone invited will be told it’s cancelled." },
    );
    return Response.json(outcome, { status: outcome.done ? 200 : 202 });
  } catch (error) {
    return calendarError(error);
  }
}
