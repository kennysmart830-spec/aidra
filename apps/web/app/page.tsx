import { demo, localDate, timelineRows } from "@aidra/core";
import { and, desc, eq } from "drizzle-orm";
import { AidraPanel } from "@/components/AidraPanel";
import { CalendarRefresher } from "@/components/CalendarRefresher";
import { ConnectCalendar } from "@/components/ConnectCalendar";
import { NeedsYou, type NeedsYouCard } from "@/components/NeedsYou";
import { QuickAdd } from "@/components/QuickAdd";
import { Sidebar } from "@/components/Sidebar";
import { SyncProvider, SyncStatus } from "@/components/SyncProvider";
import { Timeline, type TimelineRow } from "@/components/Timeline";
import { today } from "@/lib/calendar-actions";
import { db, schema } from "@/lib/db";
import { calendarAccount, CalendarNotConnected } from "@/lib/google-calendar";
import { greetingFor, longDate } from "@/lib/greeting";
import { getProfile } from "@/lib/profile";
import { currentSession } from "@/lib/session";
import styles from "./today.module.css";

const { demoChat, demoNeedsYou, demoTimeline, demoUser } = demo;

// The greeting, date and calendar depend on the current time and the signed-in user.
export const dynamic = "force-dynamic";

export default async function TodayPage() {
  const session = await currentSession();
  const now = new Date();
  const profile = session ? await getProfile(session.user.id) : null;
  const timeZone = profile?.timeZone ?? demoUser.timeZone;
  const firstName = session?.user.name?.split(" ")[0] || demoUser.name;

  // Calendar: the real day when connected; otherwise a prompt to connect.
  let calendar: { connected: boolean; rows: TimelineRow[]; error?: string } = { connected: false, rows: [] };
  let cards: NeedsYouCard[] = demoNeedsYou;
  if (session) {
    if (await calendarAccount(session.user.id)) {
      try {
        const view = await today(session.user.id, now);
        calendar = { connected: true, rows: timelineRows(view.events, timeZone, now) };
      } catch (error) {
        calendar =
          error instanceof CalendarNotConnected
            ? { connected: false, rows: [] }
            : { connected: true, rows: [], error: "Couldn’t load your calendar just now. Refresh to try again." };
      }
    }
    const open = await db
      .select({ id: schema.needsYou.id, title: schema.needsYou.title, detail: schema.needsYou.detail })
      .from(schema.needsYou)
      .where(and(eq(schema.needsYou.userId, session.user.id), eq(schema.needsYou.status, "open")))
      .orderBy(desc(schema.needsYou.createdAt))
      .limit(20);
    cards = open.map((n) => ({ id: n.id, title: n.title, detail: n.detail ?? "" }));
  }

  const timed = calendar.rows.filter((r) => r.time !== "All day").length;
  const summary = !session
    ? `${demoTimeline.length} things on your calendar today.`
    : !calendar.connected
      ? "Connect your calendar and Aidra will plan your day."
      : timed === 0
        ? "Nothing on your calendar today."
        : `${timed} ${timed === 1 ? "thing" : "things"} on your calendar today.`;

  const page = (
    <div className={styles.shell}>
      <Sidebar active="today" signedIn={Boolean(session)} />

      <main className={styles.main}>
        <div className={styles.topRow}>
          {!session ? (
            <p className={styles.demoBanner} role="note">
              Demo mode: sample data. Sign in to see your own day.
            </p>
          ) : (
            <span />
          )}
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
          <span className={styles.summary}>{summary}</span>
        </header>

        <div className={styles.columns}>
          <NeedsYou initialItems={cards} live={Boolean(session)} />
          {!session ? (
            <Timeline items={demoTimeline} />
          ) : calendar.connected ? (
            <div className={styles.stack}>
              {calendar.error ? <p className={styles.notice}>{calendar.error}</p> : <Timeline items={calendar.rows} />}
              <QuickAdd today={localDate(now, timeZone)} />
            </div>
          ) : (
            <ConnectCalendar />
          )}
        </div>
      </main>

      <AidraPanel assistantName={profile?.assistantName ?? "Aidra"} demoMessages={demoChat} />
      {session && calendar.connected ? <CalendarRefresher /> : null}
    </div>
  );

  return session ? <SyncProvider>{page}</SyncProvider> : page;
}
