import { GoogleApiError } from "@/lib/google-calendar";
import { requireSession } from "@/lib/session";
import { NotUndoable, UndoFailed, undoAction } from "@/lib/undo-server";

export const dynamic = "force-dynamic";

/** POST /api/activity/:id/undo: reverses one of Aidra's actions, within 24 hours, once. */
export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { session, response } = await requireSession();
  if (response) return response;
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return Response.json({ error: "No such action." }, { status: 404 });
  try {
    return Response.json(await undoAction(session.user.id, id));
  } catch (error) {
    if (error instanceof NotUndoable)
      return Response.json({ error: error.message }, { status: error.why === "not_found" ? 404 : 409 });
    if (error instanceof UndoFailed) return Response.json({ error: error.message }, { status: 409 });
    if (error instanceof GoogleApiError) return Response.json({ error: `Google Calendar said: ${error.message}` }, { status: 502 });
    console.error("Undo failed:", error);
    return Response.json({ error: "Couldn't undo that. Please try again." }, { status: 500 });
  }
}
