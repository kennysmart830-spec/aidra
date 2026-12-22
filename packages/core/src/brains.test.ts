import { describe, expect, it } from "vitest";
import {
  LONG_REST_MS,
  MISSING_MODEL_REST_MS,
  REST_MS,
  restUntil,
  rotatesModels,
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
    const ids = brainShifts({ ANTHROPIC_API_KEY: "x", AI_GATEWAY_API_KEY: "y", OPENROUTER_API_KEY: "z" }, main).map(
      (b) => b.id,
    );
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
    const health = { anthropic: now - 1000 + REST_MS }; // failed a second ago: rests until then
    expect(shiftOrder(shifts, health, now).map((b) => b.id)).toEqual([
      "gateway-claude",
      "gateway-backup",
      "anthropic", // still tried last, never dropped
    ]);
    expect(shiftOrder(shifts, health, now + REST_MS)[0]!.id).toBe("anthropic");
  });

  it("puts Gemini and OpenRouter's free models after Claude, and marks the ones that may train on data", () => {
    const shifts = brainShifts({ ANTHROPIC_API_KEY: "x", GEMINI_API_KEY: "g", OPENROUTER_API_KEY: "o" }, main);
    expect(shifts.map((b) => b.id)).toEqual(["anthropic", "gemini", "openrouter"]);
    expect(shifts.map((b) => b.trainsOnData)).toEqual([false, true, true]);
    expect(shifts[1]!.model).toBe("gemini-3.5-flash");
    expect(shifts[2]!.model.endsWith(":free") && shifts[2]!.backups.every((m) => m.endsWith(":free"))).toBe(true);
    expect(
      [shifts[1]!.model, ...shifts[1]!.backups].length + [shifts[2]!.model, ...shifts[2]!.backups].length,
    ).toBeGreaterThanOrEqual(10);
    const paid = brainShifts(
      { GEMINI_API_KEY: "g", AIDRA_GEMINI_PAID: "1", OPENROUTER_API_KEY: "o", AIDRA_OPENROUTER_PRIVATE: "1" },
      main,
    );
    expect(paid.map((b) => b.trainsOnData)).toEqual([false, false]);
    expect(rotatesModels(shifts[1]!) && rotatesModels(shifts[2]!) && !rotatesModels(shifts[0]!)).toBe(true);
  });

  it("takes the model lists from settings when given", () => {
    const shifts = brainShifts({ GEMINI_API_KEY: "g", AIDRA_GEMINI_MODELS: " a , b ,," }, main);
    expect([shifts[0]!.model, ...shifts[0]!.backups]).toEqual(["a", "b"]);
    expect(brainShifts({ GEMINI_API_KEY: "g", AIDRA_GEMINI_MODELS: " , " }, main)[0]!.model).toBe("gemini-3.5-flash");
  });

  it("rests a missing model for a day and OpenRouter until its daily allowance resets", () => {
    const now = Date.UTC(2027, 0, 14, 15, 0);
    expect(restUntil({ status: 404, kind: "gemini", scope: "model" }, now)).toEqual({
      until: now + MISSING_MODEL_REST_MS,
      wholeShift: false,
    });
    expect(
      restUntil(
        { status: 403, kind: "openrouter", scope: "model", detail: "This model is not available on your plan" },
        now,
      ).until,
    ).toBe(now + MISSING_MODEL_REST_MS);
    expect(
      restUntil(
        { status: 400, kind: "gemini", scope: "model", detail: "models/gemini-9 is not found for API version v1beta" },
        now,
      ).until,
    ).toBe(now + MISSING_MODEL_REST_MS);
    expect(restUntil({ status: 400, kind: "gemini", scope: "model", detail: "Invalid model name" }, now).until).toBe(
      now + MISSING_MODEL_REST_MS,
    );
    // A 400 about the request itself (a missing signature, a long chat) is not a missing model: a minute.
    expect(
      restUntil(
        { status: 400, kind: "gemini", scope: "model", detail: "Function call is missing a thought_signature" },
        now,
      ).until,
    ).toBe(now + REST_MS);
    expect(
      restUntil(
        { status: 400, kind: "gemini", scope: "model", detail: "The input token count exceeds the maximum" },
        now,
      ).until,
    ).toBe(now + REST_MS);
    expect(restUntil({ status: 403, kind: "gemini", scope: "model", detail: "API key not valid" }, now).until).toBe(
      now + REST_MS,
    );
    expect(restUntil({ status: 400, kind: "gemini", scope: "model" }, now).until).toBe(now + REST_MS);
    expect(restUntil({ status: 503, kind: "gemini", scope: "model" }, now).until).toBe(now + REST_MS);
    expect(restUntil({ status: 429, kind: "gemini", scope: "model" }, now).until).toBe(now + REST_MS);
    expect(restUntil({ status: 429, kind: "openrouter", scope: "model" }, now)).toEqual({
      until: Date.UTC(2027, 0, 15),
      wholeShift: true,
    });
    const reset = now + 3 * 60 * 60_000;
    expect(restUntil({ status: 429, kind: "openrouter", scope: "model", resetAt: reset }, now).until).toBe(reset);
    expect(restUntil({ status: 429, kind: "openrouter", scope: "model", resetAt: now - 5 }, now).until).toBe(
      Date.UTC(2027, 0, 15),
    );
    expect(restUntil({ status: 404, kind: "anthropic", scope: "shift" }, now).until).toBe(now + REST_MS);
  });

  it("leaves out a brain on a long rest, instead of trying it last", () => {
    const shifts = brainShifts({ GEMINI_API_KEY: "g", OPENROUTER_API_KEY: "o" }, main);
    const now = 5_000_000;
    expect(shiftOrder(shifts, { openrouter: now + LONG_REST_MS + 1 }, now).map((b) => b.id)).toEqual(["gemini"]);
    expect(shiftOrder(shifts, { gemini: now + REST_MS }, now).map((b) => b.id)).toEqual(["openrouter", "gemini"]);
    expect(shiftOrder(shifts, { openrouter: now - 1 }, now).map((b) => b.id)).toEqual(["gemini", "openrouter"]);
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
