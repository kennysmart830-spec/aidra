import { demo, localHour } from "@aidra/core";
import { useMemo, useState } from "react";
import { AccessibilityInfo, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { CheckIcon, PhoneIcon, PlayIcon } from "../../components/Icons";
import { authClient } from "../../lib/auth";
import { useSync } from "../../lib/sync";
import { colors, font, minTouchTarget, radii } from "../../theme";

const { demoNeedsYou, demoTimeline, demoUser } = demo;

function greeting(now: Date): string {
  const hour = localHour(now, demoUser.timeZone);
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

function longDate(now: Date): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: demoUser.timeZone,
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(now);
}

export default function TodayScreen() {
  const { data: session } = authClient.useSession();
  const { status, events, send } = useSync();
  const [handledHere, setHandledHere] = useState<string[]>([]);
  const now = new Date();
  const firstName = session?.user.name?.split(" ")[0] || demoUser.name;

  // A card handled on any of the user's devices disappears here too.
  const handledElsewhere = useMemo(
    () => new Set(events.filter((e) => e.entity === "needs_you" && e.op === "delete").map((e) => e.entityId)),
    [events],
  );
  const needs = demoNeedsYou.filter((n) => !handledHere.includes(n.id) && !handledElsewhere.has(n.id));

  const resolve = (id: string, title: string, approved: boolean) => {
    setHandledHere((current) => [...current, id]);
    AccessibilityInfo.announceForAccessibility(approved ? `Done: ${title}` : `Saved for later: ${title}`);
    if (status !== "off") {
      void send({ entity: "needs_you", entityId: id, op: "delete", data: { outcome: approved ? "approved" : "later" } });
    }
  };

  return (
    <SafeAreaView style={styles.screen} edges={["top"]}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.demo}>Demo mode: sample data until you connect your calendar and email.</Text>

        <View style={styles.header}>
          <View style={styles.headerText}>
            <Text style={styles.date}>{longDate(now)}</Text>
            <Text accessibilityRole="header" style={styles.greeting}>
              {greeting(now)}, {firstName}
            </Text>
            <Text style={styles.summary}>
              {demoTimeline.length} on today ·{" "}
              {needs.length === 0 ? "nothing needs you" : needs.length === 1 ? "1 needs you" : `${needs.length} need you`}
            </Text>
          </View>
          <View style={styles.avatar} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <Text style={styles.avatarText}>{demoUser.name.slice(0, 1)}</Text>
          </View>
        </View>

        <View style={styles.brief}>
          <Pressable accessibilityRole="button" accessibilityLabel="Play morning brief" style={styles.play}>
            <PlayIcon color={colors.ink} />
          </Pressable>
          <View style={styles.briefText}>
            <Text style={styles.briefTitle}>Your morning brief</Text>
            <Text style={styles.briefLine}>1 min · meetings, 2 emails, rent due Friday</Text>
          </View>
        </View>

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
                <Text style={styles.needDetail}>{item.detail}</Text>
                <View style={styles.buttons}>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => resolve(item.id, item.title, true)}
                    style={({ pressed }) => [styles.primary, pressed && { backgroundColor: colors.evergreenPressed }]}
                  >
                    <Text style={styles.primaryText}>{item.approveLabel}</Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => resolve(item.id, item.title, false)}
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
          <View style={styles.timeline}>
            {demoTimeline.map((item, i) => (
              <View key={item.id} style={[styles.row, i < demoTimeline.length - 1 && styles.rowDivider]}>
                <Text style={[styles.time, item.highlight && { color: colors.evergreen }]}>{item.time}</Text>
                <View style={styles.rowText}>
                  <Text style={styles.rowTitle}>{item.title}</Text>
                  <Text style={styles.rowDetail}>{item.detail}</Text>
                </View>
                {item.highlight ? (
                  <Pressable accessibilityRole="button" accessibilityLabel={`Call: ${item.title}`} style={styles.call}>
                    <PhoneIcon color={colors.evergreen} />
                  </Pressable>
                ) : null}
              </View>
            ))}
          </View>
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
