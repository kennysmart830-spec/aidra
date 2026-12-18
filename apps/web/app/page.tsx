import { demo } from "@aidra/core";
import { AidraPanel } from "@/components/AidraPanel";
import { NeedsYou } from "@/components/NeedsYou";
import { Sidebar } from "@/components/Sidebar";
import { SyncProvider, SyncStatus } from "@/components/SyncProvider";
import { Timeline } from "@/components/Timeline";
import { greetingFor, longDate } from "@/lib/greeting";
import { getProfile } from "@/lib/profile";
import { currentSession } from "@/lib/session";
import styles from "./today.module.css";

const { demoChat, demoNeedsYou, demoTimeline, demoUser } = demo;

// The greeting and date depend on the current time and the signed-in user.
export const dynamic = "force-dynamic";

export default async function TodayPage() {
  const session = await currentSession();
  const now = new Date();
  const profile = session ? await getProfile(session.user.id) : null;
  const timeZone = profile?.timeZone ?? demoUser.timeZone;
  const firstName = session?.user.name?.split(" ")[0] || demoUser.name;

  const page = (
    <div className={styles.shell}>
      <Sidebar active="today" inboxCount={12} signedIn={Boolean(session)} />

      <main className={styles.main}>
        <div className={styles.topRow}>
          <p className={styles.demoBanner} role="note">
            Demo mode: sample data until you connect Google Calendar and Gmail.
          </p>
          {session ? (
            <SyncStatus />
          ) : (
            <a className={styles.signIn} href="/sign-in">
              Sign in
            </a>
          )}
        </div>
        <header className={styles.header}>
          <span className={styles.date}>{longDate(now, timeZone)}</span>
          <h1 className={styles.greeting}>
            {greetingFor(now, timeZone)}, {firstName}
          </h1>
          <span className={styles.summary}>{demoTimeline.length} things on your calendar today.</span>
        </header>

        <div className={styles.columns}>
          <NeedsYou initialItems={demoNeedsYou} />
          <Timeline items={demoTimeline} />
        </div>
      </main>

      <AidraPanel assistantName={profile?.assistantName ?? "Aidra"} demoMessages={demoChat} />
    </div>
  );

  return session ? <SyncProvider>{page}</SyncProvider> : page;
}
