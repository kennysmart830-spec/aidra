"use client";

import { WEEKDAYS, type Repeat } from "@aidra/core";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useSync } from "./SyncProvider";
import styles from "./Screens.module.css";

interface Reminder {
  id: string;
  title: string;
  remindAt: string;
  deliverAt: string;
  heldForQuietHours: boolean;
  urgent: boolean;
  repeatText: string | null;
}

interface Task {
  id: string;
  title: string;
  notes: string | null;
  dueText: string | null;
  overdue: boolean;
  source: string;
}

type RepeatChoice = "once" | "daily" | "weekdays" | "weekly" | "monthly";

const when = (iso: string, timeZone: string) =>
  new Intl.DateTimeFormat(undefined, { timeZone, weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));

/**
 * The form's starting values, in the user's time zone: the next whole hour,
 * or 9:00 tomorrow when that would be late at night or early morning.
 */
function startValues(timeZone: string) {
  let next = new Date(Math.ceil(Date.now() / 3_600_000) * 3_600_000);
  const hour = Number(new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", hourCycle: "h23" }).format(next));
  if (hour >= 21 || hour < 7) next = new Date(next.getTime() + (((9 - hour + 24) % 24) || 24) * 3_600_000);
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(next)
      .map((p) => [p.type, p.value]),
  );
  return { date: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour}:${parts.minute}` };
}

function repeatRule(choice: RepeatChoice, date: string, time: string): Repeat | null {
  if (choice === "once") return null;
  if (choice === "daily") return { freq: "daily", time, start: date };
  if (choice === "weekdays") return { freq: "weekdays", time, start: date };
  const day = new Date(`${date}T12:00:00Z`);
  if (choice === "weekly") return { freq: "weekly", days: [WEEKDAYS[(day.getUTCDay() + 6) % 7]!], time, start: date };
  return { freq: "monthly", day: day.getUTCDate(), time, start: date };
}

async function post(url: string, body: unknown): Promise<string | null> {
  const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
  if (res?.ok) return null;
  const data = (await res?.json().catch(() => null)) as { error?: string } | null;
  return data?.error ?? "Something went wrong. Please try again.";
}

/** Reminders (one-off or repeating, snooze and done) and the task list. */
export function TasksView({ timeZone }: { timeZone: string }) {
  const { events } = useSync();
  const [reminders, setReminders] = useState<Reminder[] | null>(null);
  const [tasks, setTasks] = useState<Task[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const start = startValues(timeZone);
  const [rTitle, setRTitle] = useState("");
  const [rDate, setRDate] = useState(start.date);
  const [rTime, setRTime] = useState(start.time);
  const [rRepeat, setRRepeat] = useState<RepeatChoice>("once");
  const [rUrgent, setRUrgent] = useState(false);
  const [tTitle, setTTitle] = useState("");
  const [tDue, setTDue] = useState("");

  const load = useCallback(async () => {
    const [r, t] = await Promise.all([
      fetch("/api/reminders").then((x) => (x.ok ? x.json() : null)).catch(() => null),
      fetch("/api/tasks").then((x) => (x.ok ? x.json() : null)).catch(() => null),
    ]);
    if (!r || !t) setError("Couldn’t load your list. Please try again.");
    setReminders((r as { reminders?: Reminder[] } | null)?.reminders ?? []);
    setTasks((t as { tasks?: Task[] } | null)?.tasks ?? []);
  }, []);

  // Load now, and again when something changes on another device (or the assistant adds something).
  const changeCount = events.filter((e) => e.entity === "task" || e.entity === "reminder").length;
  useEffect(() => {
    void load();
  }, [load, changeCount]);

  async function act(run: () => Promise<string | null>) {
    setBusy(true);
    setError(null);
    const problem = await run();
    if (problem) setError(problem);
    await load();
    setBusy(false);
    return !problem;
  }

  async function addReminder(e: FormEvent) {
    e.preventDefault();
    const rule = repeatRule(rRepeat, rDate, rTime);
    const ok = await act(() =>
      post("/api/reminders", rule ? { title: rTitle, repeat: rule, urgent: rUrgent } : { title: rTitle, at: `${rDate}T${rTime}`, urgent: rUrgent }),
    );
    if (ok) {
      setRTitle("");
      setRUrgent(false);
    }
  }

  async function addTask(e: FormEvent) {
    e.preventDefault();
    const ok = await act(() => post("/api/tasks", { title: tTitle, ...(tDue ? { due: tDue } : {}) }));
    if (ok) {
      setTTitle("");
      setTDue("");
    }
  }

  return (
    <>
      {error ? (
        <p className={styles.error} role="alert">
          {error}
        </p>
      ) : null}
      <div className={styles.grid}>
        <section className={styles.section} aria-labelledby="reminders-heading">
          <div className={styles.sectionHead}>
            <h2 id="reminders-heading" className={styles.heading}>
              Reminders
            </h2>
            <span className={styles.count}>{reminders?.length ?? ""}</span>
          </div>
          <form className={styles.form} onSubmit={addReminder}>
            <label className={`${styles.field} ${styles.grow}`}>
              Remind me to
              <input className={styles.input} value={rTitle} onChange={(e) => setRTitle(e.target.value)} placeholder="Call the bank" maxLength={200} required />
            </label>
            <label className={styles.field}>
              Day
              <input className={styles.input} type="date" value={rDate} onChange={(e) => setRDate(e.target.value)} required />
            </label>
            <label className={styles.field}>
              Time
              <input className={styles.input} type="time" value={rTime} onChange={(e) => setRTime(e.target.value)} required />
            </label>
            <label className={styles.field}>
              Repeat
              <select className={styles.select} value={rRepeat} onChange={(e) => setRRepeat(e.target.value as RepeatChoice)}>
                <option value="once">Just once</option>
                <option value="daily">Every day</option>
                <option value="weekdays">Every weekday</option>
                <option value="weekly">Every week, same day</option>
                <option value="monthly">Every month, same date</option>
              </select>
            </label>
            <label className={styles.check}>
              <input type="checkbox" checked={rUrgent} onChange={(e) => setRUrgent(e.target.checked)} />
              Urgent (even while I sleep)
            </label>
            <button type="submit" className={styles.primary} disabled={busy || !rTitle.trim()}>
              Add reminder
            </button>
          </form>
          {reminders === null ? (
            <p className={styles.empty}>Loading…</p>
          ) : reminders.length === 0 ? (
            <p className={styles.empty}>No reminders. Add one here, or ask Aidra: “Remind me every Monday at 9 to review the week.”</p>
          ) : (
            <ul className={styles.list}>
              {reminders.map((r) => (
                <li key={r.id} className={styles.row}>
                  <div className={styles.rowText}>
                    <span className={styles.rowTitle}>{r.title}</span>
                    <span className={styles.rowMeta}>
                      {r.repeatText ?? when(r.remindAt, timeZone)}
                      {r.urgent ? " · Urgent" : ""}
                    </span>
                    {r.heldForQuietHours ? (
                      <span className={styles.rowMeta}>Held for your sleeping hours: it will come at {when(r.deliverAt, timeZone)}.</span>
                    ) : null}
                  </div>
                  <div className={styles.actions}>
                    <select
                      className={styles.select}
                      aria-label={`Snooze ${r.title}`}
                      value=""
                      disabled={busy}
                      onChange={(e) => {
                        const option = e.target.value;
                        if (option) void act(() => post(`/api/reminders/${r.id}`, { action: "snooze", option }));
                      }}
                    >
                      <option value="">Snooze…</option>
                      <option value="10m">10 minutes</option>
                      <option value="1h">1 hour</option>
                      <option value="morning">Tomorrow morning</option>
                    </select>
                    <button type="button" className={styles.secondary} disabled={busy} onClick={() => void act(() => post(`/api/reminders/${r.id}`, { action: "done" }))}>
                      Done
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className={styles.section} aria-labelledby="tasks-heading">
          <div className={styles.sectionHead}>
            <h2 id="tasks-heading" className={styles.heading}>
              Tasks
            </h2>
            <span className={styles.count}>{tasks?.length ?? ""}</span>
          </div>
          <form className={styles.form} onSubmit={addTask}>
            <label className={`${styles.field} ${styles.grow}`}>
              New task
              <input className={styles.input} value={tTitle} onChange={(e) => setTTitle(e.target.value)} placeholder="Send the Q1 deck" maxLength={200} required />
            </label>
            <label className={styles.field}>
              Due (optional)
              <input className={styles.input} type="date" value={tDue} onChange={(e) => setTDue(e.target.value)} />
            </label>
            <button type="submit" className={styles.primary} disabled={busy || !tTitle.trim()}>
              Add task
            </button>
          </form>
          {tasks === null ? (
            <p className={styles.empty}>Loading…</p>
          ) : tasks.length === 0 ? (
            <p className={styles.empty}>No open tasks. Promises Aidra finds in your sent mail show up in Needs you first.</p>
          ) : (
            <ul className={styles.list}>
              {tasks.map((t) => (
                <li key={t.id} className={styles.row}>
                  <div className={styles.rowText}>
                    <span className={styles.rowTitle}>{t.title}</span>
                    {t.dueText ? <span className={t.overdue ? `${styles.rowMeta} ${styles.overdue}` : styles.rowMeta}>{t.overdue ? `Overdue, was due ${t.dueText}` : `Due ${t.dueText}`}</span> : null}
                    {t.source.startsWith("email:") ? <span className={styles.badge}>From your email</span> : t.source === "assistant" ? <span className={styles.badge}>Added by Aidra</span> : null}
                    {t.notes ? <span className={styles.rowBody}>{t.notes}</span> : null}
                  </div>
                  <div className={styles.actions}>
                    <button type="button" className={styles.secondary} disabled={busy} onClick={() => void act(() => post(`/api/tasks/${t.id}`, { action: "done" }))}>
                      Done
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}
