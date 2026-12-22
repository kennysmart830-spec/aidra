import { GmailApiError, GmailNotConnected } from "@/lib/gmail";
import { sortedInbox } from "@/lib/mail-triage-server";
import { requireSession } from "@/lib/session";

export const dynamic = "force-dynamic";

/**
 * GET /api/mail/sorted: recent inbox threads in the four buckets (Act now,
 * Reply, Waiting on, Read later). Groundwork for the Inbox (part 1.2): no
 * screen uses it yet, and it answers "not connected" until Gmail access is
 * granted. Read-only; nothing in the mailbox changes.
 */
export async function GET() {
  const { session, response } = await requireSession();
  if (response) return response;
  try {
    return Response.json({ threads: await sortedInbox(session.user.id) });
  } catch (error) {
    if (error instanceof GmailNotConnected)
      return Response.json({ error: "Gmail isn’t connected.", code: "gmail_not_connected" }, { status: 409 });
    if (error instanceof GmailApiError)
      return error.rateLimited
        ? Response.json({ error: error.message, code: "gmail_busy" }, { status: 503, headers: { "retry-after": "60" } })
        : Response.json({ error: `Gmail said: ${error.message}` }, { status: 502 });
    console.error(error);
    return Response.json({ error: "Something went wrong reading your mail. Please try again." }, { status: 500 });
  }
}
