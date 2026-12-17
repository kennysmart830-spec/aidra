import { parseSyncInput } from "@aidra/core";
import { and, eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { requireSession } from "@/lib/session";
import { appendSyncEvent, eventsAfter, parseAfter } from "@/lib/sync-server";

/** GET /api/sync?after=N — changes this device has not seen yet. */
export async function GET(request: Request) {
  const { session, response } = await requireSession();
  if (response) return response;
  const after = parseAfter(new URL(request.url).searchParams.get("after"));
  const events = await eventsAfter(session.user.id, after);
  return Response.json({ events });
}

/** POST /api/sync — record a change made on this device; every other device receives it. */
export async function POST(request: Request) {
  const { session, response } = await requireSession();
  if (response) return response;
  const body = await request.json().catch(() => null);
  const parsed = parseSyncInput(body);
  if (!parsed.ok) return Response.json({ error: parsed.error }, { status: 400 });

  const deviceId = request.headers.get("x-aidra-device");
  let originDeviceId: string | null = null;
  if (deviceId && /^[0-9a-f-]{36}$/i.test(deviceId)) {
    const [device] = await db
      .select({ id: schema.devices.id })
      .from(schema.devices)
      .where(and(eq(schema.devices.id, deviceId), eq(schema.devices.userId, session.user.id)))
      .limit(1);
    originDeviceId = device?.id ?? null;
  }

  const event = await appendSyncEvent(session.user.id, parsed.value, originDeviceId);
  await db.update(schema.users).set({ lastActiveAt: new Date() }).where(eq(schema.users.id, session.user.id));
  return Response.json({ event }, { status: 201 });
}
