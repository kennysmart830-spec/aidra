"use client";

import { useState, type FormEvent } from "react";
import styles from "./QuickAdd.module.css";

/** Adds an event to Google Calendar. With guests, it waits in Needs you first. */
export function QuickAdd({ today }: { today: string }) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [date, setDate] = useState(today);
  const [time, setTime] = useState("10:00");
  const [minutes, setMinutes] = useState(30);
  const [guests, setGuests] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage(null);
    const start = new Date(`${date}T${time}`); // the browser's local time
    if (!title.trim() || Number.isNaN(start.getTime())) return setMessage({ kind: "error", text: "Add a title, date and time." });
    const attendees = guests
      .split(/[\s,;]+/)
      .map((g) => g.trim())
      .filter(Boolean);
    setBusy(true);
    const res = await fetch("/api/calendar/events", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        title: title.trim(),
        start: start.toISOString(),
        end: new Date(start.getTime() + minutes * 60_000).toISOString(),
        attendees,
      }),
    });
    setBusy(false);
    const body = (await res.json().catch(() => ({}))) as { done?: boolean; summary?: string; error?: string };
    if (!res.ok) return setMessage({ kind: "error", text: body.error ?? "That didn’t work. Please try again." });
    setMessage({
      kind: "ok",
      text: body.done ? `${body.summary}.` : "Ready to send the invitations. Approve it in Needs you.",
    });
    setTitle("");
    setGuests("");
  }

  if (!open) {
    return (
      <button type="button" className={styles.open} onClick={() => setOpen(true)}>
        + Add to calendar
      </button>
    );
  }

  return (
    <form className={styles.form} onSubmit={submit}>
      <div className={styles.field}>
        <label htmlFor="qa-title">What</label>
        <input id="qa-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Call with Sarah" />
      </div>
      <div className={styles.row}>
        <div className={styles.field}>
          <label htmlFor="qa-date">Date</label>
          <input id="qa-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
        <div className={styles.field}>
          <label htmlFor="qa-time">Time</label>
          <input id="qa-time" type="time" value={time} onChange={(e) => setTime(e.target.value)} />
        </div>
        <div className={styles.field}>
          <label htmlFor="qa-length">Length</label>
          <select id="qa-length" value={minutes} onChange={(e) => setMinutes(Number(e.target.value))}>
            {[15, 30, 45, 60, 90, 120].map((m) => (
              <option key={m} value={m}>
                {m < 60 ? `${m} min` : `${m / 60} h`}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className={styles.field}>
        <label htmlFor="qa-guests">
          Guests <span className={styles.optional}>(optional, email addresses)</span>
        </label>
        <input id="qa-guests" value={guests} onChange={(e) => setGuests(e.target.value)} placeholder="ada@example.com, femi@example.com" />
      </div>
      {message ? (
        <p role={message.kind === "error" ? "alert" : "status"} className={message.kind === "error" ? styles.error : styles.ok}>
          {message.text}
        </p>
      ) : null}
      <div className={styles.row}>
        <button type="submit" className={styles.submit} disabled={busy}>
          {busy ? "Adding…" : "Add"}
        </button>
        <button type="button" className={styles.cancel} onClick={() => setOpen(false)}>
          Close
        </button>
      </div>
    </form>
  );
}
