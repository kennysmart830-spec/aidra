import { describe, expect, it } from "vitest";
import {
  activeDevices,
  applyEvents,
  arrivalLabel,
  autonomyFor,
  callBackReminderAt,
  costOf,
  emptyState,
  isPhone,
  mainDevice,
  mayActAlone,
  missedSince,
  modelForJob,
  notificationTargets,
  recordKey,
  resolveNeedsYou,
  sanitizeSettings,
  type Device,
  type SyncEvent,
} from "./index";

const at = (iso: string) => new Date(iso);

describe("autonomy", () => {
  it("uses safe defaults", () => {
    expect(autonomyFor("remind_self")).toBe("do");
    expect(autonomyFor("send_email")).toBe("ask");
    expect(autonomyFor("make_payment")).toBe("never");
  });

  it("lets the user change unlocked actions", () => {
    expect(mayActAlone("send_email", { send_email: "do" })).toBe(true);
    expect(autonomyFor("sort_email", { sort_email: "ask" })).toBe("ask");
  });

  it("never lets payments or bookings run alone, whatever the settings", () => {
    expect(autonomyFor("make_payment", { make_payment: "do" })).toBe("never");
    expect(mayActAlone("make_booking", { make_booking: "do" })).toBe(false);
    expect(sanitizeSettings({ make_payment: "do", send_email: "do" })).toEqual({
      send_email: "do",
    });
  });
});

describe("models", () => {
  it("routes jobs to the agreed models", () => {
    expect(modelForJob("conversation")).toBe("claude-sonnet-5-5");
    expect(modelForJob("draft")).toBe("claude-sonnet-5-5");
    expect(modelForJob("triage")).toBe("claude-haiku-5-5");
  });

  it("allows an override per job", () => {
    expect(modelForJob("triage", { AIDRA_MODEL_TRIAGE: "claude-sonnet-5-5" })).toBe(
      "claude-sonnet-5-5",
    );
  });

  it("prices a call", () => {
    // 1M input + 100k output on Sonnet 5.5 = $2 + $1
    expect(costOf("claude-sonnet-5-5", { inputTokens: 1_000_000, outputTokens: 100_000 })).toBe(3);
    expect(Number.isNaN(costOf("unknown-model", { inputTokens: 1, outputTokens: 1 }))).toBe(true);
  });
});

describe("sync", () => {
  const event = (seq: number, overrides: Partial<SyncEvent> = {}): SyncEvent => ({
    seq,
    entity: "task",
    entityId: "t1",
    op: "upsert",
    data: { title: `v${seq}` },
    originDeviceId: "phone",
    at: at("2026-12-17T09:00:00Z"),
    ...overrides,
  });

  it("applies events in order and merges fields", () => {
    const { state, gap } = applyEvents(emptyState(), [event(2, { data: { done: true } }), event(1)]);
    expect(gap).toBe(false);
    expect(state.lastSeq).toBe(2);
    expect(state.records.get(recordKey("task", "t1"))).toEqual({ title: "v1", done: true });
  });

  it("skips events it already has, so repeats are harmless", () => {
    const first = applyEvents(emptyState(), [event(1)]).state;
    const again = applyEvents(first, [event(1, { data: { title: "changed" } })]).state;
    expect(again.records.get(recordKey("task", "t1"))).toEqual({ title: "v1" });
  });

  it("stops at a gap so the device can fetch what it missed", () => {
    const { state, gap } = applyEvents(emptyState(), [event(1), event(3)]);
    expect(gap).toBe(true);
    expect(state.lastSeq).toBe(1);
  });

  it("removes a Needs-you item everywhere once handled on one device", () => {
    const start = applyEvents(emptyState(), [
      event(1, { entity: "needs_you", entityId: "n1", data: { title: "Reply to Sarah" } }),
    ]).state;
    const resolved = resolveNeedsYou("n1", "laptop", 2, at("2026-12-17T09:05:00Z"));
    const end = applyEvents(start, [resolved]).state;
    expect(end.records.has(recordKey("needs_you", "n1"))).toBe(false);
  });

  const now = at("2026-12-17T12:00:00Z");
  const devices: Device[] = [
    { id: "phone", userId: "u", name: "iPhone", platform: "ios", quiet: false, lastSeenAt: now },
    { id: "office", userId: "u", name: "Office", platform: "web", quiet: false, lastSeenAt: now },
    { id: "lounge", userId: "u", name: "Sitting room", platform: "web", quiet: true, lastSeenAt: now },
    { id: "old", userId: "u", name: "Old phone", platform: "android", quiet: false, lastSeenAt: at("2026-10-01T00:00:00Z") },
    { id: "gone", userId: "u", name: "Lost phone", platform: "ios", quiet: false, lastSeenAt: now, signedOutAt: now },
  ];

  it("notifies every signed-in device, quiet ones silently", () => {
    expect(activeDevices(devices, now).map((d) => d.id)).toEqual(["phone", "office", "lounge"]);
    expect(notificationTargets(devices, now)).toEqual([
      { deviceId: "phone", sound: true },
      { deviceId: "office", sound: true },
      { deviceId: "lounge", sound: false },
    ]);
  });
});

