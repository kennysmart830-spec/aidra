import { describe, expect, it } from "vitest";
import { costCheck, dailyCosts, PLAN_COST_TARGET_USD } from "./costs";

const row = (at: string, job: string, costUsd: number) => ({ at: new Date(at), job, costUsd });

describe("AI cost per day", () => {
  it("adds up each day and each job in the user's time zone", () => {
    const rows = [
      row("2026-12-22T09:00:00Z", "conversation", 0.01),
      row("2026-12-22T18:00:00Z", "triage", 0.0002),
      row("2026-12-22T18:30:00Z", "conversation", 0.02),
      row("2026-12-23T03:00:00Z", "summary", 0.001), // 22 December in New York
    ];
    expect(dailyCosts(rows, "Europe/London")).toEqual([
      { day: "2026-12-22", totalUsd: 0.0302, byJob: { conversation: 0.03, triage: 0.0002 } },
      { day: "2026-12-23", totalUsd: 0.001, byJob: { summary: 0.001 } },
    ]);
    expect(dailyCosts(rows, "America/New_York")).toEqual([{ day: "2026-12-22", totalUsd: 0.0312, byJob: { conversation: 0.03, triage: 0.0002, summary: 0.001 } }]);
  });

  it("skips rows with no cost value", () => {
    expect(dailyCosts([row("2026-12-22T09:00:00Z", "x", Number.NaN)], "UTC")).toEqual([]);
  });
});

describe("the 30-day check against the plan target", () => {
  const now = new Date("2026-12-31T12:00:00Z");
  it("counts the last 30 days, today included", () => {
    const rows = [
      row("2026-12-02T10:00:00Z", "conversation", 1), // day 1 of the 30
      row("2026-12-01T10:00:00Z", "conversation", 100), // 31 days ago: left out
      row("2026-12-31T10:00:00Z", "draft", 2),
    ];
    expect(costCheck(rows, now, "Europe/London")).toEqual({ last30DaysUsd: 3, targetUsd: 8, overTarget: false, shareOfTarget: 0.375 });
  });

  it("says when the target is passed", () => {
    const rows = Array.from({ length: 30 }, (_, i) => row(`2026-12-${String(i + 2).padStart(2, "0")}T10:00:00Z`, "conversation", 0.27));
    const check = costCheck(rows, now, "Europe/London");
    expect(check.last30DaysUsd).toBeCloseTo(8.1, 6);
    expect(check.overTarget).toBe(true);
    expect(costCheck(rows, now, "Europe/London", 10).overTarget).toBe(false);
    expect(PLAN_COST_TARGET_USD).toBe(8);
  });

  it("uses the user's day for the window's edges", () => {
    // 04:00 UTC on 2 December is still 1 December (23:00) in New York: outside the window there.
    const rows = [row("2026-12-02T04:00:00Z", "conversation", 1)];
    expect(costCheck(rows, now, "Europe/London").last30DaysUsd).toBe(1);
    expect(costCheck(rows, now, "America/New_York").last30DaysUsd).toBe(0);
  });
});
