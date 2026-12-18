import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Switch, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { api, authClient } from "../../lib/auth";
import { useSync } from "../../lib/sync";
import { colors, font, minTouchTarget, radii } from "../../theme";

interface Device {
  id: string;
  name: string;
  platform: "ios" | "android" | "web";
  quiet: boolean;
  lastSeenAt: string;
  current: boolean;
  main: boolean;
  mainChosen: boolean;
}

function lastSeen(iso: string): string {
  const minutes = Math.round((Date.now() - new Date(iso).getTime()) / 60_000);
  if (minutes < 2) return "Active now";
  if (minutes < 60) return `Active ${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `Active ${hours} h ago`;
  return `Active ${Math.round(hours / 24)} days ago`;
}

export default function YouScreen() {
  const { data: session, isPending } = authClient.useSession();
  const { status, deviceId } = useSync();
  const [devices, setDevices] = useState<Device[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await api("/api/devices");
    if (res.ok) setDevices(((await res.json()) as { devices: Device[] }).devices);
    else setError("Couldn’t load your devices.");
  }, []);

  useEffect(() => {
    if (session && deviceId) void load();
  }, [session, deviceId, load]);

  async function signIn() {
    setError(null);
    const result = await authClient.signIn.social({ provider: "google", callbackURL: "/you" });
    if (result.error) setError("Sign-in didn’t work. Google sign-in may not be switched on yet.");
  }

  async function setQuiet(device: Device, quiet: boolean) {
    setDevices((list) => list?.map((d) => (d.id === device.id ? { ...d, quiet } : d)) ?? null);
    const res = await api(`/api/devices/${device.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ quiet }),
    });
    if (!res.ok) void load();
  }

  async function makeMain(device: Device) {
    const res = await api(`/api/devices/${device.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ primary: true }),
    });
    if (res.ok) void load();
    else setError("Couldn’t change your main device.");
  }

  function signOutDevice(device: Device) {
    Alert.alert(`Sign out ${device.name}?`, "It will need to sign in again to use Aidra.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Sign out",
        style: "destructive",
        onPress: async () => {
          const res = await api(`/api/devices/${device.id}`, { method: "DELETE" });
          if (!res.ok) return setError("Couldn’t sign that device out.");
          if (device.current) await authClient.signOut();
          else setDevices((list) => list?.filter((d) => d.id !== device.id) ?? null);
        },
      },
    ]);
  }

  function deleteAccount() {
    Alert.alert(
      "Delete your account?",
      "This permanently deletes your Aidra account and everything stored for it.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            const res = await api("/api/account", {
              method: "DELETE",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ confirm: "DELETE" }),
            });
            if (!res.ok) return setError("Couldn’t delete your account.");
            await authClient.signOut();
          },
        },
      ],
    );
  }

  if (isPending) {
    return (
      <SafeAreaView style={[styles.screen, styles.center]}>
        <ActivityIndicator color={colors.evergreen} />
      </SafeAreaView>
    );
  }

  if (!session) {
    return (
      <SafeAreaView style={styles.screen} edges={["top"]}>
        <View style={styles.signedOut}>
          <Text accessibilityRole="header" style={styles.title}>
            You
          </Text>
          <Text style={styles.lead}>
            Sign in once and Aidra stays in step on every phone and computer you use.
          </Text>
          <Pressable accessibilityRole="button" onPress={signIn} style={styles.primary}>
            <Text style={styles.primaryText}>Continue with Google</Text>
          </Pressable>
          {error ? <Text style={styles.error}>{error}</Text> : null}
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.screen} edges={["top"]}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.headerRow}>
          <Text accessibilityRole="header" style={styles.title}>
            You
          </Text>
          <Text style={[styles.status, status === "live" && { color: colors.evergreen }]}>
            {status === "live" ? "In sync" : status === "offline" ? "Offline" : "Connecting…"}
          </Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>{session.user.name || "Your profile"}</Text>
          <Text style={styles.meta}>{session.user.email}</Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Your devices</Text>
          <Text style={styles.lead}>
            Your main device is Aidra’s headquarters: calls, alarms and texts from your number happen there. A quiet
            device shows updates without making a sound.
          </Text>
          {devices === null ? (
            <ActivityIndicator color={colors.evergreen} />
          ) : (
            devices.map((device) => (
              <View key={device.id} style={styles.device}>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={styles.deviceName}>
                    {device.name}
                    {device.current ? "  ·  This phone" : ""}
                  </Text>
                  {device.main ? <Text style={styles.mainBadge}>Main device</Text> : null}
                  <Text style={styles.meta}>{lastSeen(device.lastSeenAt)}</Text>
                </View>
                {!device.main || !device.mainChosen ? (
                  <Pressable accessibilityRole="button" onPress={() => makeMain(device)} style={styles.linkButton}>
                    <Text style={styles.linkText}>{device.main ? "Keep as main" : "Make main"}</Text>
                  </Pressable>
                ) : null}
                <View style={styles.quiet}>
                  <Text style={styles.meta}>Quiet</Text>
                  <Switch
                    accessibilityLabel={`Quiet: ${device.name}`}
                    value={device.quiet}
                    onValueChange={(v) => setQuiet(device, v)}
                    trackColor={{ true: colors.evergreen, false: colors.borderStrong }}
                  />
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Sign out ${device.name}`}
                  onPress={() => signOutDevice(device)}
                  style={styles.secondary}
                >
                  <Text style={styles.secondaryText}>Sign out</Text>
                </Pressable>
              </View>
            ))
          )}
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Your data</Text>
          <Text style={styles.lead}>
            Download everything Aidra stores about you from the You page on the web app.
          </Text>
          <Pressable accessibilityRole="button" onPress={() => authClient.signOut()} style={styles.secondaryWide}>
            <Text style={styles.secondaryText}>Sign out of this phone</Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={deleteAccount} style={styles.dangerWide}>
            <Text style={styles.dangerText}>Delete my account</Text>
          </Pressable>
        </View>
        {error ? <Text style={styles.error}>{error}</Text> : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.paper },
  center: { alignItems: "center", justifyContent: "center" },
  content: { padding: 20, paddingBottom: 32, gap: 16 },
  signedOut: { padding: 20, paddingTop: 24, gap: 14 },
  headerRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "baseline" },
  title: { fontFamily: font.display, fontSize: 30, color: colors.ink },
  status: { fontFamily: font.medium, fontSize: 13, color: colors.inkMuted },
  lead: { fontFamily: font.regular, fontSize: 15, lineHeight: 22, color: colors.inkSecondary },
  card: {
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 18,
    padding: 16,
    gap: 10,
  },
  cardTitle: { fontFamily: font.semibold, fontSize: 17, color: colors.ink },
  meta: { fontFamily: font.regular, fontSize: 13, color: colors.inkMuted },
  device: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 10,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
  },
  deviceName: { fontFamily: font.semibold, fontSize: 15, color: colors.ink },
  quiet: { flexDirection: "row", alignItems: "center", gap: 6 },
  mainBadge: {
    alignSelf: "flex-start",
    marginTop: 2,
    fontFamily: font.semibold,
    fontSize: 12,
    color: "#6B4600",
    backgroundColor: colors.needsYouBg,
    borderColor: colors.needsYouBorder,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 1,
    overflow: "hidden",
  },
  linkButton: { minHeight: minTouchTarget, justifyContent: "center", paddingHorizontal: 4 },
  linkText: { fontFamily: font.semibold, fontSize: 14, color: colors.evergreen },
  primary: {
    height: 52,
    borderRadius: 26,
    backgroundColor: colors.evergreen,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryText: { fontFamily: font.semibold, fontSize: 16, color: "#FFFFFF" },
  secondary: {
    height: minTouchTarget,
    paddingHorizontal: 14,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    justifyContent: "center",
  },
  secondaryWide: {
    height: minTouchTarget,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    alignItems: "center",
    justifyContent: "center",
  },
  secondaryText: { fontFamily: font.semibold, fontSize: 14, color: colors.ink },
  dangerWide: {
    height: minTouchTarget,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: "#E7B4AE",
    alignItems: "center",
    justifyContent: "center",
  },
  dangerText: { fontFamily: font.semibold, fontSize: 14, color: colors.urgent },
  error: { fontFamily: font.regular, fontSize: 14, color: colors.urgent },
});
