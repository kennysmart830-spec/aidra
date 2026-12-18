"use client";

import { useCallback, useEffect, useState } from "react";
import styles from "./DevicesList.module.css";

interface Device {
  id: string;
  name: string;
  platform: "ios" | "android" | "web";
  quiet: boolean;
  lastSeenAt: string;
  current: boolean;
  main: boolean;
  mainChosen: boolean;
}

const PLATFORM_LABEL = { ios: "iPhone or iPad", android: "Android", web: "Web" } as const;

function lastSeen(iso: string): string {
  const minutes = Math.round((Date.now() - new Date(iso).getTime()) / 60_000);
  if (minutes < 2) return "Active now";
  if (minutes < 60) return `Active ${minutes} minutes ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `Active ${hours} hour${hours === 1 ? "" : "s"} ago`;
  const days = Math.round(hours / 24);
  return `Active ${days} day${days === 1 ? "" : "s"} ago`;
}

/** The user's signed-in devices, with quiet mode and remote sign-out. */
export function DevicesList() {
  const [devices, setDevices] = useState<Device[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState("");

  const load = useCallback(async () => {
    const res = await fetch("/api/devices");
    if (!res.ok) {
      setError("Couldn’t load your devices.");
      return;
    }
    setDevices(((await res.json()) as { devices: Device[] }).devices);
  }, []);

  useEffect(() => {
    // Give this device a moment to register itself, then load the list.
    const timer = setTimeout(load, 600);
    return () => clearTimeout(timer);
  }, [load]);

  async function setQuiet(device: Device, quiet: boolean) {
    setDevices((list) => list?.map((d) => (d.id === device.id ? { ...d, quiet } : d)) ?? null);
    const res = await fetch(`/api/devices/${device.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ quiet }),
    });
    if (!res.ok) {
      setError("Couldn’t change that setting.");
      await load();
      return;
    }
    setAnnouncement(`${device.name} is now ${quiet ? "quiet" : "allowed to make sounds"}.`);
  }

  async function makeMain(device: Device) {
    const res = await fetch(`/api/devices/${device.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ primary: true }),
    });
    if (!res.ok) {
      setError("Couldn’t change your main device.");
      return;
    }
    await load();
    setAnnouncement(`${device.name} is now your main device.`);
  }

  async function signOut(device: Device) {
    if (!window.confirm(`Sign out ${device.name}? It will need to sign in again to use Aidra.`)) return;
    const res = await fetch(`/api/devices/${device.id}`, { method: "DELETE" });
    if (!res.ok) {
      setError("Couldn’t sign that device out.");
      return;
    }
    if (device.current) {
      window.location.href = "/sign-in";
      return;
    }
    setDevices((list) => list?.filter((d) => d.id !== device.id) ?? null);
    setAnnouncement(`${device.name} is signed out.`);
  }

  if (error) return <p role="alert" className={styles.error}>{error}</p>;
  if (!devices) return <p className={styles.muted}>Loading your devices…</p>;
  if (devices.length === 0) return <p className={styles.muted}>No devices yet.</p>;

  return (
    <>
      <ul className={styles.list}>
        {devices.map((device) => (
          <li key={device.id} className={styles.row}>
            <div className={styles.text}>
              <span className={styles.name}>
                {device.name}
                {device.main ? (
                  <span className={styles.mainBadge} title={device.mainChosen ? "Chosen by you" : "Picked automatically"}>
                    Main device
                  </span>
                ) : null}
                {device.current ? <span className={styles.badge}>This device</span> : null}
              </span>
              <span className={styles.meta}>
                {PLATFORM_LABEL[device.platform]} · {lastSeen(device.lastSeenAt)}
              </span>
            </div>
            {!device.main || !device.mainChosen ? (
              <button type="button" className={styles.makeMain} onClick={() => makeMain(device)}>
                {device.main ? "Keep as main" : "Make main device"}
              </button>
            ) : null}
            <label className={styles.quiet}>
              <input type="checkbox" checked={device.quiet} onChange={(e) => setQuiet(device, e.target.checked)} />
              Quiet
            </label>
            <button type="button" className={styles.signOut} onClick={() => signOut(device)}>
              Sign out
            </button>
          </li>
        ))}
      </ul>
      <p className="visually-hidden" aria-live="polite">
        {announcement}
      </p>
    </>
  );
}
