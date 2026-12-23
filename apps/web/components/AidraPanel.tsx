"use client";

import { demoReply, extractPlan, visibleWhileStreaming, type ChatMessageData, type PlanStep } from "@aidra/core";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { ChatIcon, CloseIcon } from "./Icons";
import { LogoMark } from "./Logo";
import { useSync } from "./SyncProvider";
import styles from "./AidraPanel.module.css";

interface ShownMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  plan?: PlanStep[];
  streaming?: boolean;
}

const CONVERSATION_KEY = "aidra.conversation";
const READ_ALOUD_KEY = "aidra.readAloud";

// Minimal typing for the browser's speech recognition (not in TypeScript's DOM types everywhere).
interface Recognition {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  start(): void;
  stop(): void;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
}
type RecognitionCtor = new () => Recognition;

function speechRecognition(): RecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

function speak(text: string) {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  window.speechSynthesis.cancel();
  window.speechSynthesis.speak(new SpeechSynthesisUtterance(text));
}

const STATUS_LABEL: Record<PlanStep["status"], string> = {
  done: "Done",
  needs_you: "Needs you",
  waiting: "Waiting for a connection",
};

function PlanCard({ steps }: { steps: PlanStep[] }) {
  return (
    <div className={styles.plan}>
      <span className={styles.planLabel}>Aidra’s plan</span>
      <ol className={styles.planList}>
        {steps.map((step, i) => (
          <li key={i} className={styles.planStep}>
            <span className={`${styles.dot} ${styles[step.status]}`} aria-hidden="true" />
            <span className={styles.planText}>
              <span className={styles.planTitle}>{step.title}</span>
              <span className={styles.planMeta}>
                {STATUS_LABEL[step.status]}
                {step.detail ? ` · ${step.detail}` : ""}
              </span>
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}

/**
 * Aidra's panel: type or speak; replies stream in. When signed in, the
 * conversation is saved and appears on every device.
 */
export function AidraPanel({
  assistantName = "Aidra",
  demoMessages,
}: {
  assistantName?: string;
  demoMessages: { id: string; from: "user" | "aidra"; text: string }[];
}) {
  const { status, deviceId, events } = useSync();
  const signedIn = status !== "off";
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [pending, setPending] = useState<ShownMessage[]>([]);
  const [local, setLocal] = useState<ShownMessage[]>(() =>
    demoMessages.map((m) => ({ id: m.id, role: m.from === "user" ? "user" : "assistant", text: m.text })),
  );
  const [busy, setBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const [readAloud, setReadAloud] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const recognition = useRef<Recognition | null>(null);
  const listEnd = useRef<HTMLLIElement | null>(null);
  const [canListen, setCanListen] = useState(false);
  /** Phones and narrow windows: the conversation opens over the page; the composer is always at the bottom. */
  const [open, setOpen] = useState(false);

  // Saved conversation messages from the sync log, newest version of each.
  const synced = useMemo(() => {
    const byId = new Map<string, { seq: number; data: ChatMessageData }>();
    for (const e of events) {
      if (e.entity === "message" && e.op === "upsert") byId.set(e.entityId, { seq: e.seq, data: e.data as ChatMessageData });
    }
    return [...byId.entries()].sort((a, b) => a[1].seq - b[1].seq);
  }, [events]);

  // Browser-only features are switched on after the first render, so the
  // server's HTML and the browser's first render match.
  useEffect(() => {
    setReadAloud(window.localStorage.getItem(READ_ALOUD_KEY) === "1");
    setCanListen(speechRecognition() !== null);
  }, []);

  // Pick the conversation: the one this browser used last, else the newest one.
  useEffect(() => {
    if (!signedIn || conversationId) return;
    const stored = window.localStorage.getItem(CONVERSATION_KEY);
    const newest = synced.at(-1)?.[1].data.conversationId;
    const id = stored ?? newest ?? crypto.randomUUID();
    window.localStorage.setItem(CONVERSATION_KEY, id);
    setConversationId(id);
  }, [signedIn, conversationId, synced]);

  const shown: ShownMessage[] = useMemo(() => {
    if (!signedIn) return local;
    const saved = synced
      .filter(([, v]) => v.data.conversationId === conversationId)
      .map(([id, v]) => ({ id, role: v.data.role, text: v.data.text, plan: v.data.plan }));
    const savedIds = new Set(saved.map((m) => m.id));
    return [...saved, ...pending.filter((p) => !savedIds.has(p.id))];
  }, [signedIn, local, synced, conversationId, pending]);

  useEffect(() => {
    listEnd.current?.scrollIntoView({ block: "end" });
  }, [shown.length, pending]);

  function newConversation() {
    const id = crypto.randomUUID();
    window.localStorage.setItem(CONVERSATION_KEY, id);
    setConversationId(id);
    setPending([]);
  }

  function toggleReadAloud() {
    const next = !readAloud;
    setReadAloud(next);
    window.localStorage.setItem(READ_ALOUD_KEY, next ? "1" : "0");
    if (!next) window.speechSynthesis?.cancel();
  }

  async function sendText(text: string) {
    const value = text.trim();
    if (!value || busy) return;
    setDraft("");
    setOpen(true);
    setError(null);

    if (!signedIn) {
      const { text: replyText, plan } = extractPlan(demoReply(value, assistantName));
      const stamp = Date.now();
      setLocal((m) => [
        ...m,
        { id: `u-${stamp}`, role: "user", text: value },
        { id: `a-${stamp}`, role: "assistant", text: replyText, plan },
      ]);
      if (readAloud) speak(replyText);
      return;
    }

    if (!conversationId) return;
    setBusy(true);
    const userMessageId = crypto.randomUUID();
    setPending((p) => [...p, { id: userMessageId, role: "user", text: value }]);
    try {
      const res = await fetch("/api/assistant", {
        method: "POST",
        headers: { "content-type": "application/json", ...(deviceId ? { "x-aidra-device": deviceId } : {}) },
        body: JSON.stringify({ conversationId, text: value, messageId: userMessageId }),
      });
      if (!res.ok || !res.body) {
        const { error: message } = (await res.json().catch(() => ({ error: null }))) as { error: string | null };
        throw new Error(message ?? "Something went wrong. Please try again.");
      }
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let replyId = "";
      let full = "";
      for (;;) {
        const { value: chunk, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(chunk, { stream: true });
        let nl: number;
        while ((nl = buffer.indexOf("\n")) >= 0) {
          const lineText = buffer.slice(0, nl);
          buffer = buffer.slice(nl + 1);
          if (!lineText) continue;
          const msg = JSON.parse(lineText) as
            | { type: "start"; assistantMessageId: string }
            | { type: "delta"; text: string }
            | { type: "done"; message: ChatMessageData }
            | { type: "error"; error: string };
          if (msg.type === "start") {
            replyId = msg.assistantMessageId;
            setPending((p) => [...p, { id: replyId, role: "assistant", text: "", streaming: true }]);
          } else if (msg.type === "delta") {
            full += msg.text;
            const visible = visibleWhileStreaming(full);
            setPending((p) => p.map((m) => (m.id === replyId ? { ...m, text: visible } : m)));
          } else if (msg.type === "done") {
            setPending((p) =>
              p.map((m) => (m.id === replyId ? { ...m, text: msg.message.text, plan: msg.message.plan, streaming: false } : m)),
            );
            if (readAloud) speak(msg.message.text);
          } else {
            throw new Error(msg.error);
          }
        }
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void sendText(draft);
  }

  function toggleListening() {
    if (listening) {
      recognition.current?.stop();
      return;
    }
    const Ctor = speechRecognition();
    if (!Ctor) return;
    const r = new Ctor();
    r.lang = navigator.language || "en-GB";
    r.interimResults = true;
    r.continuous = false;
    let finalText = "";
    r.onresult = (e) => {
      let interim = "";
      finalText = "";
      for (let i = 0; i < e.results.length; i++) {
        const result = e.results[i]!;
        if (result.isFinal) finalText += result[0]!.transcript;
        else interim += result[0]!.transcript;
      }
      setDraft((finalText + interim).trim());
    };
    r.onend = () => {
      setListening(false);
      if (finalText.trim()) void sendText(finalText);
    };
    r.onerror = () => setListening(false);
    recognition.current = r;
    setListening(true);
    r.start();
  }

  return (
    <aside aria-label={assistantName} className={open ? `${styles.panel} ${styles.open}` : styles.panel}>
      <div className={styles.header}>
        <LogoMark size={32} />
        <span className={styles.name}>{assistantName}</span>
        <span className={styles.headerActions}>
          <label className={styles.toggle}>
            <input type="checkbox" checked={readAloud} onChange={toggleReadAloud} />
            Read aloud
          </label>
          {signedIn ? (
            <button type="button" className={styles.newChat} onClick={newConversation}>
              New
            </button>
          ) : null}
          <button type="button" className={styles.hide} onClick={() => setOpen(false)} aria-label="Hide the conversation">
            <CloseIcon />
          </button>
        </span>
      </div>

      <ol className={styles.messages} aria-live="polite">
        {shown.length === 0 ? (
          <li className={styles.empty}>Ask me anything, or tell me what today needs.</li>
        ) : (
          shown.map((m) => (
            <li key={m.id} className={m.role === "user" ? styles.fromUser : styles.fromAidra}>
              <span className="visually-hidden">{m.role === "user" ? "You: " : `${assistantName}: `}</span>
              {m.text || (m.streaming ? "…" : "")}
              {m.plan && m.plan.length > 0 ? <PlanCard steps={m.plan} /> : null}
            </li>
          ))
        )}
        <li ref={listEnd} aria-hidden="true" />
      </ol>

      {error ? (
        <p role="alert" className={styles.error}>
          {error}
        </p>
      ) : null}

      <form className={styles.composer} onSubmit={send}>
        <button
          type="button"
          className={styles.expand}
          onClick={() => setOpen((o) => !o)}
          aria-label={open ? "Hide the conversation" : "Show the conversation"}
          aria-expanded={open}
        >
          <ChatIcon />
        </button>
        <label htmlFor="ask-aidra" className="visually-hidden">
          Ask {assistantName}
        </label>
        <input
          id="ask-aidra"
          className={styles.input}
          type="text"
          placeholder={listening ? "Listening…" : `Ask ${assistantName} anything…`}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          autoComplete="off"
          maxLength={4000}
        />
        {canListen ? (
          <button
            type="button"
            className={listening ? `${styles.mic} ${styles.listening}` : styles.mic}
            onClick={toggleListening}
            aria-label={listening ? "Stop listening" : `Speak to ${assistantName}`}
            aria-pressed={listening}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <rect x="9" y="3" width="6" height="11" rx="3" />
              <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
            </svg>
          </button>
        ) : null}
        <button type="submit" className={styles.send} aria-label={`Send to ${assistantName}`} disabled={busy}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M5 12h14M13 6l6 6-6 6" />
          </svg>
        </button>
      </form>
    </aside>
  );
}
