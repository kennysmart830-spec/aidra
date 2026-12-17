"use client";

import { useMemo, useState } from "react";
import type { demo } from "@aidra/core";
import { useSync } from "./SyncProvider";
import styles from "./NeedsYou.module.css";

type NeedsYouItem = demo.NeedsYouItem;

/**
 * Approval cards. When signed in, handling a card is recorded as a sync
 * change, so the card disappears on every other device too.
 */
export function NeedsYou({ initialItems }: { initialItems: NeedsYouItem[] }) {
  const { status, events, send } = useSync();
  const [handledHere, setHandledHere] = useState<string[]>([]);
  const [announcement, setAnnouncement] = useState("");

  const handledElsewhere = useMemo(
    () => new Set(events.filter((e) => e.entity === "needs_you" && e.op === "delete").map((e) => e.entityId)),
    [events],
  );
  const items = initialItems.filter((i) => !handledHere.includes(i.id) && !handledElsewhere.has(i.id));

  function resolve(item: NeedsYouItem, approved: boolean) {
    setHandledHere((current) => [...current, item.id]);
    setAnnouncement(approved ? `Done: ${item.title}` : `Saved for later: ${item.title}`);
    if (status !== "off") {
      void send({
        entity: "needs_you",
        entityId: item.id,
        op: "delete",
        data: { outcome: approved ? "approved" : "later" },
      });
    }
  }

  return (
    <section className={styles.section} aria-labelledby="needs-you-heading">
      <h2 id="needs-you-heading" className={styles.heading}>
        Needs you{items.length > 0 ? ` \u00b7 ${items.length}` : ""}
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
              <span className={styles.detail}>{item.detail}</span>
              <div className={styles.buttons}>
                <button type="button" className={styles.primary} onClick={() => resolve(item, true)}>
                  {item.approveLabel}
                </button>
                <button type="button" className={styles.secondary} onClick={() => resolve(item, false)}>
                  {item.secondaryLabel}
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <p className="visually-hidden" aria-live="polite">
        {announcement}
      </p>
    </section>
  );
}
