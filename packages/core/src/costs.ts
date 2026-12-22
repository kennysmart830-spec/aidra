/**
 * AI cost per user (part 1.7, groundwork): cost per day and per job in the
 * user's time zone, and whether the last 30 days passed the Personal plan's
 * target (about $8 a month, so the $24.99 plan makes a profit). For the owner's
 * monitoring only; users see no limits.
 */
import { localDate } from "./calendar";

/** AI cost per user per 30 days that the Personal plan is priced for, in US dollars. */
export const PLAN_COST_TARGET_USD = 8;

export interface UsageRow {
  at: Date;
  job: string;
  costUsd: number;
}

export interface DayCost {
  /** "YYYY-MM-DD" in the user's time zone. */
  day: string;
  totalUsd: number;
  byJob: Record<string, number>;
}

const round = (n: number) => Math.round(n * 1e6) / 1e6;

/** Cost per day (in the user's time zone) and per job, oldest day first. */
export function dailyCosts(rows: readonly UsageRow[], timeZone: string): DayCost[] {
  const days = new Map<string, DayCost>();
  for (const r of rows) {
    if (!Number.isFinite(r.costUsd)) continue;
    const day = localDate(r.at, timeZone);
    const d = days.get(day) ?? { day, totalUsd: 0, byJob: {} };
    d.totalUsd += r.costUsd;
    d.byJob[r.job] = (d.byJob[r.job] ?? 0) + r.costUsd;
    days.set(day, d);
  }
  return [...days.values()]
    .map((d) => ({ day: d.day, totalUsd: round(d.totalUsd), byJob: Object.fromEntries(Object.entries(d.byJob).map(([k, v]) => [k, round(v)])) }))
    .sort((a, b) => a.day.localeCompare(b.day));
}

export interface CostCheck {
  /** Cost of the last 30 days, today included (days in the user's time zone). */
  last30DaysUsd: number;
  targetUsd: number;
  /** True when the last 30 days cost more than the target. */
  overTarget: boolean;
  /** The last 30 days as a share of the target (1 = exactly the target). */
  shareOfTarget: number;
}

/** Whether a user's last 30 days of AI cost passed the plan target. */
export function costCheck(rows: readonly UsageRow[], now: Date, timeZone: string, targetUsd = PLAN_COST_TARGET_USD): CostCheck {
  const today = localDate(now, timeZone);
  const first = new Date(`${today}T12:00:00Z`);
  first.setUTCDate(first.getUTCDate() - 29);
  const from = first.toISOString().slice(0, 10);
  const total = round(dailyCosts(rows, timeZone).filter((d) => d.day >= from && d.day <= today).reduce((n, d) => n + d.totalUsd, 0));
  return { last30DaysUsd: total, targetUsd, overTarget: total > targetUsd, shareOfTarget: round(total / targetUsd) };
}
