"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import styles from "./Screens.module.css";

/** Undo one of Aidra's actions (within 24 hours). Asks first when it reaches other people. */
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

  async function undo() {
    if (notifiesOthers && !window.confirm("Undoing this sends an update to the other people invited. Undo it?")) return;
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
      <button type="button" className={styles.secondary} onClick={undo} disabled={busy} aria-label={`Undo: ${summary}`}>
        {busy ? "Undoing…" : "Undo"}
      </button>
      <span className={styles.rowMeta}>until {until}</span>
      {error ? (
        <p className={styles.error} role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
