import { redirect } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { UndoButton } from "@/components/UndoButton";
import { listActivity } from "@/lib/activity-server";
import { getProfile } from "@/lib/profile";
import { currentSession } from "@/lib/session";
import styles from "@/components/Screens.module.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "Activity · Aidra" };

const LABEL = { did: "Done by Aidra", approved: "You approved", declined: "You said no", expired: "Expired" } as const;

export default async function ActivityPage() {
  const session = await currentSession();
  if (!session) redirect("/sign-in");
  const [profile, items] = await Promise.all([getProfile(session.user.id), listActivity(session.user.id)]);
  return (
    <AppShell active="activity" signedIn title="Activity" assistantName={profile?.assistantName ?? "Aidra"}>
      <section className={styles.section} aria-labelledby="activity-heading">
        <h2 id="activity-heading" className={styles.heading}>
          Everything Aidra did for you
        </h2>
        <p className={styles.lead}>Every change Aidra made, and every request you answered in Needs you, newest first. You can undo any change for 24 hours.</p>
        {items.length === 0 ? (
          <p className={styles.empty}>Nothing yet. Ask Aidra to set a reminder, add a task or move a meeting, and it shows up here.</p>
        ) : (
          <ul className={styles.list}>
            {items.map((a) => (
              <li key={`${a.kind}-${a.id}`} className={styles.row}>
                <div className={styles.rowText}>
                  <span className={styles.rowTitle}>{a.summary}</span>
                  <span className={styles.rowMeta}>
                    {LABEL[a.kind]} · {a.when}
                    {a.undone ? " · Undone" : ""}
                  </span>
                </div>
                {a.undoUntil ? <UndoButton actionId={a.id} summary={a.summary} until={a.undoUntil} notifiesOthers={Boolean(a.undoNotifiesOthers)} /> : null}
              </li>
            ))}
          </ul>
        )}
      </section>
    </AppShell>
  );
}
