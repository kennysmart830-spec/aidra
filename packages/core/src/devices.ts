/**
 * Helpers for devices and sync requests, shared by the server and the apps.
 */
import type { EntityKind, Platform } from "./sync";

/** A readable device name from a browser user agent, e.g. "Chrome on Mac". */
export function deviceNameFromUserAgent(userAgent: string | null | undefined): string {
  const ua = userAgent ?? "";
  const browser = /Edg\//.test(ua)
    ? "Edge"
    : /OPR\/|Opera/.test(ua)
      ? "Opera"
      : /Firefox\//.test(ua)
        ? "Firefox"
        : /Chrome\//.test(ua)
          ? "Chrome"
          : /Safari\//.test(ua)
            ? "Safari"
            : "Browser";
  const os = /iPhone/.test(ua)
    ? "iPhone"
    : /iPad/.test(ua)
      ? "iPad"
      : /Android/.test(ua)
        ? "Android"
        : /Mac OS X|Macintosh/.test(ua)
          ? "Mac"
          : /Windows/.test(ua)
            ? "Windows"
            : /Linux/.test(ua)
              ? "Linux"
              : "computer";
  return `${browser} on ${os}`;
}

export const PLATFORMS: readonly Platform[] = ["ios", "android", "web"];
/** Kinds a device may write through /api/sync. Reminders change only through /api/reminders. */
export const ENTITY_KINDS: readonly EntityKind[] = ["task", "needs_you", "event", "message", "conversation"];

export interface DeviceRegistration {
  name: string;
  platform: Platform;
  pushToken?: string | null;
}

export interface SyncInput {
  entity: EntityKind;
  entityId: string;
  op: "upsert" | "delete";
  data?: Record<string, unknown>;
}

type Result<T> = { ok: true; value: T } | { ok: false; error: string };

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

/** Checks a device registration sent by an app. */
export function parseDeviceRegistration(body: unknown): Result<DeviceRegistration> {
  if (!isRecord(body)) return { ok: false, error: "Body must be an object." };
  const { name, platform, pushToken } = body;
  if (typeof name !== "string" || name.trim().length === 0 || name.length > 80)
    return { ok: false, error: "name must be 1 to 80 characters." };
  if (typeof platform !== "string" || !PLATFORMS.includes(platform as Platform))
    return { ok: false, error: "platform must be ios, android or web." };
  if (pushToken !== undefined && pushToken !== null && (typeof pushToken !== "string" || pushToken.length > 4096))
    return { ok: false, error: "pushToken must be a string." };
  return { ok: true, value: { name: name.trim(), platform: platform as Platform, pushToken: pushToken ?? null } };
}

/** Checks a sync change sent by an app. */
export function parseSyncInput(body: unknown): Result<SyncInput> {
  if (!isRecord(body)) return { ok: false, error: "Body must be an object." };
  const { entity, entityId, op, data } = body;
  if (typeof entity !== "string" || !ENTITY_KINDS.includes(entity as EntityKind))
    return { ok: false, error: "Unknown entity." };
  if (typeof entityId !== "string" || entityId.length === 0 || entityId.length > 200)
    return { ok: false, error: "entityId must be 1 to 200 characters." };
  if (op !== "upsert" && op !== "delete") return { ok: false, error: "op must be upsert or delete." };
  if (data !== undefined && !isRecord(data)) return { ok: false, error: "data must be an object." };
  if (data !== undefined && JSON.stringify(data).length > 64_000) return { ok: false, error: "data is too large." };
  return { ok: true, value: { entity: entity as EntityKind, entityId, op, data } };
}
