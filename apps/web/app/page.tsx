import { AidraPanel } from "@/components/AidraPanel";
import { NeedsYou } from "@/components/NeedsYou";
import { Sidebar } from "@/components/Sidebar";
import { Timeline } from "@/components/Timeline";
import { demo } from "@aidra/core";
import { greetingFor, longDate } from "@/lib/greeting";
import styles from "./today.module.css";

const { demoChat, demoNeedsYou, demoTimeline, demoUser } = demo;

// The greeting and date depend on the current time.
export const dynamic = "force-dynamic";

export default function TodayPage() {
  const now = new Date();
  const greeting = greetingFor(now, demoUser.timeZone);

  return (
    <div className={styles.shell}>
      <Sidebar active="today" inboxCount={12} />

      <main className={styles.main}>
        <p className={styles.demoBanner} role="note">
          Demo mode: sample data until you connect Google Calendar and Gmail.
        </p>
        <header className={styles.header}>
          <span className={styles.date}>{longDate(now, demoUser.timeZone)}</span>
          <h1 className={styles.greeting}>
            {greeting}, {demoUser.name}
          </h1>
          <span className={styles.summary}>
            {demoTimeline.length} things on your calendar today.
          </span>
        </header>

        <div className={styles.columns}>
          <NeedsYou initialItems={demoNeedsYou} />
          <Timeline items={demoTimeline} />
        </div>
      </main>

      <AidraPanel initialMessages={demoChat} />
    </div>
  );
}
