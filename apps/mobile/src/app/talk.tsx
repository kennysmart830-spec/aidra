import { demoReply, extractPlan, type ChatMessageData, type PlanStep } from "@aidra/core";
import * as Crypto from "expo-crypto";
import { router } from "expo-router";
import * as SecureStore from "expo-secure-store";
import * as Speech from "expo-speech";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  AccessibilityInfo,
  ActivityIndicator,
  Animated,
  Easing,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
  type ScrollViewInstance,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { CloseIcon } from "../components/Icons";
import { api } from "../lib/auth";
import { useSync } from "../lib/sync";
import { colors, font, minTouchTarget, radii } from "../theme";

interface Shown {
  id: string;
  role: "user" | "assistant";
  text: string;
  plan?: PlanStep[];
}

const CONVERSATION_KEY = "aidra.conversation";
const READ_ALOUD_KEY = "aidra.readAloud";

const STATUS_LABEL: Record<PlanStep["status"], string> = {
  done: "Done",
  needs_you: "Needs you",
  waiting: "Waiting for a connection",
};

function PlanCard({ steps }: { steps: PlanStep[] }) {
  return (
    <View style={styles.plan}>
      <Text style={styles.planLabel}>Aidra’s plan</Text>
      {steps.map((step, i) => (
        <View key={i} style={styles.planStep}>
          <View
            style={[
              styles.dot,
              step.status === "done" && { backgroundColor: colors.evergreen, borderColor: colors.evergreen },
              step.status === "needs_you" && { borderColor: colors.brass },
            ]}
          />
          <View style={{ flex: 1, gap: 1 }}>
            <Text style={styles.planTitle}>{step.title}</Text>
            <Text style={styles.planMeta}>
              {STATUS_LABEL[step.status]}
              {step.detail ? ` · ${step.detail}` : ""}
            </Text>
          </View>
        </View>
      ))}
    </View>
  );
}

/**
 * Talk to Aidra on the phone. Typing works now; speaking needs a development
 * build (next step). Replies are saved to the same conversation as the user's
 * other devices, and can be read aloud with the phone's voice.
 */
