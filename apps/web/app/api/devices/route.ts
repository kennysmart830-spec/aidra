import { mainDevice, parseDeviceRegistration } from "@aidra/core";
import { and, desc, eq, isNull } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { isValidTimeZone } from "@/lib/profile";
import { requireSession } from "@/lib/session";

const { devices } = schema;

const publicFields = {
  id: devices.id,
  name: devices.name,
  platform: devices.platform,
  quiet: devices.quiet,
  isPrimary: devices.isPrimary,
  lastSeenAt: devices.lastSeenAt,
  createdAt: devices.createdAt,
  sessionId: devices.sessionId,
};

/** GET /api/devices — every device signed in to this account. */
export async function GET() {
  const { session, response } = await requireSession();
  if (response) return response;
  const rows = await db
    .select(publicFields)
    .from(devices)
    .where(and(eq(devices.userId, session.user.id), isNull(devices.signedOutAt)))
    .orderBy(desc(devices.lastSeenAt));
  const main = mainDevice(
    rows.map((r) => ({ ...r, userId: session.user.id })),
    new Date(),
  );
  return Response.json({
    devices: rows.map(({ sessionId, ...d }) => ({
      ...d,
      current: sessionId === session.session.id,
      // The main device ("headquarters"): chosen by the user, or picked automatically.
      main: d.id === main?.id,
      mainChosen: d.isPrimary,
    })),
  });
}

/**
 * POST /api/devices — register this device, or refresh it when the body
 * carries an id this account already owns. Returns the device id to keep.
 */
export async function POST(request: Request) {
  const { session, response } = await requireSession();
  if (response) return response;
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const parsed = parseDeviceRegistration(body);
  if (!parsed.ok) return Response.json({ error: parsed.error }, { status: 400 });
  const { name, platform, pushToken } = parsed.value;
  const now = new Date();

  // New accounts start on UTC; the first device that reports a time zone sets it.
  const timeZone = typeof body?.timeZone === "string" ? body.timeZone : null;
  if (timeZone && timeZone !== "UTC" && isValidTimeZone(timeZone)) {
    await db
      .update(schema.users)
      .set({ timeZone })
      .where(and(eq(schema.users.id, session.user.id), eq(schema.users.timeZone, "UTC")));
  }

  const existingId = typeof body?.id === "string" && /^[0-9a-f-]{36}$/i.test(body.id) ? body.id : null;
  if (existingId) {
    const [updated] = await db
      .update(devices)
      .set({ pushToken, sessionId: session.session.id, lastSeenAt: now, signedOutAt: null })
      .where(and(eq(devices.id, existingId), eq(devices.userId, session.user.id)))
      .returning({ id: devices.id });
    if (updated) return Response.json({ id: updated.id });
  }

  const [created] = await db
    .insert(devices)
    .values({ userId: session.user.id, name, platform, pushToken, sessionId: session.session.id, lastSeenAt: now })
    .returning({ id: devices.id });
  return Response.json({ id: created!.id }, { status: 201 });
}
