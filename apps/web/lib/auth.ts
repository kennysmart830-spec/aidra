import "server-only";
import { expo } from "@better-auth/expo";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { bearer } from "better-auth/plugins";
import { db, schema } from "./db";

const googleClientId = process.env.GOOGLE_CLIENT_ID;
const googleClientSecret = process.env.GOOGLE_CLIENT_SECRET;

/** True once the Google Cloud client ID and secret are set in the environment. */
export const googleSignInConfigured = Boolean(googleClientId && googleClientSecret);

export const auth = betterAuth({
  appName: "Aidra",
  // BETTER_AUTH_SECRET and BETTER_AUTH_URL are read from the environment.
  database: drizzleAdapter(db, {
    provider: "pg",
    schema: {
      user: schema.users,
      session: schema.sessions,
      account: schema.accounts,
      verification: schema.verifications,
    },
  }),
  advanced: {
    database: { generateId: "uuid" },
  },
  account: {
    // Google tokens are encrypted before they are stored.
    encryptOAuthTokens: true,
  },
  session: {
    expiresIn: 60 * 60 * 24 * 60, // 60 days
    updateAge: 60 * 60 * 24, // refreshed once a day while in use
  },
  socialProviders: googleSignInConfigured
    ? {
        google: {
          clientId: googleClientId as string,
          clientSecret: googleClientSecret as string,
          // Calendar and Gmail access are requested later, in Phase 1.
          scope: ["openid", "email", "profile"],
        },
      }
    : {},
  // The phone app signs in through the browser and returns via these links.
  trustedOrigins: ["aidra://", "exp://"],
  plugins: [expo(), bearer(), nextCookies()],
});

export type Session = typeof auth.$Infer.Session;
