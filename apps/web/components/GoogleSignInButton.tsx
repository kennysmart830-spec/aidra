"use client";

import { useState } from "react";
import { authClient } from "@/lib/auth-client";

export function GoogleSignInButton() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function signIn() {
    setBusy(true);
    setError(null);
    const result = await authClient.signIn.social({ provider: "google", callbackURL: "/" });
    if (result.error) {
      setError("Sign-in didn\u2019t work. Please try again.");
      setBusy(false);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={signIn}
        disabled={busy}
        style={{
          height: 52,
          borderRadius: 26,
          border: "none",
          background: "var(--evergreen)",
          color: "#ffffff",
          fontSize: 16,
          fontWeight: 600,
          opacity: busy ? 0.7 : 1,
        }}
      >
        {busy ? "Opening Google\u2026" : "Continue with Google"}
      </button>
      {error ? (
        <p role="alert" style={{ margin: 0, color: "#B42318", fontSize: 14 }}>
          {error}
        </p>
      ) : null}
    </>
  );
}
