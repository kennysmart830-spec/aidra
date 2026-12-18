"use client";

import { deviceNameFromUserAgent, type SyncInput } from "@aidra/core";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";

export interface SyncedEvent {
  seq: number;
  entity: string;
  entityId: string;
  op: string;
  data: unknown;
  originDeviceId: string | null;
  at: string;
}

type Status = "off" | "connecting" | "live" | "offline";

interface SyncContextValue {
  status: Status;
  deviceId: string | null;
  events: SyncedEvent[];
  send: (input: SyncInput) => Promise<void>;
}

const SyncContext = createContext<SyncContextValue>({
  status: "off",
  deviceId: null,
  events: [],
  send: async () => {},
});

export const useSync = () => useContext(SyncContext);

const DEVICE_KEY = "aidra.deviceId";

/**
 * Registers this browser as one of the user's devices and keeps it in sync:
 * it loads every change it has not seen, then listens on a live stream, so a
 * change made on any other device shows here within about 2 seconds.
 */
export function SyncProvider({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<Status>("connecting");
  const [deviceId, setDeviceId] = useState<string | null>(null);
  const [events, setEvents] = useState<SyncedEvent[]>([]);
  const lastSeq = useRef(0);

  const apply = useCallback((incoming: SyncedEvent[]) => {
    const fresh = incoming.filter((e) => e.seq > lastSeq.current).sort((a, b) => a.seq - b.seq);
    if (fresh.length === 0) return;
    lastSeq.current = fresh[fresh.length - 1]!.seq;
    setEvents((current) => [...current, ...fresh]);
  }, []);

  useEffect(() => {
    let source: EventSource | null = null;
    let cancelled = false;

    async function start() {
      // 1. Register (or refresh) this device.
      const stored = window.localStorage.getItem(DEVICE_KEY);
      const res = await fetch("/api/devices", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          id: stored,
          name: deviceNameFromUserAgent(navigator.userAgent),
          platform: "web",
          timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        }),
      });
      if (!res.ok) {
        setStatus("offline");
        return;
      }
      const { id } = (await res.json()) as { id: string };
      window.localStorage.setItem(DEVICE_KEY, id);
      if (cancelled) return;
      setDeviceId(id);

      // 2. Catch up on everything this device has not seen.
      const backlog = await fetch(`/api/sync?after=${lastSeq.current}`);
      if (backlog.ok) apply(((await backlog.json()) as { events: SyncedEvent[] }).events);
      if (cancelled) return;

      // 3. Listen live. EventSource reconnects by itself and resumes from the last id.
      source = new EventSource(`/api/sync/stream?after=${lastSeq.current}`);
      source.addEventListener("open", () => setStatus("live"));
      source.addEventListener("sync", (message) => {
        apply(JSON.parse((message as MessageEvent<string>).data) as SyncedEvent[]);
      });
      source.addEventListener("error", () => setStatus("connecting"));
    }

    start().catch(() => setStatus("offline"));
    return () => {
      cancelled = true;
      source?.close();
    };
  }, [apply]);

  const send = useCallback(
    async (input: SyncInput) => {
      const res = await fetch("/api/sync", {
        method: "POST",
        headers: { "content-type": "application/json", ...(deviceId ? { "x-aidra-device": deviceId } : {}) },
        body: JSON.stringify(input),
      });
      if (res.ok) apply([((await res.json()) as { event: SyncedEvent }).event]);
    },
    [apply, deviceId],
  );

  return <SyncContext.Provider value={{ status, deviceId, events, send }}>{children}</SyncContext.Provider>;
}

/** A small "In sync" label for the header. */
export function SyncStatus() {
  const { status } = useSync();
  if (status === "off") return null;
  const label = status === "live" ? "In sync across your devices" : status === "connecting" ? "Connecting\u2026" : "Offline";
  return (
    <span role="status" style={{ fontSize: 13, color: status === "live" ? "var(--evergreen)" : "var(--ink-muted)" }}>
      {label}
    </span>
  );
}
