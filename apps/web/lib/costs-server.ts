import "server-only";
import { costCheck, dailyCosts, PLAN_COST_TARGET_USD, type CostCheck, type DayCost } from "@aidra/core";
import { and, eq, gte, sql } from "drizzle-orm";
import { db, schema } from "./db";

/**
 * AI cost per user (part 1.7, groundwork). Internal: for the owner's
 * monitoring only. No route exposes it, and nothing here limits users.
 */

export interface CostReport extends CostCheck {
  userId: string;
  timeZone: string;
  /** Cost per day and per job, oldest first, for the last 31 days (in the user's time zone). */
  days: DayCost[];
}

/** One user's AI cost per day and per job, and the 30-day check against the plan target. */
export async function userCostReport(userId: string, now = new Date(), targetUsd = PLAN_COST_TARGET_USD): Promise<CostReport> {
  const [user] = await db.select({ timeZone: schema.users.timeZone }).from(schema.users).where(eq(schema.users.id, userId));
  const timeZone = user?.timeZone ?? "UTC";
  // 32 days back covers the 30 local days in any time zone.
  const rows = await db
    .select({ at: schema.aiUsage.at, job: schema.aiUsage.job, cost: schema.aiUsage.costUsd })
    .from(schema.aiUsage)
    .where(and(eq(schema.aiUsage.userId, userId), gte(schema.aiUsage.at, new Date(now.getTime() - 32 * 86_400_000))));
  const usage = rows.map((r) => ({ at: r.at, job: r.job, costUsd: Number(r.cost) }));
  const days = dailyCosts(usage, timeZone);
  return { userId, timeZone, days: days.slice(-31), ...costCheck(usage, now, timeZone, targetUsd) };
}

/**
 * Users whose last 30 days of AI cost passed the plan target. A rough
 * database total picks who to look at; each is then checked exactly in their
 * own time zone.
 */
export async function usersOverCostTarget(now = new Date(), targetUsd = PLAN_COST_TARGET_USD): Promise<CostReport[]> {
  const candidates = await db
    .select({ userId: schema.aiUsage.userId })
    .from(schema.aiUsage)
    .where(gte(schema.aiUsage.at, new Date(now.getTime() - 31 * 86_400_000)))
    .groupBy(schema.aiUsage.userId)
    .having(sql`sum(${schema.aiUsage.costUsd}) > ${targetUsd * 0.9}`);
  const reports = await Promise.all(candidates.map((c) => userCostReport(c.userId, now, targetUsd)));
  return reports.filter((r) => r.last30DaysUsd > targetUsd);
}
