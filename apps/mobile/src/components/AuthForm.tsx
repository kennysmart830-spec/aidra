import { useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { authClient } from "../lib/auth";
import { colors, font, minTouchTarget } from "../theme";
import { Logo } from "./Logo";

type Mode = "sign-in" | "create";
const PHONE = /^\+?\d{7,15}$/;

function Field(props: {
  label: string;
  value: string;
  onChangeText: (v: string) => void;
  secure?: boolean;
  keyboardType?: "default" | "email-address" | "phone-pad";
  autoComplete?: "name" | "email" | "tel" | "password" | "new-password";
  placeholder?: string;
  hint?: string;
}) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{props.label}</Text>
      <TextInput
        accessibilityLabel={props.label}
        value={props.value}
        onChangeText={props.onChangeText}
        secureTextEntry={props.secure}
        keyboardType={props.keyboardType ?? "default"}
        autoCapitalize={props.keyboardType === "email-address" || props.secure ? "none" : "words"}
        autoComplete={props.autoComplete}
        placeholder={props.placeholder}
        placeholderTextColor={colors.inkMuted}
        style={styles.input}
      />
      {props.hint ? <Text style={styles.hint}>{props.hint}</Text> : null}
    </View>
  );
}

/** Sign in or create an account on the phone: Google, or email and password. */
export function AuthForm() {
  const [mode, setMode] = useState<Mode>("sign-in");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");

  const switchTo = (m: Mode) => {
    setMode(m);
    setError(null);
  };

  async function google() {
    setError(null);
    const result = await authClient.signIn.social({ provider: "google", callbackURL: "/you" });
    if (result.error) setError("Google sign-in didn’t work. Please try again.");
  }

  async function submit() {
    setError(null);
    const cleanEmail = email.trim().toLowerCase();
    if (mode === "create") {
      const cleanPhone = phone.replace(/[\s().-]/g, "");
      if (name.trim().length < 2) return setError("Please enter your full name.");
      if (cleanPhone && !PHONE.test(cleanPhone)) return setError("Please enter a phone number with its country code.");
      if (password.length < 8) return setError("Your password needs at least 8 characters.");
      if (password !== confirm) return setError("The two passwords don’t match.");
      setBusy(true);
      const result = await authClient.signUp.email({
        name: name.trim(),
        email: cleanEmail,
        password,
        phone: cleanPhone || undefined,
      });
      setBusy(false);
      if (result.error) {
        const exists = result.error.status === 422 || /exist/i.test(result.error.message ?? "");
        setError(exists ? "There’s already an account with that email. Sign in instead." : "We couldn’t create your account.");
      }
      return;
    }
    setBusy(true);
    const result = await authClient.signIn.email({ email: cleanEmail, password });
    setBusy(false);
    if (result.error) setError("That email and password don’t match. If you used Google, continue with Google.");
  }

  return (
    <View style={styles.wrap}>
      <View style={{ alignSelf: "center" }}>
        <Logo size={40} />
      </View>
      <View style={styles.tabs} accessibilityRole="tablist">
        {(["sign-in", "create"] as const).map((m) => (
          <Pressable
            key={m}
            accessibilityRole="tab"
            accessibilityState={{ selected: mode === m }}
            onPress={() => switchTo(m)}
            style={[styles.tab, mode === m && styles.tabActive]}
          >
            <Text style={[styles.tabText, mode === m && { color: colors.ink }]}>
              {m === "sign-in" ? "Sign in" : "Create account"}
            </Text>
          </Pressable>
        ))}
      </View>

      <Text accessibilityRole="header" style={styles.title}>
        {mode === "sign-in" ? "Welcome back" : "Create your account"}
      </Text>

      <Pressable accessibilityRole="button" onPress={google} style={styles.google}>
        <Text style={styles.googleText}>Continue with Google</Text>
      </Pressable>
      <Text style={styles.or}>or with email</Text>

      {mode === "create" ? <Field label="Full name" value={name} onChangeText={setName} autoComplete="name" /> : null}
      <Field label="Email" value={email} onChangeText={setEmail} keyboardType="email-address" autoComplete="email" />
      {mode === "create" ? (
        <Field
          label="Phone (optional)"
          value={phone}
          onChangeText={setPhone}
          keyboardType="phone-pad"
          autoComplete="tel"
          placeholder="+44 7700 900123"
        />
      ) : null}
      <Field
        label="Password"
        value={password}
        onChangeText={setPassword}
        secure
        autoComplete={mode === "create" ? "new-password" : "password"}
        hint={mode === "create" ? "At least 8 characters." : undefined}
      />
      {mode === "create" ? (
        <Field label="Confirm password" value={confirm} onChangeText={setConfirm} secure autoComplete="new-password" />
      ) : null}

      {error ? (
        <Text accessibilityRole="alert" style={styles.error}>
          {error}
        </Text>
      ) : null}

      <Pressable accessibilityRole="button" onPress={submit} disabled={busy} style={[styles.primary, busy && { opacity: 0.7 }]}>
        <Text style={styles.primaryText}>{busy ? "One moment…" : mode === "sign-in" ? "Sign in" : "Create account"}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 14 },
  tabs: { flexDirection: "row", gap: 4, padding: 4, borderRadius: 14, backgroundColor: colors.card, marginTop: 8 },
  tab: { flex: 1, height: 40, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  tabActive: { backgroundColor: colors.paper },
  tabText: { fontFamily: font.semibold, fontSize: 14, color: colors.inkSecondary },
  title: { fontFamily: font.display, fontSize: 28, color: colors.ink, marginTop: 4 },
  google: {
    height: 50,
    borderRadius: 25,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.card,
    alignItems: "center",
    justifyContent: "center",
  },
  googleText: { fontFamily: font.semibold, fontSize: 15, color: colors.ink },
  or: { fontFamily: font.regular, fontSize: 13, color: colors.inkMuted, textAlign: "center" },
  field: { gap: 6 },
  label: { fontFamily: font.semibold, fontSize: 14, color: colors.ink },
  input: {
    height: 48,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.card,
    fontFamily: font.regular,
    fontSize: 15,
    color: colors.ink,
  },
  hint: { fontFamily: font.regular, fontSize: 13, color: colors.inkMuted },
  error: { fontFamily: font.regular, fontSize: 14, lineHeight: 20, color: colors.urgent },
  primary: {
    height: 52,
    minHeight: minTouchTarget,
    borderRadius: 26,
    backgroundColor: colors.evergreen,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryText: { fontFamily: font.semibold, fontSize: 16, color: "#FFFFFF" },
});
