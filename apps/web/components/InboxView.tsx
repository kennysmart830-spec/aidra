"use client";

import { MAIL_BUCKET_LABELS, MAIL_BUCKETS, type MailBucket } from "@aidra/core";
import { useCallback, useEffect, useState } from "react";
import styles from "./Screens.module.css";

interface Thread {
  id: string;
  subject: string;
  from: string;
  lastAt: string;
  preview: string;
  bucket: MailBucket;
  reason: string;
  chaseDue?: boolean;
}

type Summary =
  | { state: "loading" }
  | { state: "ready"; summary: string; askedOfYou: string | null }
  | { state: "short" }
  | { state: "none"; message: string };

const BUCKET_HELP: Record<MailBucket, string> = {
  act_now: "Needs you today.",
  reply: "Someone is waiting for your answer.",
  waiting_on: "You’re waiting for someone else.",
  read_later: "No action needed.",
};

const shortDate = (iso: string) =>
  new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));

/** The sorted inbox: four groups, a summary for long threads, and promises found in sent mail. */
export function InboxView() {
  const [threads, setThreads] = useState<Thread[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [summaries, setSummaries] = useState<Record<string, Summary>>({});
  const [scan, setScan] = useState<{ busy: boolean; note?: string; error?: string }>({ busy: false });

  const load = useCallback(async () => {
    setError(null);
    const res = await fetch("/api/mail/sorted").catch(() => null);
    const body = (await res?.json().catch(() => null)) as { threads?: Thread[]; error?: string } | null;
    if (!res?.ok || !body?.threads) {
      setError(body?.error ?? "Couldn’t reach your inbox. Please try again.");
      setThreads((t) => t ?? []);
      return;
    }
    setThreads(body.threads);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function summarise(id: string) {
    setSummaries((s) => ({ ...s, [id]: { state: "loading" } }));
    const res = await fetch(`/api/mail/threads/${id}/summary`).catch(() => null);
    const body = (await res?.json().catch(() => null)) as
      | { status?: string; summary?: string; askedOfYou?: string | null; error?: string }
      | null;
    let next: Summary;
    if (res?.ok && body?.status === "ready") next = { state: "ready", summary: body.summary ?? "", askedOfYou: body.askedOfYou ?? null };
    else if (res?.ok && body?.status === "short") next = { state: "short" };
    else if (res?.ok) next = { state: "none", message: "No summary I can trust just now. Please try again later." };
    else next = { state: "none", message: body?.error ?? "Something went wrong. Please try again." };
    setSummaries((s) => ({ ...s, [id]: next }));
  }

  async function findPromises() {
    setScan({ busy: true });
    const res = await fetch("/api/mail/promises", { method: "POST" }).catch(() => null);
    const body = (await res?.json().catch(() => null)) as
      | { read?: number; suggested?: { title: string }[]; leftForLater?: number; error?: string }
      | null;
    if (!res?.ok || !body) return setScan({ busy: false, error: body?.error ?? "Something went wrong. Please try again." });
    const n = body.suggested?.length ?? 0;
    const later = body.leftForLater ? ` ${body.leftForLater} message${body.leftForLater === 1 ? "" : "s"} will be read next time.` : "";
    setScan({
      busy: false,
      note:
        n > 0
          ? `Found ${n} promise${n === 1 ? "" : "s"}. They’re waiting in Needs you on Today, so you can add each as a task.${later}`
          : `No new promises in your sent mail from the last 7 days.${later}`,
    });
  }

  return (
    <>
      <section className={styles.section} aria-labelledby="promises-heading">
        <div className={styles.sectionHead}>
          <h2 id="promises-heading" className={styles.heading}>
            Promises you made
          </h2>
          <button type="button" className={styles.secondary} onClick={findPromises} disabled={scan.busy}>
            {scan.busy ? "Reading your sent mail…" : "Find promises in sent mail"}
          </button>
        </div>
        <p className={styles.lead}>“I’ll send it Friday” becomes a task, so nothing you promised slips.</p>
        {scan.note ? (
          <p className={styles.note} role="status">
            {scan.note}
          </p>
        ) : null}
        {scan.error ? (
          <p className={styles.error} role="alert">
            {scan.error}
          </p>
        ) : null}
      </section>

      {error ? (
        <p className={styles.error} role="alert">
          {error}{" "}
          <button type="button" className={styles.secondary} onClick={() => void load()}>
            Try again
          </button>
        </p>
      ) : null}

      {threads === null ? (
        <p className={styles.empty} role="status">
          Sorting your inbox…
        </p>
      ) : (
        <div className={styles.grid}>
          {MAIL_BUCKETS.map((bucket) => {
            const list = threads.filter((t) => t.bucket === bucket);
            return (
              <section key={bucket} className={styles.section} aria-labelledby={`bucket-${bucket}`}>
                <div className={styles.sectionHead}>
                  <h2 id={`bucket-${bucket}`} className={styles.heading}>
                    {MAIL_BUCKET_LABELS[bucket]}
                  </h2>
                  <span className={styles.count}>{list.length}</span>
                </div>
                <p className={styles.rowMeta}>{BUCKET_HELP[bucket]}</p>
                {list.length === 0 ? (
                  <p className={styles.empty}>Nothing here.</p>
                ) : (
                  <ul className={styles.list}>
                    {list.map((t) => {
                      const s = summaries[t.id];
                      return (
                        <li key={t.id} className={styles.row}>
                          <div className={styles.rowText}>
                            <span className={styles.rowTitle}>{t.subject || "(no subject)"}</span>
                            <span className={styles.rowMeta}>
                              {t.from} · {shortDate(t.lastAt)}
                            </span>
                            <span className={styles.rowBody}>{t.reason}</span>
                            {t.chaseDue ? <span className={`${styles.badge} ${styles.badgeWarn}`}>Time to follow up</span> : null}
                          </div>
                          <div className={styles.actions}>
                            <button
                              type="button"
                              className={styles.secondary}
                              onClick={() => void summarise(t.id)}
                              disabled={s?.state === "loading"}
                            >
                              {s?.state === "loading" ? "Reading…" : "Sum up"}
                            </button>
                          </div>
                          {s && s.state !== "loading" ? (
                            <div className={styles.summary} role="status">
                              {s.state === "ready" ? (
                                <>
                                  {s.summary}
                                  {s.askedOfYou ? (
                                    <>
                                      <br />
                                      <strong>Asked of you:</strong> {s.askedOfYou}
                                    </>
                                  ) : null}
                                </>
                              ) : s.state === "short" ? (
                                "This thread is short, so there’s nothing to sum up."
                              ) : (
                                s.message
                              )}
                            </div>
                          ) : null}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            );
          })}
        </div>
      )}
    </>
  );
}
