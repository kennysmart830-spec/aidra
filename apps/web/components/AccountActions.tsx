"use client";

import { useState } from "react";
import { authClient } from "@/lib/auth-client";

const buttonBase: React.CSSProperties = {
  height: 44,
  padding: "0 18px",
  borderRadius: 22,
  fontSize: 14,
  fontWeight: 600,
  display: "inline-flex",
  alignItems: "center",
  textDecoration: "none",
};

/** Download my data, sign out, and delete my account. */
export function AccountActions() {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function signOut() {
    await authClient.signOut();
    window.location.href = "/";
  }

  async function deleteAccount() {
    const typed = window.prompt(
      "This permanently deletes your Aidra account and everything stored for it. Type DELETE to confirm.",
    );
    if (typed !== "DELETE") return;
    setBusy(true);
    const res = await fetch("/api/account", {
      method: "DELETE",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ confirm: "DELETE" }),
    });
    if (!res.ok) {
      setError("Couldn\u2019t delete your account. Please try again.");
      setBusy(false);
      return;
    }
    window.location.href = "/";
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
        <a
          href="/api/account/export"
          style={{ ...buttonBase, background: "var(--evergreen)", color: "#ffffff" }}
        >
          Download my data
        </a>
        <button
          type="button"
          onClick={signOut}
          style={{ ...buttonBase, border: "1px solid var(--border-strong)", background: "var(--card)", color: "var(--ink)" }}
        >
          Sign out of this device
        </button>
        <button
          type="button"
          onClick={deleteAccount}
          disabled={busy}
          style={{ ...buttonBase, border: "1px solid #E7B4AE", background: "var(--card)", color: "#B42318" }}
        >
          Delete my account
        </button>
      </div>
      {error ? (
        <p role="alert" style={{ margin: 0, color: "#B42318", fontSize: 14 }}>
          {error}
        </p>
      ) : null}
    </div>
  );
}
