import { router } from "expo-router";
import type { BottomTabBarProps } from "expo-router/tabs";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { colors, font, minTouchTarget } from "../theme";
import { InboxIcon, MicIcon, TasksIcon, TodayIcon, YouIcon } from "./Icons";

const ICONS: Record<string, typeof TodayIcon> = {
  index: TodayIcon,
  inbox: InboxIcon,
  tasks: TasksIcon,
  you: YouIcon,
};

const LABELS: Record<string, string> = {
  index: "Today",
  inbox: "Inbox",
  tasks: "Tasks",
  you: "You",
};

/** Four tabs with the mic in the centre, as designed on the canvas. */
export function TabBar({ state, navigateToTab, insets }: BottomTabBarProps) {

  const tab = (routeName: string) => {
    const index = state.routes.findIndex((r) => r.name === routeName);
    const route = state.routes[index];
    if (!route) return null;
    const focused = state.index === index;
    const color = focused ? colors.evergreen : colors.inkMuted;
    const Icon = ICONS[routeName] ?? TodayIcon;
    const label = LABELS[routeName] ?? routeName;
    return (
      <Pressable
        key={route.key}
        accessibilityRole="tab"
        accessibilityState={{ selected: focused }}
        accessibilityLabel={label}
        onPress={() => {
          if (!focused) navigateToTab(route.key);
        }}
        style={styles.tab}
      >
        <Icon color={color} />
        <Text style={[styles.label, { color, fontFamily: focused ? font.semibold : font.medium }]}>{label}</Text>
      </Pressable>
    );
  };

  return (
    <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 12) }]}>
      {tab("index")}
      {tab("inbox")}
      <View style={styles.micSlot}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Talk to Aidra"
          onPress={() => router.push("/talk")}
          style={({ pressed }) => [styles.mic, pressed && { backgroundColor: colors.evergreenPressed }]}
        >
          <MicIcon color="#FFFFFF" />
        </Pressable>
      </View>
      {tab("tasks")}
      {tab("you")}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.card,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: 8,
    paddingHorizontal: 12,
  },
  tab: {
    flex: 1,
    minHeight: minTouchTarget,
    alignItems: "center",
    justifyContent: "center",
    gap: 3,
  },
  label: {
    fontSize: 11,
  },
  micSlot: {
    flex: 1,
    alignItems: "center",
  },
  mic: {
    width: 60,
    height: 60,
    marginTop: -26,
    borderRadius: 30,
    backgroundColor: colors.evergreen,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 6,
    borderColor: colors.paper,
  },
});
