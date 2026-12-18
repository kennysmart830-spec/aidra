import { eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { getProfile, isValidTimeZone } from "@/lib/profile";
import { requireSession } from "@/lib/session";

/** GET /api/me — your profile and settings. */
export async function GET() {
  const { session, response } = await requireSession();
  if (response) return response;
  return Response.json({ profile: await getProfile(session.user.id) });
}

/** PATCH /api/me — change time zone, sleep hours or the assistant's name. */
export async function PATCH(request: Request) {
  const { session, response } = await requireSession();
  if (response) return response;
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return Response.json({ error: "Body must be an object." }, { status: 400 });

  const changes: Partial<{ timeZone: string; sleepHour: number; wakeHour: number; assistantName: string }> = {};
  if (body.timeZone !== undefined) {
    if (typeof body.timeZone !== "string" || !isValidTimeZone(body.timeZone))
      return Response.json({ error: "Unknown time zone." }, { status: 400 });
    changes.timeZone = body.timeZone;
  }
  for (const key of ["sleepHour", "wakeHour"] as const) {
    if (body[key] !== undefined) {
      const v = body[key];
      if (typeof v !== "number" || !Number.isInteger(v) || v < 0 || v > 23)
        return Response.json({ error: `${key} must be an hour from 0 to 23.` }, { status: 400 });
      changes[key] = v;
    }
  }
  if (body.assistantName !== undefined) {
    if (typeof body.assistantName !== "string" || body.assistantName.trim().length === 0 || body.assistantName.length > 30)
      return Response.json({ error: "The assistant's name must be 1 to 30 characters." }, { status: 400 });
    changes.assistantName = body.assistantName.trim();
  }
  if (Object.keys(changes).length === 0) return Response.json({ error: "Nothing to change." }, { status: 400 });

  await db
    .update(schema.users)
    .set({ ...changes, updatedAt: new Date() })
    .where(eq(schema.users.id, session.user.id));
  return Response.json({ profile: await getProfile(session.user.id) });
}
