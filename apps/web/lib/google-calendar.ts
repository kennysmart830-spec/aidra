import "server-only";
import type { Attendee, CalEvent, Interval } from "@aidra/core";
import { and, eq } from "drizzle-orm";
import { headers } from "next/headers";
import { auth } from "./auth";
import { db, schema } from "./db";

/**
 * Test seam: against a local test database only, AIDRA_TEST_GOOGLE_API and
 * AIDRA_TEST_GOOGLE_TOKEN point the calendar at a fake Google Calendar
 * (see scripts/calendar-e2e.mjs). Ignored everywhere else.
 */
const testMode =
  Boolean(process.env.AIDRA_TEST_GOOGLE_API && process.env.AIDRA_TEST_GOOGLE_TOKEN) &&
  /@(localhost|127\.0\.0\.1)(:\d+)?\//.test(process.env.DATABASE_URL ?? "");

const API = testMode ? process.env.AIDRA_TEST_GOOGLE_API! : "https://www.googleapis.com/calendar/v3";

export class CalendarNotConnected extends Error {
  constructor() {
    super("Google Calendar is not connected.");
  }
}

export class GoogleApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

/** The user's Google account row, if it has calendar access. */
export async function calendarAccount(userId: string): Promise<{ id: string; scope: string } | null> {
  const rows = await db
    .select({ id: schema.accounts.id, scope: schema.accounts.scope })
    .from(schema.accounts)
    .where(and(eq(schema.accounts.userId, userId), eq(schema.accounts.providerId, "google")));
  const withCalendar = rows.find((r) => (r.scope ?? "").includes("calendar.events"));
  return withCalendar ? { id: withCalendar.id, scope: withCalendar.scope ?? "" } : null;
}

/** A valid Google access token (refreshed when needed), or CalendarNotConnected. */
async function accessToken(userId: string): Promise<string> {
  const account = await calendarAccount(userId);
  if (!account) throw new CalendarNotConnected();
  if (testMode) return process.env.AIDRA_TEST_GOOGLE_TOKEN!;
  const result = await auth.api.getAccessToken({
    body: { accountId: account.id, userId },
    headers: await headers(),
  });
  if (!result?.accessToken) throw new CalendarNotConnected();
  return result.accessToken;
}

async function google<T>(userId: string, path: string, init: RequestInit = {}): Promise<T> {
  const token = await accessToken(userId);
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json", ...(init.headers ?? {}) },
    cache: "no-store",
  });
  if (res.status === 204) return undefined as T;
  const body = (await res.json().catch(() => ({}))) as { error?: { message?: string } } & T;
  if (!res.ok) {
    if (res.status === 401 || res.status === 403) throw new CalendarNotConnected();
    throw new GoogleApiError(res.status, body.error?.message ?? `Google Calendar error ${res.status}`);
  }
  return body;
}

interface GoogleTime {
  dateTime?: string;
  date?: string;
}

interface GoogleEvent {
  id: string;
  status?: string;
  summary?: string;
  location?: string;
  hangoutLink?: string;
  start: GoogleTime;
  end: GoogleTime;
  organizer?: { self?: boolean };
  attendees?: { email: string; displayName?: string; self?: boolean; responseStatus?: Attendee["responseStatus"] }[];
  conferenceData?: { entryPoints?: { entryPointType?: string; uri?: string }[] };
  extendedProperties?: { private?: Record<string, string> };
}

/** Converts a Google event to Aidra's calendar format. */
export function fromGoogle(e: GoogleEvent): CalEvent {
  const allDay = Boolean(e.start.date && !e.start.dateTime);
  const video = e.conferenceData?.entryPoints?.find((p) => p.entryPointType === "video")?.uri;
  return {
    id: e.id,
    title: e.summary?.trim() || "(No title)",
    start: new Date(e.start.dateTime ?? `${e.start.date}T00:00:00Z`),
    end: new Date(e.end.dateTime ?? `${e.end.date}T00:00:00Z`),
    allDay,
    location: e.location,
    meetingLink: e.hangoutLink ?? video,
    organizerSelf: e.organizer?.self ?? true,
    ...(e.extendedProperties?.private?.aidra === "focus" ? { focus: true } : {}),
    ...(e.status === "cancelled" ? { cancelled: true } : {}),
    attendees: e.attendees?.map((a) => ({
      email: a.email,
      name: a.displayName,
      self: a.self,
      responseStatus: a.responseStatus,
    })),
  };
}

