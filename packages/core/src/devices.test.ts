import { describe, expect, it } from "vitest";
import { deviceNameFromUserAgent, parseDeviceRegistration, parseSyncInput } from "./devices";

describe("device names", () => {
  it("names common browsers and systems", () => {
    expect(
      deviceNameFromUserAgent(
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36",
      ),
    ).toBe("Chrome on Mac");
    expect(
      deviceNameFromUserAgent(
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36 Edg/131.0",
      ),
    ).toBe("Edge on Windows");
    expect(
      deviceNameFromUserAgent(
        "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1",
      ),
    ).toBe("Safari on iPhone");
    expect(deviceNameFromUserAgent(undefined)).toBe("Browser on computer");
  });
});

describe("device registration", () => {
  it("accepts a valid device", () => {
    expect(parseDeviceRegistration({ name: " Office computer ", platform: "web" })).toEqual({
      ok: true,
      value: { name: "Office computer", platform: "web", pushToken: null },
    });
  });

  it("rejects bad input", () => {
    expect(parseDeviceRegistration(null).ok).toBe(false);
    expect(parseDeviceRegistration({ name: "", platform: "web" }).ok).toBe(false);
    expect(parseDeviceRegistration({ name: "TV", platform: "tv" }).ok).toBe(false);
    expect(parseDeviceRegistration({ name: "x".repeat(81), platform: "ios" }).ok).toBe(false);
  });
});

describe("sync input", () => {
  it("accepts a valid change", () => {
    expect(parseSyncInput({ entity: "task", entityId: "t1", op: "upsert", data: { done: true } }).ok).toBe(true);
    expect(parseSyncInput({ entity: "needs_you", entityId: "n1", op: "delete" }).ok).toBe(true);
  });

  it("rejects bad input", () => {
    expect(parseSyncInput({ entity: "secret", entityId: "t1", op: "upsert" }).ok).toBe(false);
    expect(parseSyncInput({ entity: "task", entityId: "", op: "upsert" }).ok).toBe(false);
    expect(parseSyncInput({ entity: "task", entityId: "t1", op: "drop" }).ok).toBe(false);
    expect(parseSyncInput({ entity: "task", entityId: "t1", op: "upsert", data: [1] }).ok).toBe(false);
    expect(
      parseSyncInput({ entity: "task", entityId: "t1", op: "upsert", data: { big: "x".repeat(70_000) } }).ok,
    ).toBe(false);
  });
});