export default function TalkScreen() {
  const { status, deviceId, events } = useSync();
  const signedIn = status !== "off";
  const [text, setText] = useState("");
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [pending, setPending] = useState<Shown[]>([]);
  const [local, setLocal] = useState<Shown[]>([]);
  const [busy, setBusy] = useState(false);
  const [readAloud, setReadAloud] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scroll = useRef<ScrollViewInstance>(null);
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
      void Speech.stop();
    };
  }, [breathe]);

  useEffect(() => {
    SecureStore.getItemAsync(READ_ALOUD_KEY)
      .then((v) => setReadAloud(v === "1"))
      .catch(() => {});
  }, []);

  const synced = useMemo(() => {
    const byId = new Map<string, { seq: number; data: ChatMessageData }>();
    for (const e of events) {
      if (e.entity === "message" && e.op === "upsert") byId.set(e.entityId, { seq: e.seq, data: e.data as ChatMessageData });
    }
    return [...byId.entries()].sort((a, b) => a[1].seq - b[1].seq);
  }, [events]);

  // Continue the conversation this phone used last, else the newest one on any device.
  useEffect(() => {
    if (!signedIn || conversationId) return;
    void (async () => {
      const stored = await SecureStore.getItemAsync(CONVERSATION_KEY).catch(() => null);
      const id = stored ?? synced.at(-1)?.[1].data.conversationId ?? Crypto.randomUUID();
      await SecureStore.setItemAsync(CONVERSATION_KEY, id).catch(() => {});
      setConversationId(id);
    })();
  }, [signedIn, conversationId, synced]);

  const shown: Shown[] = useMemo(() => {
    if (!signedIn) return local;
    const saved = synced
      .filter(([, v]) => v.data.conversationId === conversationId)
      .map(([id, v]) => ({ id, role: v.data.role, text: v.data.text, plan: v.data.plan }));
    const savedIds = new Set(saved.map((m) => m.id));
    return [...saved, ...pending.filter((p) => !savedIds.has(p.id))];
  }, [signedIn, local, synced, conversationId, pending]);

  const scale = breathe.interpolate({ inputRange: [0, 1], outputRange: [0.94, 1.04] });

  function say(reply: string) {
    if (!readAloud) return;
    void Speech.stop();
    Speech.speak(reply);
  }

  async function toggleReadAloud(next: boolean) {
    setReadAloud(next);
    if (!next) void Speech.stop();
    await SecureStore.setItemAsync(READ_ALOUD_KEY, next ? "1" : "0").catch(() => {});
  }

  async function newConversation() {
    const id = Crypto.randomUUID();
    await SecureStore.setItemAsync(CONVERSATION_KEY, id).catch(() => {});
    setConversationId(id);
    setPending([]);
  }

  async function send() {
    const value = text.trim();
    if (!value || busy) return;
    setText("");
    setError(null);

    if (!signedIn) {
      const { text: replyText, plan } = extractPlan(demoReply(value));
      const stamp = Date.now();
      setLocal((m) => [
        ...m,
        { id: `u-${stamp}`, role: "user", text: value },
        { id: `a-${stamp}`, role: "assistant", text: replyText, plan },
      ]);
      say(replyText);
      return;
    }
    if (!conversationId) return;

    setBusy(true);
    const messageId = Crypto.randomUUID();
    setPending((p) => [...p, { id: messageId, role: "user", text: value }]);
    try {
      const res = await api("/api/assistant?stream=0", {
        method: "POST",
        headers: { "content-type": "application/json", ...(deviceId ? { "x-aidra-device": deviceId } : {}) },
        body: JSON.stringify({ conversationId, text: value, messageId }),
      });
      const body = (await res.json()) as
        | { assistantMessageId: string; message: ChatMessageData }
        | { error: string };
      if (!res.ok || "error" in body) throw new Error("error" in body ? body.error : "Something went wrong.");
      setPending((p) => [
        ...p,
        { id: body.assistantMessageId, role: "assistant", text: body.message.text, plan: body.message.plan },
      ]);
      say(body.message.text);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <SafeAreaView style={styles.screen}>
      <KeyboardAvoidingView style={styles.body} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <View style={styles.top}>
          <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={() => router.back()} style={styles.close}>
            <CloseIcon color={colors.ink} />
          </Pressable>
          <View style={styles.topRight}>
            <Text style={styles.toggleLabel}>Read aloud</Text>
            <Switch
              accessibilityLabel="Read replies aloud"
              value={readAloud}
              onValueChange={toggleReadAloud}
              trackColor={{ true: colors.evergreen, false: colors.borderStrong }}
            />
            {signedIn ? (
              <Pressable accessibilityRole="button" onPress={newConversation} style={styles.newButton}>
                <Text style={styles.newText}>New</Text>
              </Pressable>
            ) : null}
          </View>
        </View>

        <ScrollView
          ref={scroll}
          style={{ flex: 1 }}
          contentContainerStyle={styles.messages}
          onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: true })}
        >
          {shown.length === 0 ? (
            <View style={styles.welcome} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
              <Animated.View style={[styles.orb, { transform: [{ scale }] }]}>
                <Text style={styles.orbLetter}>a</Text>
              </Animated.View>
              <Text style={styles.prompt}>What do you need today?</Text>
            </View>
          ) : (
            shown.map((m) => (
              <View key={m.id} style={m.role === "user" ? styles.fromUser : styles.fromAidra}>
                <Text style={styles.messageText}>{m.text}</Text>
                {m.plan && m.plan.length > 0 ? <PlanCard steps={m.plan} /> : null}
              </View>
            ))
          )}
          {busy ? <ActivityIndicator color={colors.evergreen} style={{ alignSelf: "flex-start" }} /> : null}
        </ScrollView>

        {error ? <Text style={styles.error}>{error}</Text> : null}

        <View style={styles.composer}>
          <TextInput
            accessibilityLabel="Type to Aidra"
            placeholder="Type here…"
            placeholderTextColor={colors.inkMuted}
            value={text}
            onChangeText={setText}
            onSubmitEditing={send}
            returnKeyType="send"
            maxLength={4000}
            style={styles.input}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Send to Aidra"
            onPress={send}
            disabled={busy}
            style={[styles.send, busy && { opacity: 0.6 }]}
          >
            <Text style={styles.sendText}>Send</Text>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.paper },
  body: { flex: 1, padding: 20, gap: 12 },
  top: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  topRight: { flexDirection: "row", alignItems: "center", gap: 8 },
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
  toggleLabel: { fontFamily: font.medium, fontSize: 13, color: colors.inkSecondary },
  newButton: {
    height: 36,
    paddingHorizontal: 14,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    justifyContent: "center",
    marginLeft: 4,
  },
  newText: { fontFamily: font.semibold, fontSize: 13, color: colors.ink },
  messages: { gap: 12, paddingVertical: 8, flexGrow: 1 },
  welcome: { flex: 1, alignItems: "center", justifyContent: "center", gap: 28, paddingVertical: 40 },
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
  fromUser: {
    alignSelf: "flex-end",
    maxWidth: "85%",
    backgroundColor: colors.card,
    borderRadius: 16,
    borderBottomRightRadius: 4,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  fromAidra: {
    alignSelf: "flex-start",
    maxWidth: "92%",
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 16,
    borderBottomLeftRadius: 4,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  messageText: { fontFamily: font.regular, fontSize: 15, lineHeight: 22, color: colors.inkBody },
  plan: { marginTop: 10, padding: 10, borderRadius: 12, backgroundColor: colors.paper, gap: 8 },
  planLabel: {
    fontFamily: font.semibold,
    fontSize: 11,
    letterSpacing: 0.6,
    textTransform: "uppercase",
    color: colors.inkMuted,
  },
  planStep: { flexDirection: "row", gap: 10, alignItems: "flex-start" },
  dot: { width: 12, height: 12, marginTop: 4, borderRadius: 6, borderWidth: 2, borderColor: colors.borderStrong },
  planTitle: { fontFamily: font.semibold, fontSize: 14, color: colors.ink },
  planMeta: { fontFamily: font.regular, fontSize: 12, color: colors.inkMuted },
  error: { fontFamily: font.regular, fontSize: 14, color: colors.urgent },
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
