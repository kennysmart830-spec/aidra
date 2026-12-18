import { redirect } from "next/navigation";
import { AccountActions } from "@/components/AccountActions";
import { DevicesList } from "@/components/DevicesList";
import { SettingsForm } from "@/components/SettingsForm";
import { Sidebar } from "@/components/Sidebar";
import { SyncProvider, SyncStatus } from "@/components/SyncProvider";
import { getProfile } from "@/lib/profile";
import { currentSession } from "@/lib/session";
import styles from "./you.module.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "You · Aidra" };

export default async function YouPage() {
  const session = await currentSession();
  if (!session) redirect("/sign-in");
  const { user } = session;
  const profile = await getProfile(user.id);

  return (
    <SyncProvider>
      <div className={styles.shell}>
        <Sidebar active="you" signedIn />
        <main className={styles.main}>
          <header className={styles.header}>
            <h1 className={styles.title}>You</h1>
            <SyncStatus />
          </header>

          <section className={styles.card} aria-labelledby="profile-heading">
            <h2 id="profile-heading" className={styles.heading}>
              Profile
            </h2>
            <dl className={styles.facts}>
              <div>
                <dt>Name</dt>
                <dd>{user.name || "—"}</dd>
              </div>
              <div>
                <dt>Email</dt>
                <dd>{user.email}</dd>
              </div>
            </dl>
          </section>

          <section className={styles.card} aria-labelledby="settings-heading">
            <h2 id="settings-heading" className={styles.heading}>
              Settings
            </h2>
            <SettingsForm
              initial={{
                timeZone: profile?.timeZone ?? "UTC",
                sleepHour: profile?.sleepHour ?? 23,
                wakeHour: profile?.wakeHour ?? 7,
                assistantName: profile?.assistantName ?? "Aidra",
              }}
            />
          </section>

          <section className={styles.card} aria-labelledby="devices-heading">
            <h2 id="devices-heading" className={styles.heading}>
              Your devices
            </h2>
            <p className={styles.lead}>
              Aidra stays in sync on every device signed in here. Your main device is Aidra’s headquarters: calls,
              alarms and texts from your own number happen there, and it always gets your alerts. Most people choose
              their phone. A quiet device shows updates without making a sound.
            </p>
            <DevicesList />
          </section>

          <section className={styles.card} aria-labelledby="data-heading">
            <h2 id="data-heading" className={styles.heading}>
              Your data
            </h2>
            <p className={styles.lead}>Everything Aidra knows about you belongs to you. Aidra never trains AI on it.</p>
            <AccountActions />
          </section>
        </main>
      </div>
    </SyncProvider>
  );
}
