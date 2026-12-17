import { redirect } from "next/navigation";
import { GoogleSignInButton } from "@/components/GoogleSignInButton";
import { googleSignInConfigured } from "@/lib/auth";
import { currentSession } from "@/lib/session";
import styles from "./sign-in.module.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "Sign in \u00b7 Aidra" };

export default async function SignInPage() {
  if (await currentSession()) redirect("/");

  return (
    <main className={styles.page}>
      <div className={styles.card}>
        <div className={styles.brand}>
          <span className={styles.mark} aria-hidden="true">
            a
          </span>
          <span className={styles.name}>Aidra</span>
        </div>
        <h1 className={styles.title}>Your day, handled.</h1>
        <p className={styles.lead}>
          Your executive assistant, always on. Sign in once and Aidra stays in step on every phone and computer you use.
        </p>

        {googleSignInConfigured ? (
          <GoogleSignInButton />
        ) : (
          <p className={styles.notice} role="note">
            Google sign-in is being set up. Until it is ready, you can explore the demo.
          </p>
        )}
        <a className={styles.secondary} href="/">
          Explore the demo first
        </a>
        <p className={styles.small}>We never train AI on your data. Aidra asks before anything important.</p>
      </div>
    </main>
  );
}