describe("catch-up", () => {
  it("labels mail by when it arrived, in the user's time zone", () => {
    // 02:00 in London: asleep. 08:30 in London: this morning. 15:00: away.
    expect(arrivalLabel(at("2026-12-17T02:00:00Z"), "Europe/London")).toBe("while you were asleep");
    expect(arrivalLabel(at("2026-12-17T08:30:00Z"), "Europe/London")).toBe("this morning");
    expect(arrivalLabel(at("2026-12-17T15:00:00Z"), "Europe/London")).toBe("while you were away");
    // 04:00 UTC is 23:00 the day before in New York: asleep.
    expect(arrivalLabel(at("2026-12-17T04:00:00Z"), "America/New_York")).toBe("while you were asleep");
  });

  it("lists what arrived since the user was last active, newest first", () => {
    const items = [
      { id: "a", receivedAt: at("2026-12-16T21:00:00Z") },
      { id: "b", receivedAt: at("2026-12-17T01:00:00Z") },
      { id: "c", receivedAt: at("2026-12-17T06:00:00Z") },
    ];
    expect(missedSince(items, at("2026-12-16T22:00:00Z")).map((i) => i.id)).toEqual(["c", "b"]);
  });

  it("reminds 5 minutes before a call-back", () => {
    expect(callBackReminderAt(at("2026-12-17T15:00:00Z")).toISOString()).toBe(
      "2026-12-17T14:55:00.000Z",
    );
  });
});

describe("main device", () => {
  const now = new Date("2026-12-18T12:00:00Z");
  const minutesAgo = (m: number) => new Date(now.getTime() - m * 60_000);
  const base = { userId: "u", quiet: false };
  const laptop: Device = { ...base, id: "laptop", name: "Chrome on Windows", platform: "web", lastSeenAt: minutesAgo(1) };
  const phoneWeb: Device = { ...base, id: "phone-web", name: "Chrome on Android", platform: "web", lastSeenAt: minutesAgo(30) };
  const phoneApp: Device = { ...base, id: "phone-app", name: "Aidra on iPhone", platform: "ios", lastSeenAt: minutesAgo(60) };

  it("recognises phones", () => {
    expect(isPhone(laptop)).toBe(false);
    expect(isPhone(phoneWeb)).toBe(true);
    expect(isPhone(phoneApp)).toBe(true);
  });

  it("uses the device the user chose", () => {
    expect(mainDevice([laptop, phoneApp, { ...phoneWeb, isPrimary: true }], now)?.id).toBe("phone-web");
  });

  it("otherwise prefers the phone app, then a phone browser, then the latest device", () => {
    expect(mainDevice([laptop, phoneWeb, phoneApp], now)?.id).toBe("phone-app");
    expect(mainDevice([laptop, phoneWeb], now)?.id).toBe("phone-web");
    expect(mainDevice([laptop], now)?.id).toBe("laptop");
    expect(mainDevice([], now)).toBeNull();
  });

  it("ignores a chosen device that has signed out", () => {
    expect(mainDevice([laptop, { ...phoneApp, isPrimary: true, signedOutAt: now }], now)?.id).toBe("laptop");
  });
});
