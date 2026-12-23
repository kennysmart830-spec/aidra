import { expoClient } from "@better-auth/expo/client";
import { inferAdditionalFields } from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";
import * as SecureStore from "expo-secure-store";

/** The Aidra server. Override with EXPO_PUBLIC_API_URL for local testing. */
export const API_URL = process.env.EXPO_PUBLIC_API_URL ?? "https://aidra-one.vercel.app";

/**
 * Phone sign-in. Google sign-in opens in the browser, then returns to the app
 * through the "aidra" link scheme. The session is kept in the phone's secure
 * storage (Keychain on iPhone, Keystore on Android).
 */
export const authClient = createAuthClient({
  baseURL: API_URL,
  plugins: [
    inferAdditionalFields({ user: { phone: { type: "string", required: false } } }),
    expoClient({
      scheme: "aidra",
      storagePrefix: "aidra",
      storage: SecureStore,
    }),
  ],
});

/** Calls an Aidra API route as the signed-in user. */
export async function api(path: string, init: RequestInit = {}): Promise<Response> {
  // If the secure storage can't be read (it doesn't exist in a web preview),
  // send the request without the cookie; the server says if sign-in is needed.
  const cookie = await Promise.resolve()
    .then(() => authClient.getCookie())
    .catch(() => "");
  const res = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: {
      ...(init.headers as Record<string, string> | undefined),
      ...(cookie ? { cookie } : {}),
    },
    credentials: "omit",
  });
  // Signed out on the server (for example after 24 hours away): check the
  // session again, so every screen shows sign-in.
  if (res.status === 401 && cookie) authClient.$store.notify("$sessionSignal");
  return res;
}
