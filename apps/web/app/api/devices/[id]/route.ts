import { and, eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { requireSession } from "@/lib/session";

const { devices, sessions } = schema;

type Params = { params: Promise<{ id: string }> };

/** PATCH /api/devices/:id — rename a device or make it quiet. */
export async function PATCH(request: Request, { params }: Params) {
  const { session, response } = await requireSession();
  if (response) return response;
  const { id } = await params;
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const changes: { quiet?: boolean; name?: string } = {};
  if (typeof body?.quiet === "boolean") changes.quiet = body.quiet;
  if (typeof body?.name === "string" && body.name.trim().length > 0 && body.name.length <= 80)
    changes.name = body.name.trim();
  if (Object.keys(changes).length === 0) return Response.json({ error: "Nothing to change." }, { status: 400 });

  const [updated] = await db
    .update(devices)
    .set(changes)
    .where(and(eq(devices.id, id), eq(devices.userId, session.user.id)))
    .returning({ id: devices.id, name: devices.name, quiet: devices.quiet });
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

  await db.update(devices).set({ signedOutAt: new Date(), pushToken: null }).where(eq(devices.id, device.id));
  if (device.sessionId) {
    await db.delete(sessions).where(and(eq(sessions.id, device.sessionId), eq(sessions.userId, session.user.id)));
  }
  return Response.json({ signedOut: true });
}
