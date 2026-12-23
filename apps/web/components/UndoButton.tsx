"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import styles from "./Screens.module.css";

/** Undo one of Aidra's actions (within 24 hours). Asks first, on a card, when it would update other people. */
export function UndoButton({
  actionId,
  summary,
  until,
  notifiesOthers = false,
}: {
  actionId: string;
  summary: string;
  until: string;
  notifiesOthers?: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** When undoing would update other people, a card asks first (in the app's own style). */
  const [confirming, setConfirming] = useState(false);

  async function undo() {
    setConfirming(false);
    setBusy(true);
    setError(null);
    const res = await fetch(`/api/activity/${actionId}/undo`, { method: "POST" }).catch(() => null);
    const body = (await res?.json().catch(() => null)) as { error?: string } | null;
    if (!res?.ok) {
      setBusy(false);
      setError(body?.error ?? "Couldn't undo that. Please try again.");
      return;
    }
    router.refresh();
  }

  return (
    <div className={styles.actions}>
      {confirming ? (
        <div className={styles.confirm} role="group" aria-label="Confirm undo">
          <p className={styles.confirmText}>Undoing this sends an update to the other people invited.</p>
          <div className={styles.actions}>
            <button type="button" className={styles.primary} onClick={undo}>
              Undo it
            </button>
            <button type="button" className={styles.secondary} onClick={() => setConfirming(false)}>
              Keep it
            </button>
          </div>
        </div>
      ) : (
        <>
          <button
            type="button"
            className={styles.secondary}
            onClick={() => (notifiesOthers ? setConfirming(true) : void undo())}
            disabled={busy}
            aria-label={`Undo: ${summary}`}
          >
            {busy ? "Undoing…" : "Undo"}
          </button>
          <span className={styles.rowMeta}>until {until}</span>
        </>
      )}
      {error ? (
        <p className={styles.error} role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
