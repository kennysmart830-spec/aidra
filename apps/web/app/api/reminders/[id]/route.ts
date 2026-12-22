import { SNOOZE_LABELS, type SnoozeOption } from "@aidra/core";
import { completeReminder, ReminderNotFound, snoozeReminder } from "@/lib/reminders-server";
import { requireSession } from "@/lib/session";

export const dynamic = "force-dynamic";

const ID = /^[0-9a-f-]{36}$/i;

/**
 * POST /api/reminders/:id
 * { action: "snooze", option: "10m" | "1h" | "morning" } or { action: "done" }.
 * Done on a repeating reminder moves it to its next time.
 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { session, response } = await requireSession();
  if (response) return response;
  const { id } = await params;
  if (!ID.test(id)) return Response.json({ error: "Not found." }, { status: 404 });
  const body = (await request.json().catch(() => null)) as { action?: string; option?: string } | null;
  try {
    if (body?.action === "snooze") {
      if (!body.option || !(body.option in SNOOZE_LABELS)) return Response.json({ error: 'option must be "10m", "1h" or "morning".' }, { status: 400 });
      return Response.json({ reminder: await snoozeReminder(session.user.id, id, body.option as SnoozeOption) });
    }
    if (body?.action === "done") return Response.json(await completeReminder(session.user.id, id));
    return Response.json({ error: 'action must be "snooze" or "done".' }, { status: 400 });
  } catch (error) {
    if (error instanceof ReminderNotFound) return Response.json({ error: "Not found, or already done." }, { status: 404 });
    throw error;
  }
}
