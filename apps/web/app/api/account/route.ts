import { eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { requireSession } from "@/lib/session";

/**
 * DELETE /api/account — delete the account and everything stored for it.
 * Every table references users with ON DELETE CASCADE, so one delete removes
 * devices, sessions, linked accounts, tasks, memory and the rest.
 */
export async function DELETE(request: Request) {
  const { session, response } = await requireSession();
  if (response) return response;
  const body = (await request.json().catch(() => null)) as { confirm?: string } | null;
  if (body?.confirm !== "DELETE") {
    return Response.json({ error: 'Send {"confirm":"DELETE"} to delete the account.' }, { status: 400 });
  }
  await db.delete(schema.users).where(eq(schema.users.id, session.user.id));
  return Response.json({ deleted: true });
}
