"use client";

import { useMemo, useState } from "react";
import { useSync } from "./SyncProvider";
import styles from "./NeedsYou.module.css";

export interface NeedsYouCard {
  id: string;
  title: string;
  detail: string;
  approveLabel?: string;
  secondaryLabel?: string;
}

/**
 * Approval cards.
 * - demo: sample cards; handling one is recorded as a sync change only.
 * - live: real proposals; Approve carries the action out on the server.
 * Either way a handled card disappears on every device, and new cards made
 * on another device appear here.
 */
export function NeedsYou({ initialItems, live = false }: { initialItems: NeedsYouCard[]; live?: boolean }) {
  const { status, events, send, deviceId } = useSync();
  const [handledHere, setHandledHere] = useState<string[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

  const { added, removed } = useMemo(() => {
    const addedMap = new Map<string, NeedsYouCard>();
    const removedSet = new Set<string>();
    for (const e of events) {
      if (e.entity !== "needs_you") continue;
      if (e.op === "delete") {
        removedSet.add(e.entityId);
        addedMap.delete(e.entityId);
      } else if (live) {
        const d = (e.data ?? {}) as { title?: string; detail?: string };
        if (d.title) addedMap.set(e.entityId, { id: e.entityId, title: d.title, detail: d.detail ?? "" });
      }
    }
    return { added: [...addedMap.values()], removed: removedSet };
  }, [events, live]);

  const items = [...initialItems, ...added.filter((a) => !initialItems.some((i) => i.id === a.id))].filter(
    (i) => !handledHere.includes(i.id) && !removed.has(i.id),
  );

  async function resolve(item: NeedsYouCard, approved: boolean) {
    setMessage(null);
    if (!live) {
      setHandledHere((h) => [...h, item.id]);
      setMessage({ kind: "ok", text: approved ? `Done: ${item.title}` : `Saved for later: ${item.title}` });
      if (status !== "off")
        void send({ entity: "needs_you", entityId: item.id, op: "delete", data: { outcome: approved ? "approved" : "later" } });
      return;
    }
    setBusyId(item.id);
    const res = await fetch(`/api/needs-you/${item.id}`, {
      method: "POST",
      headers: { "content-type": "application/json", ...(deviceId ? { "x-aidra-device": deviceId } : {}) },
      body: JSON.stringify({ decision: approved ? "approve" : "decline" }),
    });
    setBusyId(null);
    const body = (await res.json().catch(() => ({}))) as { summary?: string; error?: string };
    if (!res.ok) {
      setMessage({ kind: "error", text: body.error ?? "That didn’t work. Please try again." });
      if (res.status === 404) setHandledHere((h) => [...h, item.id]);
      return;
    }
    setHandledHere((h) => [...h, item.id]);
    setMessage({ kind: "ok", text: approved ? `Done. ${body.summary ?? ""}`.trim() : "Okay, I’ve left it as it is." });
  }

  return (
    <section className={styles.section} aria-labelledby="needs-you-heading">
      <h2 id="needs-you-heading" className={styles.heading}>
        Needs you{items.length > 0 ? ` · ${items.length}` : ""}
      </h2>
      {items.length === 0 ? (
        <div className={styles.clear}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M5 12l5 5 9-10" />
          </svg>
          All clear. Aidra has the rest.
        </div>
      ) : (
        <ul className={styles.list}>
          {items.map((item) => (
            <li key={item.id} className={styles.card}>
              <span className={styles.title}>{item.title}</span>
              {item.detail ? <span className={styles.detail}>{item.detail}</span> : null}
              <div className={styles.buttons}>
                <button
                  type="button"
                  className={styles.primary}
                  onClick={() => resolve(item, true)}
                  disabled={busyId === item.id}
                >
                  {busyId === item.id ? "One moment…" : item.approveLabel ?? "Yes, do it"}
                </button>
                <button
                  type="button"
                  className={styles.secondary}
                  onClick={() => resolve(item, false)}
                  disabled={busyId === item.id}
                >
                  {item.secondaryLabel ?? "Not now"}
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {message ? (
        <p role={message.kind === "error" ? "alert" : "status"} className={message.kind === "error" ? styles.error : styles.ok}>
          {message.text}
        </p>
      ) : null}
    </section>
  );
}
