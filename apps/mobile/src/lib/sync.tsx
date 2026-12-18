import type { SyncInput } from "@aidra/core";
import * as SecureStore from "expo-secure-store";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { AppState, Platform } from "react-native";
import { api, authClient } from "./auth";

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

interface SyncValue {
  status: Status;
  deviceId: string | null;
  events: SyncedEvent[];
  send: (input: SyncInput) => Promise<void>;
}

const SyncContext = createContext<SyncValue>({ status: "off", deviceId: null, events: [], send: async () => {} });
export const useSync = () => useContext(SyncContext);

const DEVICE_KEY = "aidra.deviceId";
const POLL_MS = 2000; // while the app is open, changes arrive within about 2 seconds

/**
 * Keeps the phone in step with the user's other devices: registers this
 * phone, catches up on missed changes, then checks for new ones every
 * 2 seconds while the app is open. Push notifications will wake it when
 * it is closed (next step).
 */
export function SyncProvider({ children }: { children: React.ReactNode }) {
  const { data: session } = authClient.useSession();
  const [status, setStatus] = useState<Status>("off");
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
    if (!session) {
      setStatus("off");
      return;
    }
    let timer: ReturnType<typeof setInterval> | null = null;
    let cancelled = false;

    const poll = async () => {
      try {
        const res = await api(`/api/sync?after=${lastSeq.current}`);
        if (!res.ok) throw new Error(String(res.status));
        apply(((await res.json()) as { events: SyncedEvent[] }).events);
        if (!cancelled) setStatus("live");
      } catch {
        if (!cancelled) setStatus("offline");
      }
    };

    const start = async () => {
      setStatus("connecting");
      const stored = await SecureStore.getItemAsync(DEVICE_KEY);
      const res = await api("/api/devices", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          id: stored,
          name: Platform.OS === "ios" ? "Aidra on iPhone" : "Aidra on Android",
          platform: Platform.OS === "ios" ? "ios" : "android",
          timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        }),
      });
      if (res.ok) {
        const { id } = (await res.json()) as { id: string };
        await SecureStore.setItemAsync(DEVICE_KEY, id);
        if (!cancelled) setDeviceId(id);
      }
      await poll();
      timer = setInterval(poll, POLL_MS);
    };

    void start();
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active" && !timer) {
        void poll();
        timer = setInterval(poll, POLL_MS);
      } else if (state !== "active" && timer) {
        clearInterval(timer);
        timer = null;
      }
    });
    return () => {
      cancelled = true;
      if (timer) clearInterval(timer);
      sub.remove();
    };
  }, [session, apply]);

  const send = useCallback(
    async (input: SyncInput) => {
      const res = await api("/api/sync", {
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
