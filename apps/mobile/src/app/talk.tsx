import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import {
  AccessibilityInfo,
  Animated,
  Easing,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { CloseIcon } from "../components/Icons";
import { colors, font, minTouchTarget, radii } from "../theme";

const DEMO_REPLY =
  "I\u2019m in demo mode for now. Once my AI brain is connected, I\u2019ll plan this and show you the steps before I act.";

/** Talk to Aidra. Voice input arrives in step 0.6; typing works now. */
export default function TalkScreen() {
  const [text, setText] = useState("");
  const [said, setSaid] = useState<string | null>(null);
  const breathe = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    let loop: Animated.CompositeAnimation | null = null;
    const start = () => {
      loop = Animated.loop(
        Animated.sequence([
          Animated.timing(breathe, { toValue: 1, duration: 2400, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
          Animated.timing(breathe, { toValue: 0, duration: 2400, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        ]),
      );
      loop.start();
    };
    const stop = () => {
      loop?.stop();
      breathe.setValue(0.5);
    };
    AccessibilityInfo.isReduceMotionEnabled().then((reduced) => (reduced ? stop() : start()));
    const sub = AccessibilityInfo.addEventListener("reduceMotionChanged", (reduced) => (reduced ? stop() : start()));
    return () => {
      loop?.stop();
      sub.remove();
    };
  }, [breathe]);

  const scale = breathe.interpolate({ inputRange: [0, 1], outputRange: [0.94, 1.04] });

  const send = () => {
    const value = text.trim();
    if (!value) return;
    setSaid(value);
    setText("");
  };

  return (
    <SafeAreaView style={styles.screen}>
      <KeyboardAvoidingView style={styles.body} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <View style={styles.top}>
          <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={() => router.back()} style={styles.close}>
            <CloseIcon color={colors.ink} />
          </Pressable>
          <Text style={styles.status}>{said ? "Aidra" : "Ready"}</Text>
          <View style={{ width: minTouchTarget }} />
        </View>

        <View style={styles.orbWrap} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Animated.View style={[styles.orb, { transform: [{ scale }] }]}>
            <Text style={styles.orbLetter}>a</Text>
          </Animated.View>
        </View>

        {said ? (
          <View style={styles.exchange}>
            <Text style={styles.quote}>{"\u201c"}{said}{"\u201d"}</Text>
            <View style={styles.reply}>
              <Text style={styles.replyText}>{DEMO_REPLY}</Text>
            </View>
          </View>
        ) : (
          <Text style={styles.prompt}>What do you need today?</Text>
        )}

        <View style={{ flex: 1 }} />

        <View style={styles.composer}>
          <TextInput
            accessibilityLabel="Type to Aidra"
            placeholder="Type here…"
            placeholderTextColor={colors.inkMuted}
            value={text}
            onChangeText={setText}
            onSubmitEditing={send}
            returnKeyType="send"
            style={styles.input}
          />
          <Pressable accessibilityRole="button" accessibilityLabel="Send to Aidra" onPress={send} style={styles.send}>
            <Text style={styles.sendText}>Send</Text>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.paper },
  body: { flex: 1, padding: 20, gap: 20 },
  top: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  close: {
    width: minTouchTarget,
    height: minTouchTarget,
    borderRadius: 22,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  status: { fontFamily: font.semibold, fontSize: 14, color: colors.evergreen },
  orbWrap: { alignItems: "center", paddingVertical: 24 },
  orb: {
    width: 104,
    height: 104,
    borderRadius: 52,
    backgroundColor: colors.evergreen,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 14,
    borderColor: "rgba(30,91,74,0.18)",
  },
  orbLetter: { fontFamily: font.display, fontSize: 40, color: colors.paper },
  prompt: { fontFamily: font.display, fontSize: 24, textAlign: "center", color: colors.ink },
  exchange: { gap: 16 },
  quote: { fontFamily: font.display, fontSize: 21, lineHeight: 29, textAlign: "center", color: colors.ink },
  reply: {
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radii.card,
    padding: 16,
  },
  replyText: { fontFamily: font.regular, fontSize: 15, lineHeight: 22, color: colors.inkBody },
  composer: { flexDirection: "row", gap: 10, alignItems: "center" },
  input: {
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: 0,
    minWidth: 0,
    height: 52,
    paddingHorizontal: 18,
    borderRadius: 26,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.card,
    fontFamily: font.regular,
    fontSize: 15,
    color: colors.ink,
  },
  send: {
    flexShrink: 0,
    height: 52,
    paddingHorizontal: 20,
    borderRadius: 26,
    backgroundColor: colors.evergreen,
    justifyContent: "center",
  },
  sendText: { fontFamily: font.semibold, fontSize: 15, color: "#FFFFFF" },
});
