"use client";

import { useState, type FormEvent } from "react";
import type { demo } from "@aidra/core";
import styles from "./AidraPanel.module.css";

type ChatMessage = demo.ChatMessage;

const DEMO_REPLY =
  "I\u2019m in demo mode for now. Once my AI brain is connected, I\u2019ll plan this for you and show you the steps before I act.";

export function AidraPanel({ initialMessages }: { initialMessages: ChatMessage[] }) {
  const [messages, setMessages] = useState(initialMessages);
  const [draft, setDraft] = useState("");

  function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = draft.trim();
    if (!text) return;
    const stamp = Date.now();
    setMessages((current) => [
      ...current,
      { id: `u-${stamp}`, from: "user", text },
      { id: `a-${stamp}`, from: "aidra", text: DEMO_REPLY },
    ]);
    setDraft("");
  }

  return (
    <aside aria-label="Aidra" className={styles.panel}>
      <div className={styles.header}>
        <span className={styles.mark} aria-hidden="true">
          a
        </span>
        <span className={styles.name}>Aidra</span>
      </div>

      <ol className={styles.messages} aria-live="polite">
        {messages.map((m) => (
          <li key={m.id} className={m.from === "user" ? styles.fromUser : styles.fromAidra}>
            <span className="visually-hidden">{m.from === "user" ? "You: " : "Aidra: "}</span>
            {m.text}
          </li>
        ))}
      </ol>

      <form className={styles.composer} onSubmit={send}>
        <label htmlFor="ask-aidra" className="visually-hidden">
          Ask Aidra
        </label>
        <input
          id="ask-aidra"
          className={styles.input}
          type="text"
          placeholder="Ask Aidra anything…"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          autoComplete="off"
        />
        <button type="submit" className={styles.send} aria-label="Send to Aidra">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M5 12h14M13 6l6 6-6 6" />
          </svg>
        </button>
      </form>
    </aside>
  );
}
