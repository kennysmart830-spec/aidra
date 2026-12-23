"use client";

import { useState, type FormEvent } from "react";
import { authClient } from "@/lib/auth-client";
import styles from "./AuthCard.module.css";

type Mode = "sign-in" | "create";

const PHONE = /^\+?\d{7,15}$/;

function GoogleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3 0 5.8 1.1 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3 0 5.8 1.1 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

/** Sign in, or create an account: Google, or email and password. */
export function AuthCard({
  googleEnabled,
  initialMode = "sign-in",
  aiNote,
}: {
  googleEnabled: boolean;
  initialMode?: Mode;
  /** Said plainly when free AI services that may train on chat are connected. */
  aiNote?: string;
}) {
  const [mode, setMode] = useState<Mode>(initialMode);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");

  async function google() {
    setBusy(true);
    setError(null);
    const result = await authClient.signIn.social({ provider: "google", callbackURL: "/" });
    if (result.error) {
      setError("Google sign-in didn’t work. Please try again.");
      setBusy(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    const cleanEmail = email.trim().toLowerCase();

    if (mode === "create") {
      const cleanPhone = phone.replace(/[\s().-]/g, "");
      if (name.trim().length < 2) return setError("Please enter your full name.");
      if (cleanPhone && !PHONE.test(cleanPhone)) return setError("Please enter a phone number with its country code, e.g. +44 7700 900123.");
      if (password.length < 8) return setError("Your password needs at least 8 characters.");
      if (password !== confirm) return setError("The two passwords don’t match.");
      setBusy(true);
      const result = await authClient.signUp.email({
        name: name.trim(),
        email: cleanEmail,
        password,
        phone: cleanPhone || undefined,
        callbackURL: "/",
      });
      if (result.error) {
        setBusy(false);
        const exists = result.error.status === 422 || /exist/i.test(result.error.message ?? "");
        return setError(
          exists
            ? "There’s already an account with that email. Sign in instead, or continue with Google if you used Google."
            : "We couldn’t create your account. Please check your details and try again.",
        );
      }
      window.location.href = "/";
      return;
    }

    setBusy(true);
    const result = await authClient.signIn.email({ email: cleanEmail, password, callbackURL: "/" });
    if (result.error) {
      setBusy(false);
      return setError("That email and password don’t match. If you signed up with Google, use Continue with Google.");
    }
    window.location.href = "/";
  }

  return (
    <div className={styles.card}>
      <div className={styles.tabs} role="tablist" aria-label="Sign in or create an account">
        <button
          type="button"
          role="tab"
          aria-selected={mode === "sign-in"}
          className={mode === "sign-in" ? `${styles.tab} ${styles.active}` : styles.tab}
          onClick={() => {
            setMode("sign-in");
            setError(null);
          }}
        >
          Sign in
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === "create"}
          className={mode === "create" ? `${styles.tab} ${styles.active}` : styles.tab}
          onClick={() => {
            setMode("create");
            setError(null);
          }}
        >
          Create account
        </button>
      </div>

      <h2 className={styles.title}>{mode === "sign-in" ? "Welcome back" : "Create your account"}</h2>
      <p className={styles.lead}>
        {mode === "sign-in"
          ? "Sign in on any device and Aidra picks up where you left off."
          : "It takes a minute. You can connect your calendar and email afterwards."}
      </p>

      {googleEnabled ? (
        <>
          <button type="button" className={styles.google} onClick={google} disabled={busy}>
            <GoogleIcon />
            Continue with Google
          </button>
          <div className={styles.divider}>
            <span>or with email</span>
          </div>
        </>
      ) : null}

      <form className={styles.form} onSubmit={submit} noValidate>
        {mode === "create" ? (
          <div className={styles.field}>
            <label htmlFor="name">Full name</label>
            <input id="name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} required />
          </div>
        ) : null}
        <div className={styles.field}>
          <label htmlFor="email">Email</label>
          <input
            id="email"
            type="email"
            autoComplete="email"
            inputMode="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </div>
        {mode === "create" ? (
          <div className={styles.field}>
            <label htmlFor="phone">
              Phone <span className={styles.optional}>(optional, for texts and call-backs)</span>
            </label>
            <input
              id="phone"
              type="tel"
              autoComplete="tel"
              inputMode="tel"
              placeholder="+44 7700 900123"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />
          </div>
        ) : null}
        <div className={styles.field}>
          <label htmlFor="password">Password</label>
          <input
            id="password"
            type="password"
            autoComplete={mode === "create" ? "new-password" : "current-password"}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            minLength={8}
            required
          />
          {mode === "create" ? <span className={styles.hint}>At least 8 characters.</span> : null}
        </div>
        {mode === "create" ? (
          <div className={styles.field}>
            <label htmlFor="confirm">Confirm password</label>
            <input
              id="confirm"
              type="password"
              autoComplete="new-password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              required
            />
          </div>
        ) : null}

        {error ? (
          <p role="alert" className={styles.error}>
            {error}
          </p>
        ) : null}

        <button type="submit" className={styles.submit} disabled={busy}>
          {busy ? "One moment…" : mode === "sign-in" ? "Sign in" : "Create account"}
        </button>
        {mode === "sign-in" ? (
          <p className={styles.small}>Forgot your password? Password reset by email is coming soon.</p>
        ) : (
          <p className={styles.small}>Aidra never trains AI on your data. You can download or delete it any time.</p>
        )}
        {aiNote ? <p className={styles.small}>{aiNote}</p> : null}
      </form>
    </div>
  );
}
