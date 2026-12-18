import { and, eq } from "drizzle-orm";
import { execute, type Proposal } from "@/lib/calendar-actions";
import { calendarError } from "@/lib/calendar-http";
import { db, schema } from "@/lib/db";
import { requireSession } from "@/lib/session";
import { appendSyncEvent } from "@/lib/sync-server";

type Params = { params: Promise<{ id: string }> };

/**
 * POST /api/needs-you/:id — approve or decline. Body: { decision: "approve" | "decline" }.
 * Approving carries the action out. Either way the card disappears on every device.
 */
export async function POST(request: Request, { params }: Params) {
  const { session, response } = await requireSession();
  if (response) return response;
  const { id } = await params;
  const body = (await request.json().catch(() => null)) as { decision?: string } | null;
  if (body?.decision !== "approve" && body?.decision !== "decline")
    return Response.json({ error: 'decision must be "approve" or "decline".' }, { status: 400 });

  const [item] = await db
    .select()
    .from(schema.needsYou)
    .where(and(eq(schema.needsYou.id, id), eq(schema.needsYou.userId, session.user.id), eq(schema.needsYou.status, "open")))
    .limit(1);
  if (!item) return Response.json({ error: "This has already been handled." }, { status: 404 });

  const deviceId = request.headers.get("x-aidra-device");
  const origin = deviceId && /^[0-9a-f-]{36}$/i.test(deviceId) ? deviceId : null;
  let summary: string | undefined;
  if (body.decision === "approve") {
    try {
      summary = (await execute(session.user.id, item.proposal as Proposal)).summary;
    } catch (error) {
      return calendarError(error);
    }
  }
  await db
    .update(schema.needsYou)
    .set({ status: body.decision === "approve" ? "approved" : "declined", resolvedAt: new Date(), resolvedOnDeviceId: origin })
    .where(eq(schema.needsYou.id, item.id));
  await appendSyncEvent(session.user.id, { entity: "needs_you", entityId: item.id, op: "delete", data: { outcome: body.decision } }, origin);
  return Response.json({ handled: true, summary });
}
