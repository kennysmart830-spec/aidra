import { describe, expect, it } from "vitest";
import {
  REST_MS,
  brainShifts,
  continuationNote,
  gatewayModelId,
  joinContinuation,
  shiftOrder,
} from "./brains";
import { costOf } from "./models";

const main = "claude-sonnet-5-5";

describe("brain shifts", () => {
  it("has no shifts (demo) without keys", () => {
    expect(brainShifts({}, main)).toEqual([]);
  });

  it("lines up Claude first, then the backups, then OpenRouter", () => {
    const ids = brainShifts(
      { ANTHROPIC_API_KEY: "x", AI_GATEWAY_API_KEY: "y", OPENROUTER_API_KEY: "z" },
      main,
    ).map((b) => b.id);
    expect(ids).toEqual(["anthropic", "gateway-claude", "gateway-backup", "openrouter"]);
  });

  it("uses the Gateway on Vercel even without a key", () => {
    const shifts = brainShifts({ VERCEL: "1" }, main);
    expect(shifts[0]).toMatchObject({ id: "gateway-claude", model: "anthropic/claude-sonnet-5.5" });
    expect(shifts[1]!.backups.length).toBeGreaterThanOrEqual(2);
  });

  it("names models the Gateway way", () => {
    expect(gatewayModelId("claude-haiku-5-5")).toBe("anthropic/claude-haiku-5.5");
    expect(gatewayModelId("openai/gpt-5.6-terra")).toBe("openai/gpt-5.6-terra");
  });

  it("lets a failed brain rest, then gives it the next request again", () => {
    const shifts = brainShifts({ ANTHROPIC_API_KEY: "x", AI_GATEWAY_API_KEY: "y" }, main);
    const now = 1_000_000;
    const health = { anthropic: now - 1000 };
    expect(shiftOrder(shifts, health, now).map((b) => b.id)).toEqual([
      "gateway-claude",
      "gateway-backup",
      "anthropic", // still tried last, never dropped
    ]);
    expect(shiftOrder(shifts, health, now + REST_MS)[0]!.id).toBe("anthropic");
  });

  it("asks the next brain to carry on, not start again", () => {
    expect(continuationNote("Your 3pm is")).toContain("<reply_so_far>\nYour 3pm is\n</reply_so_far>");
  });

  it("joins a continuation cleanly", () => {
    expect(joinContinuation("Your 3pm is", "moved to Thursday.")).toBe(" moved to Thursday.");
    expect(joinContinuation("Your 3pm is ", "moved.")).toBe("moved.");
    expect(joinContinuation("I moved the dentist to", "I moved the dentist to Thursday.")).toBe(" Thursday.");
    expect(joinContinuation("Done", ".")).toBe(".");
  });

  it("knows what the backup models cost", () => {
    expect(costOf("openai/gpt-5.6-terra", { inputTokens: 1_000_000, outputTokens: 0 })).toBe(2);
  });
});
