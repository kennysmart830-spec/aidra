import { listActivity } from "@/lib/activity-server";
import { requireSession } from "@/lib/session";

export const dynamic = "force-dynamic";

/** GET /api/activity: what Aidra did and what the user decided, newest first. */
export async function GET() {
  const { session, response } = await requireSession();
  if (response) return response;
  return Response.json({ activity: await listActivity(session.user.id) });
}
