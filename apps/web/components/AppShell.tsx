import type { ReactNode } from "react";
import { AidraPanel } from "./AidraPanel";
import { PhoneThemeToggle, Sidebar, type Section } from "./Sidebar";
import { SyncProvider, SyncStatus } from "./SyncProvider";
import styles from "./AppShell.module.css";

/**
 * The frame of every page: navigation, the page itself, and Aidra's chat
 * (on the right on wide screens; fixed to the bottom on phones). Signed-in
 * pages stay in sync with the user's other devices.
 */
export function AppShell({
  active,
  signedIn,
  assistantName = "Aidra",
  title,
  topLeft,
  demoChat = [],
  children,
}: {
  active: Section;
  signedIn: boolean;
  assistantName?: string;
  /** A page heading shown in the top row (Today has its own greeting instead). */
  title?: string;
  /** Replaces the left of the top row (Today's demo note). */
  topLeft?: ReactNode;
  demoChat?: { id: string; from: "user" | "aidra"; text: string }[];
  children: ReactNode;
}) {
  const page = (
    <div className={styles.shell}>
      <Sidebar active={active} signedIn={signedIn} />
      <main className={styles.main}>
        <div className={styles.topRow}>
          {title ? <h1 className={styles.title}>{title}</h1> : (topLeft ?? <span />)}
          <span className={styles.topActions}>
            {signedIn ? (
              <SyncStatus />
            ) : (
              <a className={styles.signIn} href="/sign-in">
                Sign in
              </a>
            )}
            <PhoneThemeToggle />
          </span>
        </div>
        {children}
      </main>
      <AidraPanel assistantName={assistantName} demoMessages={demoChat} />
    </div>
  );
  return signedIn ? <SyncProvider>{page}</SyncProvider> : page;
}
