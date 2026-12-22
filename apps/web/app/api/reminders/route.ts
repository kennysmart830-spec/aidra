import { parseReminderInput, parseRepeat } from "@aidra/core";
import { eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { createReminder, listReminders } from "@/lib/reminders-server";
import { requireSession } from "@/lib/session";

export const dynamic = "force-dynamic";

/** GET /api/reminders: open reminders, soonest first, with when each will reach the user (the Tasks screen and the assistant). */
export async function GET() {
  const { session, response } = await requireSession();
  if (response) return response;
  return Response.json({ reminders: await listReminders(session.user.id) });
}

/**
 * POST /api/reminders: { title, remindAt?: ISO time, at?: local "YYYY-MM-DDTHH:mm", repeat?: rule, urgent?: boolean }.
 * Give remindAt or repeat. The repeat rule is the `Repeat` type in packages/core/src/tasks.ts.
 */
export async function POST(request: Request) {
  const { session, response } = await requireSession();
  if (response) return response;
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  // { title, at: "YYYY-MM-DDTHH:mm" in the user's own time zone } (or with repeat), as the Tasks screen and the assistant send it.
  if (body && typeof body.at === "string") {
    const [me] = await db.select({ timeZone: schema.users.timeZone }).from(schema.users).where(eq(schema.users.id, session.user.id));
    const req = parseReminderInput(body, me?.timeZone ?? "UTC", new Date());
    if (!req.ok) return Response.json({ error: req.error }, { status: 400 });
    return Response.json({ reminder: await createReminder(session.user.id, { title: req.title, remindAt: req.at!, urgent: req.urgent }) }, { status: 201 });
  }
  const title = typeof body?.title === "string" ? body.title.trim().replace(/\s+/g, " ") : "";
  if (!title || title.length > 200) return Response.json({ error: "A title of up to 200 characters is needed." }, { status: 400 });
  if (body?.urgent !== undefined && typeof body.urgent !== "boolean") return Response.json({ error: "urgent must be true or false." }, { status: 400 });
  const urgent = body?.urgent === true;
  if (body?.repeat !== undefined) {
    if (body.remindAt !== undefined) return Response.json({ error: "Give remindAt or repeat, not both." }, { status: 400 });
    const rule = parseRepeat(body.repeat);
    if (!rule.ok) return Response.json({ error: rule.error }, { status: 400 });
    const created = await createReminder(session.user.id, { title, repeat: rule.repeat, urgent });
    if (!created) return Response.json({ error: "That repeat rule has no times left." }, { status: 400 });
    return Response.json({ reminder: created }, { status: 201 });
  }
  const remindAt = typeof body?.remindAt === "string" ? new Date(body.remindAt) : null;
  if (!remindAt || Number.isNaN(remindAt.getTime())) return Response.json({ error: "remindAt must be a date and time." }, { status: 400 });
  if (remindAt.getTime() < Date.now() - 5 * 60_000) return Response.json({ error: "That time has already passed." }, { status: 400 });
  return Response.json({ reminder: await createReminder(session.user.id, { title, remindAt, urgent }) }, { status: 201 });
}
