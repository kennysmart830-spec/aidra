import { and, eq, ne } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { requireSession } from "@/lib/session";

const { devices, sessions } = schema;

type Params = { params: Promise<{ id: string }> };

/**
 * PATCH /api/devices/:id — rename a device, make it quiet, or make it the
 * main device ({ "primary": true }). Only one device can be the main one.
 */
export async function PATCH(request: Request, { params }: Params) {
  const { session, response } = await requireSession();
  if (response) return response;
  const { id } = await params;
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const changes: { quiet?: boolean; name?: string; isPrimary?: boolean } = {};
  if (typeof body?.quiet === "boolean") changes.quiet = body.quiet;
  if (typeof body?.name === "string" && body.name.trim().length > 0 && body.name.length <= 80)
    changes.name = body.name.trim();
  if (body?.primary === true) changes.isPrimary = true;
  if (Object.keys(changes).length === 0) return Response.json({ error: "Nothing to change." }, { status: 400 });

  if (changes.isPrimary) {
    const [owned] = await db
      .select({ id: devices.id })
      .from(devices)
      .where(and(eq(devices.id, id), eq(devices.userId, session.user.id)))
      .limit(1);
    if (!owned) return Response.json({ error: "Device not found." }, { status: 404 });
    // Clear the old main device first; the database allows only one per user.
    await db
      .update(devices)
      .set({ isPrimary: false })
      .where(and(eq(devices.userId, session.user.id), ne(devices.id, id)));
  }

  const [updated] = await db
    .update(devices)
    .set(changes)
    .where(and(eq(devices.id, id), eq(devices.userId, session.user.id)))
    .returning({ id: devices.id, name: devices.name, quiet: devices.quiet, isPrimary: devices.isPrimary });
  if (!updated) return Response.json({ error: "Device not found." }, { status: 404 });
  return Response.json({ device: updated });
}

/**
 * DELETE /api/devices/:id — sign a device out remotely (for example a lost
 * phone). Its sign-in session is deleted, so it can no longer reach the account.
 */
export async function DELETE(_request: Request, { params }: Params) {
  const { session, response } = await requireSession();
  if (response) return response;
  const { id } = await params;
  const [device] = await db
    .select({ id: devices.id, sessionId: devices.sessionId })
    .from(devices)
    .where(and(eq(devices.id, id), eq(devices.userId, session.user.id)))
    .limit(1);
  if (!device) return Response.json({ error: "Device not found." }, { status: 404 });

  // A signed-out device stops being the main one; another is then picked automatically.
  await db
    .update(devices)
    .set({ signedOutAt: new Date(), pushToken: null, isPrimary: false })
    .where(eq(devices.id, device.id));
  if (device.sessionId) {
    await db.delete(sessions).where(and(eq(sessions.id, device.sessionId), eq(sessions.userId, session.user.id)));
  }
  return Response.json({ signedOut: true });
}
