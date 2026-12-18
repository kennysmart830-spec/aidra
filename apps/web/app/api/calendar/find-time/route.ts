import { clockTime, dayBounds, freeSlots, localDate, zonedTime, type Interval } from "@aidra/core";
import { calendarError, parseEmails } from "@/lib/calendar-http";
import { busyTimes } from "@/lib/google-calendar";
import { getProfile } from "@/lib/profile";
import { requireSession } from "@/lib/session";

/**
 * POST /api/calendar/find-time — times that suit you and the people invited.
 * Body: { minutes, attendees?: string[], days?: number (1-10, default 5) }.
 * Looks between 09:00 and 18:00 on weekdays, from now on.
 */
export async function POST(request: Request) {
  const { session, response } = await requireSession();
  if (response) return response;
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const minutes = Number(body?.minutes);
  const days = Math.min(10, Math.max(1, Number(body?.days ?? 5)));
  const attendees = parseEmails(body?.attendees);
  if (!Number.isInteger(minutes) || minutes < 5 || minutes > 480)
    return Response.json({ error: "minutes must be between 5 and 480." }, { status: 400 });
  if (!attendees) return Response.json({ error: "Attendees must be a list of email addresses." }, { status: 400 });

  const tz = (await getProfile(session.user.id))?.timeZone ?? "UTC";
  const now = new Date();
  const range: Interval = { start: now, end: new Date(dayBounds(now, tz).start.getTime() + (days + 1) * 86_400_000) };
  try {
    const { busy, unknown } = await busyTimes(session.user.id, attendees, range);
    const slots: { start: string; end: string; label: string }[] = [];
    for (let d = 0; d < days + 3 && slots.length < 6; d++) {
      const date = localDate(new Date(now.getTime() + d * 86_400_000), tz);
      const weekday = new Date(`${date}T12:00:00Z`).getUTCDay();
      if (weekday === 0 || weekday === 6) continue;
      const window = { start: zonedTime(date, 9, 0, tz), end: zonedTime(date, 18, 0, tz) };
      if (window.end <= now) continue;
      if (window.start < now) window.start = now;
      for (const s of freeSlots(busy, window, minutes, { limit: 2, bufferMinutes: 5 })) {
        const dayLabel = new Intl.DateTimeFormat("en-GB", { timeZone: tz, weekday: "short", day: "numeric", month: "short" }).format(s.start);
        slots.push({ start: s.start.toISOString(), end: s.end.toISOString(), label: `${dayLabel}, ${clockTime(s.start, tz)}` });
      }
    }
    return Response.json({
      slots,
      // People whose calendars Google won't show us; Aidra can only avoid your own busy times for them.
      couldNotSee: unknown,
    });
  } catch (error) {
    return calendarError(error);
  }
}
