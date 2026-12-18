import { calendarAccount } from "@/lib/google-calendar";
import { requireSession } from "@/lib/session";

/** GET /api/calendar/status — is Google Calendar connected? */
export async function GET() {
  const { session, response } = await requireSession();
  if (response) return response;
  return Response.json({ connected: Boolean(await calendarAccount(session.user.id)) });
}
