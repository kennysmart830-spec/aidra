"use client";

import { GMAIL_READ_SCOPE } from "@aidra/core";
import { useState } from "react";
import { authClient } from "@/lib/auth-client";
import { InboxIcon } from "./Icons";
import styles from "./ConnectCalendar.module.css";

/** Asks Google for read-only Gmail access and links it to this Aidra account. */
export function ConnectGmail() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function connect() {
    setBusy(true);
    setError(null);
    const result = await authClient.linkSocial({
      provider: "google",
      scopes: [GMAIL_READ_SCOPE],
      callbackURL: "/inbox",
      additionalParams: { prompt: "consent" },
    });
    if (result.error) {
      setBusy(false);
      setError("Google didn’t connect. Please try again.");
    }
  }

  return (
    <section className={styles.card} aria-labelledby="connect-gmail-heading">
      <div className={styles.icon} aria-hidden="true">
        <InboxIcon size={26} />
      </div>
      <h2 id="connect-gmail-heading" className={styles.title}>
        Connect your Gmail
      </h2>
      <p className={styles.lead}>
        Aidra sorts your inbox into what needs you now, what needs a reply, what you’re waiting on and what can wait. It
        sums up long threads and spots promises you made in your sent mail. Read-only: Aidra can’t send, change or
        delete anything.
      </p>
      <button type="button" className={styles.button} onClick={connect} disabled={busy}>
        {busy ? "Opening Google…" : "Connect Gmail"}
      </button>
      {error ? (
        <p role="alert" className={styles.error}>
          {error}
        </p>
      ) : null}
      <p className={styles.small}>You can disconnect it any time from your Google account.</p>
    </section>
  );
}
