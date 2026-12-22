import { demo, GOOGLE_CALENDAR_SCOPES, localHour, type TimelineRow } from "@aidra/core";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AccessibilityInfo,
  ActivityIndicator,
  Linking,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { CheckIcon, PhoneIcon, PlayIcon } from "../../components/Icons";
import { api, authClient } from "../../lib/auth";
import { useSync } from "../../lib/sync";
import { colors, font, minTouchTarget, radii } from "../../theme";

const { demoNeedsYou, demoTimeline, demoUser } = demo;

function greeting(now: Date, timeZone: string): string {
  const hour = localHour(now, timeZone);
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

function longDate(now: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-GB", { timeZone, weekday: "long", day: "numeric", month: "long" }).format(now);
}

interface Card {
  id: string;
  title: string;
  detail: string;
  approveLabel: string;
  secondaryLabel: string;
}

/** What the Today tab shows: the sample day, or the signed-in user's real day. */
type Day =
  | { kind: "sample" }
  | { kind: "loading" }
  | { kind: "connect"; cards: Card[] }
  | { kind: "live"; timeZone: string; rows: TimelineRow[]; cards: Card[] }
  | { kind: "error"; message: string };

const toCard = (n: { id: string; title: string; detail: string | null }): Card => ({
  id: n.id,
  title: n.title,
  detail: n.detail ?? "",
  approveLabel: "Yes, do it",
  secondaryLabel: "Not now",
});

/** Loads today's calendar and the open "Needs you" cards for a signed-in user. */
async function loadDay(): Promise<Day> {
  // The calendar first: loading today's calendar is what adds Aidra's new
  // suggestions (clashes, breaks) to "Needs you", so the cards come after it.
  const calendar = await api("/api/calendar/today");
  const needs = await api("/api/needs-you");
  const items = needs.ok ? ((await needs.json()) as { items: { id: string; title: string; detail: string | null }[] }).items : [];
  const cards = items.map(toCard);
  if (calendar.status === 409) return { kind: "connect", cards };
  if (!calendar.ok) {
    const body = (await calendar.json().catch(() => ({}))) as { error?: string };
    return { kind: "error", message: body.error ?? "Couldn\u2019t load your calendar. Pull down to try again." };
  }
  const view = (await calendar.json()) as { timeZone: string; rows: TimelineRow[] };
  return { kind: "live", timeZone: view.timeZone, rows: view.rows, cards };
}

export default function TodayScreen() {
  const { data: session, isPending } = authClient.useSession();
  const { status, events, send, deviceId } = useSync();
  const signedIn = Boolean(session);
  const [day, setDay] = useState<Day>({ kind: "sample" });
  const [refreshing, setRefreshing] = useState(false);
  const [handledHere, setHandledHere] = useState<string[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const now = new Date();
  const firstName = session?.user.name?.split(" ")[0] || demoUser.name;

  const reload = useCallback(async () => {
    try {
      setDay(await loadDay());
    } catch {
      setDay({ kind: "error", message: "No connection. Pull down to try again." });
    }
  }, []);

  useEffect(() => {
    if (isPending) return;
    if (!signedIn) {
      setDay({ kind: "sample" });
      return;
    }
    setDay({ kind: "loading" });
    void reload();
  }, [signedIn, isPending, reload]);

  // When any device changes the calendar or the cards, load the day again.
  const seen = useRef<number | null>(null);
  useEffect(() => {
    if (!signedIn) return;
    const latest = events.filter((e) => e.entity === "event" || e.entity === "needs_you").at(-1)?.seq ?? 0;
    if (seen.current === null) {
      seen.current = latest;
      return;
    }
    if (latest > seen.current) {
      seen.current = latest;
      void reload();
    }
  }, [events, signedIn, reload]);

  const onRefresh = async () => {
    setRefreshing(true);
    await reload();
    setRefreshing(false);
  };

  // A card handled on any of the user's devices disappears here too.
  const handledElsewhere = useMemo(
    () => new Set(events.filter((e) => e.entity === "needs_you" && e.op === "delete").map((e) => e.entityId)),
    [events],
  );
  const live = day.kind === "live" || day.kind === "connect";
  const allCards: Card[] = live ? day.cards : day.kind === "sample" ? demoNeedsYou : [];
  const needs = allCards.filter((n) => !handledHere.includes(n.id) && !handledElsewhere.has(n.id));
  const rows: TimelineRow[] =
    day.kind === "live" ? day.rows : day.kind === "sample" ? demoTimeline : [];
  const timeZone = day.kind === "live" ? day.timeZone : demoUser.timeZone;

  const resolve = async (card: Card, approved: boolean) => {
    setMessage(null);
    if (!live) {
      setHandledHere((current) => [...current, card.id]);
      AccessibilityInfo.announceForAccessibility(approved ? `Done: ${card.title}` : `Saved for later: ${card.title}`);
      if (status !== "off")
        void send({ entity: "needs_you", entityId: card.id, op: "delete", data: { outcome: approved ? "approved" : "later" } });
      return;
    }
    setBusyId(card.id);
    try {
      const res = await api(`/api/needs-you/${card.id}`, {
        method: "POST",
        headers: { "content-type": "application/json", ...(deviceId ? { "x-aidra-device": deviceId } : {}) },
        body: JSON.stringify({ decision: approved ? "approve" : "decline" }),
      });
      const body = (await res.json().catch(() => ({}))) as { summary?: string; error?: string };
      if (!res.ok) {
        setMessage({ kind: "error", text: body.error ?? "That didn\u2019t work. Please try again." });
        if (res.status === 404) setHandledHere((h) => [...h, card.id]);
        return;
      }
      setHandledHere((h) => [...h, card.id]);
      const text = approved ? `Done. ${body.summary ?? ""}`.trim() : "Okay, I\u2019ve left it as it is.";
      setMessage({ kind: "ok", text });
      AccessibilityInfo.announceForAccessibility(text);
      void reload();
    } catch {
      setMessage({ kind: "error", text: "No connection. Please try again." });
    } finally {
      setBusyId(null);
    }
  };

  const connectCalendar = async () => {
    setMessage(null);
    const result = await authClient.linkSocial({
      provider: "google",
      scopes: [...GOOGLE_CALENDAR_SCOPES],
      callbackURL: "/",
      additionalParams: { prompt: "consent" },
    });
    if (result.error) setMessage({ kind: "error", text: result.error.message ?? "Google didn\u2019t connect. Please try again." });
    else void reload();
  };

  const onToday = rows.filter((r) => !r.past).length;

  return (
    <SafeAreaView style={styles.screen} edges={["top"]}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={signedIn ? <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.evergreen} /> : undefined}
      >
        {day.kind === "sample" ? (
          <Text style={styles.demo}>Sample day: sign in on the You tab to see your own.</Text>
        ) : null}

        <View style={styles.header}>
          <View style={styles.headerText}>
            <Text style={styles.date}>{longDate(now, timeZone)}</Text>
            <Text accessibilityRole="header" style={styles.greeting}>
              {greeting(now, timeZone)}, {firstName}
            </Text>
            <Text style={styles.summary}>
              {day.kind === "live" || day.kind === "sample" ? `${onToday} still to come today · ` : ""}
              {needs.length === 0 ? "nothing needs you" : needs.length === 1 ? "1 needs you" : `${needs.length} need you`}
            </Text>
          </View>
          <View style={styles.avatar} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <Text style={styles.avatarText}>{firstName.slice(0, 1)}</Text>
          </View>
        </View>

        {day.kind === "sample" ? (
          <View style={styles.brief}>
            <Pressable accessibilityRole="button" accessibilityLabel="Play morning brief" style={styles.play}>
              <PlayIcon color={colors.ink} />
            </Pressable>
            <View style={styles.briefText}>
              <Text style={styles.briefTitle}>Your morning brief</Text>
              <Text style={styles.briefLine}>1 min · meetings, 2 emails, rent due Friday</Text>
            </View>
          </View>
        ) : null}

        {message ? (
          <Text
            accessibilityLiveRegion="polite"
            style={[styles.message, message.kind === "error" && { color: colors.needsYouText }]}
          >
            {message.text}
          </Text>
        ) : null}

        <View style={styles.section}>
          <Text style={[styles.sectionLabel, { color: colors.needsYouText }]}>Needs you</Text>
          {needs.length === 0 ? (
            <View style={styles.clear}>
              <CheckIcon color={colors.evergreen} />
              <Text style={styles.clearText}>All clear. Aidra has the rest.</Text>
            </View>
          ) : (
            needs.map((item) => (
              <View key={item.id} style={styles.needCard}>
                <Text style={styles.needTitle}>{item.title}</Text>
                {item.detail ? <Text style={styles.needDetail}>{item.detail}</Text> : null}
                <View style={styles.buttons}>
                  <Pressable
                    accessibilityRole="button"
                    disabled={busyId === item.id}
                    onPress={() => void resolve(item, true)}
                    style={({ pressed }) => [styles.primary, pressed && { backgroundColor: colors.evergreenPressed }]}
                  >
                    <Text style={styles.primaryText}>{busyId === item.id ? "One moment\u2026" : item.approveLabel}</Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    disabled={busyId === item.id}
                    onPress={() => void resolve(item, false)}
                    style={styles.secondary}
                  >
                    <Text style={styles.secondaryText}>{item.secondaryLabel}</Text>
                  </Pressable>
                </View>
              </View>
            ))
          )}
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionLabel}>Today</Text>
          {day.kind === "loading" ? (
            <View style={styles.clear}>
              <ActivityIndicator color={colors.evergreen} />
              <Text style={styles.clearText}>Loading your day\u2026</Text>
            </View>
          ) : day.kind === "connect" ? (
            <View style={styles.connect}>
              <Text style={styles.needTitle}>Connect your Google Calendar</Text>
              <Text style={styles.needDetail}>
                Aidra shows your real day here, spots clashes and asks before changing anything that involves other
                people.
              </Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => void connectCalendar()}
                style={({ pressed }) => [styles.primary, styles.connectButton, pressed && { backgroundColor: colors.evergreenPressed }]}
              >
                <Text style={styles.primaryText}>Connect Google Calendar</Text>
              </Pressable>
            </View>
          ) : day.kind === "error" ? (
            <View style={styles.clear}>
              <Text style={styles.clearText}>{day.message}</Text>
            </View>
          ) : rows.length === 0 ? (
            <View style={styles.clear}>
              <CheckIcon color={colors.evergreen} />
              <Text style={styles.clearText}>Nothing in your calendar today.</Text>
            </View>
          ) : (
            <View style={styles.timeline}>
              {rows.map((item, i) => (
                <View
                  key={item.id}
                  style={[styles.row, i < rows.length - 1 && styles.rowDivider, item.past && styles.past]}
                  accessibilityLabel={`${item.time}, ${item.title}, ${item.detail}${item.past ? ", over" : item.highlight ? ", next" : ""}`}
                >
                  <Text style={[styles.time, item.highlight && { color: colors.evergreen }]}>{item.time}</Text>
                  <View style={styles.rowText}>
                    <Text style={styles.rowTitle}>{item.title}</Text>
                    <Text style={styles.rowDetail}>{item.detail}</Text>
                  </View>
                  {item.joinUrl ? (
                    <Pressable
                      accessibilityRole="link"
                      accessibilityLabel={`Join ${item.title}`}
                      onPress={() => void Linking.openURL(item.joinUrl!)}
                      style={styles.join}
                    >
                      <Text style={styles.joinText}>Join</Text>
                    </Pressable>
                  ) : day.kind === "sample" && item.highlight ? (
                    <Pressable accessibilityRole="button" accessibilityLabel={`Call: ${item.title}`} style={styles.call}>
                      <PhoneIcon color={colors.evergreen} />
                    </Pressable>
                  ) : null}
                </View>
              ))}
            </View>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.paper },
  content: { padding: 20, paddingBottom: 32, gap: 20 },
  demo: {
    alignSelf: "flex-start",
    fontFamily: font.regular,
    fontSize: 12,
    color: colors.inkMuted,
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radii.pill,
    paddingVertical: 5,
    paddingHorizontal: 12,
    overflow: "hidden",
  },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", gap: 12 },
  headerText: { flex: 1, gap: 4 },
  date: { fontFamily: font.medium, fontSize: 13, color: colors.inkMuted },
  greeting: { fontFamily: font.display, fontSize: 30, lineHeight: 35, color: colors.ink },
  summary: { fontFamily: font.regular, fontSize: 14, color: colors.inkSecondary },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "#E7E1D5",
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: { fontFamily: font.semibold, fontSize: 15, color: colors.inkSecondary },
  brief: {
    backgroundColor: colors.ink,
    borderRadius: 18,
    paddingVertical: 16,
    paddingHorizontal: 18,
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
  },
  play: {
    width: minTouchTarget,
    height: minTouchTarget,
    borderRadius: 22,
    backgroundColor: colors.brass,
    alignItems: "center",
    justifyContent: "center",
  },
  briefText: { flex: 1, gap: 2 },
  briefTitle: { fontFamily: font.semibold, fontSize: 15, color: colors.paper },
  briefLine: { fontFamily: font.regular, fontSize: 13, color: colors.onDarkMuted },
  section: { gap: 10 },
  sectionLabel: {
    fontFamily: font.semibold,
    fontSize: 12,
    letterSpacing: 0.7,
    textTransform: "uppercase",
    color: colors.inkMuted,
  },
  needCard: {
    backgroundColor: colors.needsYouBg,
    borderColor: colors.needsYouBorder,
    borderWidth: 1,
    borderRadius: radii.card,
    paddingVertical: 14,
    paddingHorizontal: 16,
    gap: 6,
  },
  needTitle: { fontFamily: font.semibold, fontSize: 15, color: colors.ink },
  needDetail: { fontFamily: font.regular, fontSize: 14, lineHeight: 20, color: colors.inkSecondary },
  buttons: { flexDirection: "row", gap: 8, marginTop: 4 },
  primary: {
    height: minTouchTarget,
    paddingHorizontal: 18,
    borderRadius: 22,
    backgroundColor: colors.evergreen,
    justifyContent: "center",
  },
  primaryText: { fontFamily: font.semibold, fontSize: 14, color: "#FFFFFF" },
  secondary: {
    height: minTouchTarget,
    paddingHorizontal: 16,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.needsYouButtonBorder,
    backgroundColor: colors.card,
    justifyContent: "center",
  },
  secondaryText: { fontFamily: font.semibold, fontSize: 14, color: colors.ink },
  clear: {
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radii.card,
    padding: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  clearText: { fontFamily: font.regular, fontSize: 15, color: colors.inkBody },
  timeline: {
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radii.card,
  },
  row: { flexDirection: "row", alignItems: "center", paddingVertical: 14, paddingHorizontal: 16, gap: 14 },
  rowDivider: { borderBottomWidth: 1, borderBottomColor: colors.divider },
  time: { width: 48, fontFamily: font.semibold, fontSize: 14, color: colors.inkSecondary },
  rowText: { flex: 1, gap: 2 },
  rowTitle: { fontFamily: font.semibold, fontSize: 15, color: colors.ink },
  rowDetail: { fontFamily: font.regular, fontSize: 13, color: colors.inkMuted },
  past: { opacity: 0.5 },
  message: { fontFamily: font.medium, fontSize: 14, color: colors.evergreen },
  connect: {
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radii.card,
    padding: 16,
    gap: 8,
  },
  connectButton: { alignSelf: "flex-start", alignItems: "center", marginTop: 4 },
  join: {
    minWidth: minTouchTarget,
    height: minTouchTarget,
    paddingHorizontal: 14,
    borderRadius: 22,
    backgroundColor: colors.evergreen,
    alignItems: "center",
    justifyContent: "center",
  },
  joinText: { fontFamily: font.semibold, fontSize: 14, color: "#FFFFFF" },
  call: {
    width: minTouchTarget,
    height: minTouchTarget,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    alignItems: "center",
    justifyContent: "center",
  },
});
