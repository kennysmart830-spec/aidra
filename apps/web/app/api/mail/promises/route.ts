import { GmailApiError, GmailNotConnected } from "@/lib/gmail";
import { suggestTasksFromPromises } from "@/lib/promises-server";
import { requireSession } from "@/lib/session";

export const dynamic = "force-dynamic";

/**
 * POST /api/mail/promises: reads the user's sent mail from the last 7 days and
 * suggests a task for each promise they made, as "Needs you" cards. Groundwork
 * for part 1.3: no screen calls it yet; answers 409 until Gmail access exists.
 * Read-only for the mailbox; each message is read by the AI once.
 */
export async function POST() {
  const { session, response } = await requireSession();
  if (response) return response;
  try {
    return Response.json(await suggestTasksFromPromises(session.user.id));
  } catch (error) {
    if (error instanceof GmailNotConnected)
      return Response.json({ error: "Gmail isn’t connected.", code: "gmail_not_connected" }, { status: 409 });
    if (error instanceof GmailApiError)
      return error.rateLimited
        ? Response.json({ error: error.message, code: "gmail_busy" }, { status: 503, headers: { "retry-after": "60" } })
        : Response.json({ error: `Gmail said: ${error.message}` }, { status: 502 });
    console.error(error);
    return Response.json({ error: "Something went wrong reading your sent mail. Please try again." }, { status: 500 });
  }
}
