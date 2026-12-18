import { describe, expect, it } from "vitest";
import { assistantSystemPrompt, contextLine, demoReply, extractPlan, visibleWhileStreaming } from "./assistant";

describe("assistant instructions", () => {
  it("uses the chosen name and states the approval rules", () => {
    const prompt = assistantSystemPrompt({ assistantName: "Dela", userName: "Ada", timeZone: "Europe/London" });
    expect(prompt).toContain("You are Dela");
    expect(prompt).toContain("working for Ada");
    expect(prompt).toContain("Payments and bookings always need approval");
  });

  it("stays the same across calls so it can be cached", () => {
    const p = { assistantName: "Aidra", userName: "Ada", timeZone: "UTC" };
    expect(assistantSystemPrompt(p)).toBe(assistantSystemPrompt(p));
  });

  it("describes the time in the user's time zone", () => {
    const line = contextLine(new Date("2026-12-18T09:14:00Z"), "Europe/London");
    expect(line).toContain("18 December 2026");
    expect(line).toContain("09:14");
  });
});

describe("plan cards", () => {
  it("splits the reply text from its plan", () => {
    const reply =
      'I\u2019ll move it and draft the note.\n\n```plan\n[{"title":"Move dentist to Thu 10:00","status":"needs_you"},{"title":"Email the clinic","status":"waiting","detail":"Needs Gmail"}]\n```';
    const { text, plan } = extractPlan(reply);
    expect(text).toBe("I\u2019ll move it and draft the note.");
    expect(plan).toEqual([
      { title: "Move dentist to Thu 10:00", status: "needs_you" },
      { title: "Email the clinic", status: "waiting", detail: "Needs Gmail" },
    ]);
  });

  it("ignores a broken plan but keeps the text", () => {
    expect(extractPlan("Sure.\n```plan\nnot json\n```")).toEqual({ text: "Sure." });
    expect(extractPlan("Just chatting.")).toEqual({ text: "Just chatting." });
  });

  it("cleans unknown statuses and caps the number of steps", () => {
    const steps = Array.from({ length: 9 }, (_, i) => ({ title: `Step ${i}`, status: "maybe" }));
    const { plan } = extractPlan("Ok\n```plan\n" + JSON.stringify(steps) + "\n```");
    expect(plan).toHaveLength(6);
    expect(plan?.[0]?.status).toBe("waiting");
  });

  it("hides a half-written plan while streaming", () => {
    expect(visibleWhileStreaming('Here you go.\n```plan\n[{"ti')).toBe("Here you go.");
  });
});

describe("demo replies", () => {
  it("adds a plan card for action requests only", () => {
    expect(extractPlan(demoReply("Remind Ada about the launch")).plan).toHaveLength(1);
    expect(extractPlan(demoReply("How are you?")).plan).toBeUndefined();
    expect(demoReply("hi", "Dela")).toContain("Dela");
  });
});
