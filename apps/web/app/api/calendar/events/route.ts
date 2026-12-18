import { clockTime } from "@aidra/core";
import { requestCalendarChange } from "@/lib/calendar-actions";
import { calendarError, parseEmails, parseTime } from "@/lib/calendar-http";
import { getProfile } from "@/lib/profile";
import { requireSession } from "@/lib/session";

/**
 * POST /api/calendar/events — add an event.
 * Body: { title, start, end, attendees?: string[], location? } (times as ISO strings).
 * With attendees, it waits in "Needs you" before invitations go out.
 */
export async function POST(request: Request) {
  const { session, response } = await requireSession();
  if (response) return response;
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const title = typeof body?.title === "string" ? body.title.trim() : "";
  const start = parseTime(body?.start);
  const end = parseTime(body?.end);
  const attendees = parseEmails(body?.attendees);
  const location = typeof body?.location === "string" ? body.location.trim().slice(0, 200) : undefined;
  if (!title || title.length > 200) return Response.json({ error: "Title must be 1 to 200 characters." }, { status: 400 });
  if (!start || !end || end <= start) return Response.json({ error: "Start and end must be valid, with end after start." }, { status: 400 });
  if (!attendees) return Response.json({ error: "Attendees must be a list of email addresses." }, { status: 400 });
  const tz = (await getProfile(session.user.id))?.timeZone ?? "UTC";
  try {
    const outcome = await requestCalendarChange(
      session.user.id,
      { kind: "calendar.create", event: { title, start: start.toISOString(), end: end.toISOString(), attendees, location } },
      {
        title: `Add ${title} at ${clockTime(start, tz)} and invite ${attendees.length} ${attendees.length === 1 ? "person" : "people"}?`,
        detail: attendees.join(", "),
      },
    );
    return Response.json(outcome, { status: outcome.done ? 201 : 202 });
  } catch (error) {
    return calendarError(error);
  }
}