/** Events between two moments on the primary calendar, earliest first. */
export async function listEvents(userId: string, range: Interval): Promise<CalEvent[]> {
  const params = new URLSearchParams({
    timeMin: range.start.toISOString(),
    timeMax: range.end.toISOString(),
    singleEvents: "true",
    orderBy: "startTime",
    maxResults: "250",
  });
  const body = await google<{ items?: GoogleEvent[] }>(userId, `/calendars/primary/events?${params}`);
  return (body.items ?? []).filter((e) => e.status !== "cancelled").map(fromGoogle);
}

export async function getEvent(userId: string, eventId: string): Promise<CalEvent> {
  return fromGoogle(await google<GoogleEvent>(userId, `/calendars/primary/events/${encodeURIComponent(eventId)}`));
}

export interface NewEvent {
  title: string;
  start: Date;
  end: Date;
  attendees?: string[];
  location?: string;
  description?: string;
  /** A protected focus block (marked privately on the event, so only Aidra sees the mark). */
  focus?: boolean;
}

/** Creates an event; invitations go out when there are attendees. */
export async function createEvent(userId: string, e: NewEvent): Promise<CalEvent> {
  const invite = (e.attendees?.length ?? 0) > 0;
  const body = await google<GoogleEvent>(
    userId,
    `/calendars/primary/events?sendUpdates=${invite ? "all" : "none"}`,
    {
      method: "POST",
      body: JSON.stringify({
        summary: e.title,
        location: e.location,
        description: e.description,
        start: { dateTime: e.start.toISOString() },
        end: { dateTime: e.end.toISOString() },
        attendees: e.attendees?.map((email) => ({ email })),
        ...(e.focus ? { extendedProperties: { private: { aidra: "focus" } } } : {}),
      }),
    },
  );
  return fromGoogle(body);
}

/** Moves an event; attendees are told when there are any. */
export async function moveEvent(userId: string, eventId: string, start: Date, end: Date, notify: boolean): Promise<CalEvent> {
  const body = await google<GoogleEvent>(
    userId,
    `/calendars/primary/events/${encodeURIComponent(eventId)}?sendUpdates=${notify ? "all" : "none"}`,
    { method: "PATCH", body: JSON.stringify({ start: { dateTime: start.toISOString() }, end: { dateTime: end.toISOString() } }) },
  );
  return fromGoogle(body);
}

/** Restores a cancelled event on the same id (Google keeps it), so its guests and their replies stay. */
export async function restoreEvent(userId: string, eventId: string, notify: boolean): Promise<CalEvent> {
  const body = await google<GoogleEvent>(
    userId,
    `/calendars/primary/events/${encodeURIComponent(eventId)}?sendUpdates=${notify ? "all" : "none"}`,
    { method: "PATCH", body: JSON.stringify({ status: "confirmed" }) },
  );
  return fromGoogle(body);
}

export async function cancelEvent(userId: string, eventId: string, notify: boolean): Promise<void> {
  await google<void>(userId, `/calendars/primary/events/${encodeURIComponent(eventId)}?sendUpdates=${notify ? "all" : "none"}`, {
    method: "DELETE",
  });
}

/**
 * Busy times for the user and anyone whose calendar Google lets us see
 * (people in the same Google Workspace usually; others return nothing).
 */
export async function busyTimes(userId: string, emails: string[], range: Interval): Promise<{ busy: Interval[]; unknown: string[] }> {
  const items = [{ id: "primary" }, ...emails.map((id) => ({ id }))];
  const body = await google<{ calendars?: Record<string, { busy?: { start: string; end: string }[]; errors?: unknown[] }> }>(
    userId,
    "/freeBusy",
    { method: "POST", body: JSON.stringify({ timeMin: range.start.toISOString(), timeMax: range.end.toISOString(), items }) },
  );
  const busy: Interval[] = [];
  const unknown: string[] = [];
  for (const [id, cal] of Object.entries(body.calendars ?? {})) {
    if (cal.errors?.length) {
      if (id !== "primary") unknown.push(id);
      continue;
    }
    for (const b of cal.busy ?? []) busy.push({ start: new Date(b.start), end: new Date(b.end) });
  }
  return { busy, unknown };
}
