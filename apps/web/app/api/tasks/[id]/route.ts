import { requireSession } from "@/lib/session";
import { finishTask, TaskNotFound } from "@/lib/tasks-server";

export const dynamic = "force-dynamic";

/** POST /api/tasks/:id { action: "done" | "cancel" }. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { session, response } = await requireSession();
  if (response) return response;
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return Response.json({ error: "No such task." }, { status: 404 });
  const body = (await request.json().catch(() => null)) as { action?: unknown } | null;
  if (body?.action !== "done" && body?.action !== "cancel") return Response.json({ error: 'action must be "done" or "cancel".' }, { status: 400 });
  try {
    await finishTask(session.user.id, id, body.action === "done" ? "done" : "cancelled");
    return Response.json({ ok: true });
  } catch (error) {
    if (error instanceof TaskNotFound) return Response.json({ error: "No such open task." }, { status: 404 });
    throw error;
  }
}
