import { redirect } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { TasksView } from "@/components/TasksView";
import { getProfile } from "@/lib/profile";
import { currentSession } from "@/lib/session";

export const dynamic = "force-dynamic";
export const metadata = { title: "Tasks · Aidra" };

export default async function TasksPage() {
  const session = await currentSession();
  if (!session) redirect("/sign-in");
  const profile = await getProfile(session.user.id);
  return (
    <AppShell active="tasks" signedIn title="Tasks" assistantName={profile?.assistantName ?? "Aidra"}>
      <TasksView timeZone={profile?.timeZone ?? "UTC"} />
    </AppShell>
  );
}
