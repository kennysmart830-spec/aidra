import { redirect } from "next/navigation";
import { AuthCard } from "@/components/AuthCard";
import { Logo, LogoMark } from "@/components/Logo";
import { chatMayReachTrainingBrain, TRAINING_NOTE } from "@/lib/assistant-server";
import { googleSignInConfigured } from "@/lib/auth";
import { currentSession } from "@/lib/session";
import styles from "./sign-in.module.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "Sign in · Aidra" };

const PROMISES = [
  { title: "Your day, planned", line: "Calendar, inbox and reminders handled in one place." },
  { title: "Writes like you", line: "Drafts in your voice, and learns from every edit." },
  { title: "Never acts alone", line: "Anything important waits for your OK." },
];

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ mode?: string }> }) {
  if (await currentSession()) redirect("/");
  const { mode } = await searchParams;

  return (
    <div className={styles.page}>
      <section className={styles.brand} aria-label="About Aidra">
        <Logo size={40} onDark />
        <div className={styles.brandBody}>
        <div className={styles.markWrap} aria-hidden="true">
          <span className={styles.ring} />
          <LogoMark size={128} />
        </div>
        <div className={styles.copy}>
          <h1 className={styles.title}>Your day, handled.</h1>
          <p className={styles.lead}>An executive assistant on every device you own, always on, always yours.</p>
          <ul className={styles.promises}>
            {PROMISES.map((p) => (
              <li key={p.title}>
                <span className={styles.check} aria-hidden="true">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M5 12l5 5 9-10" />
                  </svg>
                </span>
                <span>
                  <strong>{p.title}.</strong> {p.line}
                </span>
              </li>
            ))}
          </ul>
        </div>
        </div>
        <p className={styles.footnote}>We never train AI on your data.</p>
      </section>

      <main className={styles.formSide}>
        <div className={styles.mobileLogo}>
          <Logo size={36} />
        </div>
        <AuthCard
          googleEnabled={googleSignInConfigured}
          initialMode={mode === "create" ? "create" : "sign-in"}
          {...(chatMayReachTrainingBrain() ? { aiNote: TRAINING_NOTE } : {})}
        />
        <a className={styles.demo} href="/">
          Explore the demo first
        </a>
      </main>
    </div>
  );
}
