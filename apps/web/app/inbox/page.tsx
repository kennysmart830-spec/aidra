import { redirect } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { ConnectGmail } from "@/components/ConnectGmail";
import { InboxView } from "@/components/InboxView";
import { gmailAccount } from "@/lib/gmail";
import { getProfile } from "@/lib/profile";
import { currentSession } from "@/lib/session";

export const dynamic = "force-dynamic";
export const metadata = { title: "Inbox · Aidra" };

export default async function InboxPage() {
  const session = await currentSession();
  if (!session) redirect("/sign-in");
  const [profile, gmail] = await Promise.all([getProfile(session.user.id), gmailAccount(session.user.id).catch(() => null)]);
  return (
    <AppShell active="inbox" signedIn title="Inbox" assistantName={profile?.assistantName ?? "Aidra"}>
      {gmail ? <InboxView /> : <ConnectGmail />}
    </AppShell>
  );
}
