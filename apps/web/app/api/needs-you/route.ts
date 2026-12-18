import { and, desc, eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { requireSession } from "@/lib/session";

/** GET /api/needs-you — everything waiting for your approval, newest first. */
export async function GET() {
  const { session, response } = await requireSession();
  if (response) return response;
  const rows = await db
    .select({
      id: schema.needsYou.id,
      actionKind: schema.needsYou.actionKind,
      title: schema.needsYou.title,
      detail: schema.needsYou.detail,
      createdAt: schema.needsYou.createdAt,
    })
    .from(schema.needsYou)
    .where(and(eq(schema.needsYou.userId, session.user.id), eq(schema.needsYou.status, "open")))
    .orderBy(desc(schema.needsYou.createdAt))
    .limit(50);
  return Response.json({ items: rows });
}
