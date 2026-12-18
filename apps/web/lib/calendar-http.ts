import "server-only";
import { CalendarNotConnected, GoogleApiError } from "./google-calendar";

/** Turns calendar errors into clear responses. */
export function calendarError(error: unknown): Response {
  if (error instanceof CalendarNotConnected)
    return Response.json({ error: "Google Calendar isn’t connected.", code: "calendar_not_connected" }, { status: 409 });
  if (error instanceof GoogleApiError)
    return Response.json({ error: `Google Calendar said: ${error.message}` }, { status: error.status === 404 ? 404 : 502 });
  console.error(error);
  return Response.json({ error: "Something went wrong with your calendar. Please try again." }, { status: 500 });
}

export function parseTime(value: unknown): Date | null {
  if (typeof value !== "string") return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export function parseEmails(value: unknown): string[] | null {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > 50) return null;
  const list = value.map((v) => (typeof v === "string" ? v.trim().toLowerCase() : ""));
  return list.every((e) => EMAIL.test(e)) ? [...new Set(list)] : null;
}
