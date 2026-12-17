import { eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { requireSession } from "@/lib/session";

/**
 * GET /api/account/export — download everything Aidra stores about you, as
 * JSON. Sign-in secrets (session tokens, encrypted Google tokens) are left out.
 */
export async function GET() {
  const { session, response } = await requireSession();
  if (response) return response;
  const userId = session.user.id;
  const s = schema;

  const [user] = await db.select().from(s.users).where(eq(s.users.id, userId));
  const [devices, accounts, tasks, reminders, needsYou, actions, memory, style, usage] = await Promise.all([
    db
      .select({ name: s.devices.name, platform: s.devices.platform, quiet: s.devices.quiet, lastSeenAt: s.devices.lastSeenAt, signedOutAt: s.devices.signedOutAt })
      .from(s.devices)
      .where(eq(s.devices.userId, userId)),
    db
      .select({ provider: s.accounts.providerId, scope: s.accounts.scope, createdAt: s.accounts.createdAt })
      .from(s.accounts)
      .where(eq(s.accounts.userId, userId)),
    db.select().from(s.tasks).where(eq(s.tasks.userId, userId)),
    db.select().from(s.reminders).where(eq(s.reminders.userId, userId)),
    db.select().from(s.needsYou).where(eq(s.needsYou.userId, userId)),
    db.select().from(s.actions).where(eq(s.actions.userId, userId)),
    db.select().from(s.memoryFacts).where(eq(s.memoryFacts.userId, userId)),
    db.select().from(s.styleProfiles).where(eq(s.styleProfiles.userId, userId)),
    db.select().from(s.aiUsage).where(eq(s.aiUsage.userId, userId)),
  ]);

  const data = {
    exportedAt: new Date().toISOString(),
    profile: user,
    devices,
    linkedAccounts: accounts,
    tasks,
    reminders,
    approvals: needsYou,
    activity: actions,
    memory,
    writingStyle: style[0] ?? null,
    aiUsage: usage,
  };
  return new Response(JSON.stringify(data, null, 2), {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "content-disposition": `attachment; filename="aidra-my-data-${new Date().toISOString().slice(0, 10)}.json"`,
    },
  });
}
