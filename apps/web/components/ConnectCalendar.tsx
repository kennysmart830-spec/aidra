"use client";

import { useState } from "react";
import { authClient } from "@/lib/auth-client";
import styles from "./ConnectCalendar.module.css";

/** Google Calendar permissions; keep in step with lib/google-calendar.ts. */
const CALENDAR_SCOPES = [
  "https://www.googleapis.com/auth/calendar.events",
  "https://www.googleapis.com/auth/calendar.freebusy",
];

/** Asks Google for calendar access and links it to this Aidra account. */
export function ConnectCalendar() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function connect() {
    setBusy(true);
    setError(null);
    const result = await authClient.linkSocial({ provider: "google", scopes: CALENDAR_SCOPES, callbackURL: "/" });
    if (result.error) {
      setBusy(false);
      setError("Google didn’t connect. Please try again.");
    }
  }

  return (
    <section className={styles.card} aria-labelledby="connect-heading">
      <div className={styles.icon} aria-hidden="true">
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="5" width="18" height="16" rx="3" />
          <path d="M3 10h18M8 3v4M16 3v4" />
        </svg>
      </div>
      <h2 id="connect-heading" className={styles.title}>
        Connect your Google Calendar
      </h2>
      <p className={styles.lead}>
        Aidra will show your real day here, spot clashes and back-to-back meetings, and move things for you. Anything
        that would notify other people waits for your OK.
      </p>
      <button type="button" className={styles.button} onClick={connect} disabled={busy}>
        {busy ? "Opening Google…" : "Connect Google Calendar"}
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
