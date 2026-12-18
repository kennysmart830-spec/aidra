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
  const cookie = await authClient.getCookie();
  return fetch(`${API_URL}${path}`, {
    ...init,
    headers: {
      ...(init.headers as Record<string, string> | undefined),
      ...(cookie ? { cookie } : {}),
    },
    credentials: "omit",
  });
}
