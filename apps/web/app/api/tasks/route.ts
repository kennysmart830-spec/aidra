import { parseTaskInput } from "@aidra/core";
import { requireSession } from "@/lib/session";
import { addTask, listTasks } from "@/lib/tasks-server";

export const dynamic = "force-dynamic";

/** GET /api/tasks: open tasks, those with a due day first. */
export async function GET() {
  const { session, response } = await requireSession();
  if (response) return response;
  return Response.json({ tasks: await listTasks(session.user.id) });
}

/** POST /api/tasks: { title, due?: "YYYY-MM-DD", notes? }. */
export async function POST(request: Request) {
  const { session, response } = await requireSession();
  if (response) return response;
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const req = parseTaskInput(body ?? {});
  if (!req.ok) return Response.json({ error: req.error }, { status: 400 });
  const task = await addTask(session.user.id, { title: req.title, ...(req.due ? { due: req.due } : {}), ...(req.notes ? { notes: req.notes } : {}) });
  return Response.json({ task }, { status: 201 });
}
