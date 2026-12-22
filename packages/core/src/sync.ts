/**
 * Every device, in sync.
 *
 * The server is the single source of truth. Every change is stored as a
 * numbered event (seq increases by one per user). Each signed-in device keeps
 * the last seq it has applied and asks for, or is pushed, everything after it.
 * Applying the same events in the same order gives every device the same state.
 */
export type Platform = "ios" | "android" | "web";

export interface Device {
  id: string;
  userId: string;
  name: string; // "Alex's iPhone", "Office computer"
  platform: Platform;
  /** A quiet device shows updates but makes no sound. */
  quiet: boolean;
  /** The user's main device ("headquarters"). */
  isPrimary?: boolean;
  lastSeenAt: Date;
  signedOutAt?: Date | null;
}

export type EntityKind = "task" | "needs_you" | "event" | "message" | "conversation" | "reminder";

export interface SyncEvent {
  seq: number;
  entity: EntityKind;
  entityId: string;
  op: "upsert" | "delete";
  data?: Record<string, unknown>;
  originDeviceId: string | null; // null when Aidra itself made the change
  at: Date;
}

export interface SyncState {
  lastSeq: number;
  records: Map<string, Record<string, unknown>>; // key: `${entity}:${entityId}`
}

export function emptyState(): SyncState {
  return { lastSeq: 0, records: new Map() };
}

export const recordKey = (entity: EntityKind, entityId: string) => `${entity}:${entityId}`;

/**
 * Applies events in seq order. Events at or below lastSeq were applied already
 * and are skipped, so delivering an event twice is harmless. A gap in seq means
 * an event is missing: apply stops there, and the caller fetches from lastSeq.
 */
export function applyEvents(
  state: SyncState,
  events: readonly SyncEvent[],
): { state: SyncState; gap: boolean } {
  const records = new Map(state.records);
  let lastSeq = state.lastSeq;
  const ordered = [...events].sort((a, b) => a.seq - b.seq);
  for (const event of ordered) {
    if (event.seq <= lastSeq) continue;
    if (event.seq !== lastSeq + 1) return { state: { lastSeq, records }, gap: true };
    const key = recordKey(event.entity, event.entityId);
    if (event.op === "delete") records.delete(key);
    else records.set(key, { ...(records.get(key) ?? {}), ...(event.data ?? {}) });
    lastSeq = event.seq;
  }
  return { state: { lastSeq, records }, gap: false };
}

/** A device counts as signed in until it signs out or is unseen for 30 days. */
export const DEVICE_STALE_AFTER_MS = 30 * 24 * 60 * 60 * 1000;

export function activeDevices(devices: readonly Device[], now: Date): Device[] {
  return devices.filter(
    (d) => !d.signedOutAt && now.getTime() - d.lastSeenAt.getTime() < DEVICE_STALE_AFTER_MS,
  );
}

export interface NotificationTarget {
  deviceId: string;
  sound: boolean;
}

/** Every active device gets the notification; quiet devices get it silently. */
export function notificationTargets(
  devices: readonly Device[],
  now: Date,
): NotificationTarget[] {
  return activeDevices(devices, now).map((d) => ({ deviceId: d.id, sound: !d.quiet }));
}

/**
 * Handling a "Needs you" item on one device removes it everywhere:
 * the server records this event and every other device applies it.
 */
export function resolveNeedsYou(
  entityId: string,
  originDeviceId: string,
  nextSeq: number,
  at: Date,
): SyncEvent {
  return { seq: nextSeq, entity: "needs_you", entityId, op: "delete", originDeviceId, at };
}

/** True for a phone: the phone app, or a browser on a phone. */
export function isPhone(device: Pick<Device, "platform" | "name">): boolean {
  return device.platform !== "web" || /\b(iPhone|Android)\b/.test(device.name);
}

/**
 * The main device ("headquarters"): where phone-only actions run, such as
 * placing a call, setting an alarm or texting from the user's own number.
 * Every other device stays in sync and still gets notified.
 *
 * Order: the device the user chose, if still signed in; else the phone app;
 * else a phone browser; else the most recently used device.
 */
export function mainDevice(devices: readonly Device[], now: Date): Device | null {
  const active = activeDevices(devices, now);
  if (active.length === 0) return null;
  const chosen = active.find((d) => d.isPrimary);
  if (chosen) return chosen;
  const recentFirst = [...active].sort((a, b) => b.lastSeenAt.getTime() - a.lastSeenAt.getTime());
  return (
    recentFirst.find((d) => d.platform !== "web") ??
    recentFirst.find((d) => isPhone(d)) ??
    recentFirst[0] ??
    null
  );
}
