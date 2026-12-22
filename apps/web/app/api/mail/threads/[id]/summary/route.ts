import { GmailApiError, GmailNotConnected } from "@/lib/gmail";
import { requireSession } from "@/lib/session";
import { threadSummary } from "@/lib/summaries-server";

export const dynamic = "force-dynamic";

/**
 * GET /api/mail/threads/:id/summary: a short summary of a long thread, with
 * what is asked of the user (part 1.2 groundwork; no screen calls it yet).
 * {status: "short"} when the thread doesn't need one; "unavailable" when the AI
 * couldn't give a trustworthy one. Read-only for the mailbox.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { session, response } = await requireSession();
  if (response) return response;
  const { id } = await params;
  if (!/^[A-Za-z0-9_-]{1,100}$/.test(id)) return Response.json({ error: "Not found." }, { status: 404 });
  try {
    return Response.json(await threadSummary(session.user.id, id));
  } catch (error) {
    if (error instanceof GmailNotConnected)
      return Response.json({ error: "Gmail isn’t connected.", code: "gmail_not_connected" }, { status: 409 });
    if (error instanceof GmailApiError) {
      if (error.rateLimited) return Response.json({ error: error.message, code: "gmail_busy" }, { status: 503, headers: { "retry-after": "60" } });
      if (error.status === 404) return Response.json({ error: "Not found." }, { status: 404 });
      return Response.json({ error: `Gmail said: ${error.message}` }, { status: 502 });
    }
    console.error(error);
    return Response.json({ error: "Something went wrong. Please try again." }, { status: 500 });
  }
}
