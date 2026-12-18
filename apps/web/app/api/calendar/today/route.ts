import { clockTime } from "@aidra/core";
import { today } from "@/lib/calendar-actions";
import { calendarError } from "@/lib/calendar-http";
import { requireSession } from "@/lib/session";

export const dynamic = "force-dynamic";

/** GET /api/calendar/today — today's events in your time zone (and clash proposals). */
export async function GET() {
  const { session, response } = await requireSession();
  if (response) return response;
  try {
    const view = await today(session.user.id);
    return Response.json({
      ...view,
      events: view.events.map((e) => ({ ...e, time: e.allDay ? "All day" : clockTime(e.start, view.timeZone) })),
    });
  } catch (error) {
    return calendarError(error);
  }
}
