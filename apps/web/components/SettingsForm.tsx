"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import styles from "./SettingsForm.module.css";

export interface SettingsValues {
  timeZone: string;
  sleepHour: number;
  wakeHour: number;
  assistantName: string;
}

const HOURS = Array.from({ length: 24 }, (_, h) => h);
const hourLabel = (h: number) => `${String(h).padStart(2, "0")}:00`;

function allTimeZones(current: string): string[] {
  const zones =
    typeof Intl.supportedValuesOf === "function" ? Intl.supportedValuesOf("timeZone") : ["UTC", "Europe/London", "America/New_York"];
  return zones.includes(current) ? zones : [current, ...zones];
}

/** Time zone, sleep hours and the assistant's name. */
export function SettingsForm({ initial }: { initial: SettingsValues }) {
  const [values, setValues] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const zones = useMemo(() => allTimeZones(values.timeZone), [values.timeZone]);
  const [deviceZone, setDeviceZone] = useState<string | null>(null);
  useEffect(() => setDeviceZone(Intl.DateTimeFormat().resolvedOptions().timeZone), []);

  const set = <K extends keyof SettingsValues>(key: K, value: SettingsValues[K]) =>
    setValues((v) => ({ ...v, [key]: value }));

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setMessage(null);
    const res = await fetch("/api/me", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(values),
    });
    setSaving(false);
    if (!res.ok) {
      const { error } = (await res.json().catch(() => ({ error: null }))) as { error: string | null };
      setMessage({ kind: "error", text: error ?? "Couldn’t save. Please try again." });
      return;
    }
    setMessage({ kind: "ok", text: "Saved." });
  }

  return (
    <form className={styles.form} onSubmit={save}>
      <div className={styles.field}>
        <label htmlFor="assistant-name">Your assistant’s name</label>
        <input
          id="assistant-name"
          type="text"
          maxLength={30}
          value={values.assistantName}
          onChange={(e) => set("assistantName", e.target.value)}
        />
      </div>

      <div className={styles.field}>
        <label htmlFor="time-zone">Time zone</label>
        <div className={styles.row}>
          <select id="time-zone" value={values.timeZone} onChange={(e) => set("timeZone", e.target.value)}>
            {zones.map((z) => (
              <option key={z} value={z}>
                {z.replaceAll("_", " ")}
              </option>
            ))}
          </select>
          {deviceZone && deviceZone !== values.timeZone ? (
            <button type="button" className={styles.link} onClick={() => set("timeZone", deviceZone)}>
              Use {deviceZone.replaceAll("_", " ")}
            </button>
          ) : null}
        </div>
      </div>

      <fieldset className={styles.fieldset}>
        <legend>Usual sleep hours</legend>
        <p className={styles.hint}>Aidra uses these for your morning brief and to tell you what arrived while you slept.</p>
        <div className={styles.row}>
          <div className={styles.field}>
            <label htmlFor="sleep-hour">Asleep from</label>
            <select id="sleep-hour" value={values.sleepHour} onChange={(e) => set("sleepHour", Number(e.target.value))}>
              {HOURS.map((h) => (
                <option key={h} value={h}>
                  {hourLabel(h)}
                </option>
              ))}
            </select>
          </div>
          <div className={styles.field}>
            <label htmlFor="wake-hour">Awake at</label>
            <select id="wake-hour" value={values.wakeHour} onChange={(e) => set("wakeHour", Number(e.target.value))}>
              {HOURS.map((h) => (
                <option key={h} value={h}>
                  {hourLabel(h)}
                </option>
              ))}
            </select>
          </div>
        </div>
      </fieldset>

      <div className={styles.row}>
        <button type="submit" className={styles.save} disabled={saving}>
          {saving ? "Saving…" : "Save settings"}
        </button>
        {message ? (
          <span role={message.kind === "error" ? "alert" : "status"} className={message.kind === "error" ? styles.error : styles.ok}>
            {message.text}
          </span>
        ) : null}
      </div>
    </form>
  );
}
