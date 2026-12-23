import "server-only";
import { expo } from "@better-auth/expo";
import { GOOGLE_CALENDAR_SCOPES } from "@aidra/core";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { bearer } from "better-auth/plugins";
import { db, schema } from "./db";

const googleClientId = process.env.GOOGLE_CLIENT_ID;
const googleClientSecret = process.env.GOOGLE_CLIENT_SECRET;

/** True once the Google Cloud client ID and secret are set in the environment. */
export const googleSignInConfigured = Boolean(googleClientId && googleClientSecret);

/** How long a session lasts without use: 24 hours. */
export const SESSION_IDLE_SECONDS = 60 * 60 * 24;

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
    accountLinking: {
      // Connecting Google Calendar from an email account may use a different
      // Google address; that is an explicit link made while signed in, so allow it.
      allowDifferentEmails: true,
    },
    // Linking a Google account into an existing email account requires that
    // email to be verified first (Better Auth's default), so nobody can
    // pre-register someone else's address and take over their account.
  },
  // Create an account with name, email, password and (optional) phone.
  // Email verification and password reset need an email sender with our own
  // domain; they come once that is set up.
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
    maxPasswordLength: 128,
    autoSignIn: true,
    requireEmailVerification: false,
  },
  user: {
    additionalFields: {
      phone: { type: "string", required: false, input: true },
    },
  },
  databaseHooks: {
    user: {
      create: {
        before: async (user) => {
          const phone = normalizePhone((user as { phone?: unknown }).phone);
          if (phone === false) return false; // invalid phone: refuse the sign-up
          return { data: { ...user, phone } };
        },
      },
    },
  },
  session: {
    // Away for more than 24 hours means signing in again (owner's rule, 22 Dec).
    // Each use within the day pushes the end back, at most once an hour.
    expiresIn: SESSION_IDLE_SECONDS,
    updateAge: 60 * 60,
  },
  socialProviders: googleSignInConfigured
    ? {
        google: {
          clientId: googleClientId as string,
          clientSecret: googleClientSecret as string,
          // One trip to Google: signing in with Google also asks for calendar
          // access, so a new user picks their account, taps Allow once, and
          // Aidra is connected. Google lets them untick calendar if they wish.
          // (Name, email and sign-in are always included by Better Auth.)
          scope: [...GOOGLE_CALENDAR_SCOPES],
          // Needed so Aidra can keep working (refresh) without asking again.
          accessType: "offline",
          // Only "choose an account". Google shows its Allow screen by itself
          // the first time (or when new access is asked for), not every time.
          // "Connect Google Calendar" asks for the Allow screen explicitly.
          prompt: "select_account",
        },
      }
    : {},
  // The phone app signs in through the browser and returns via these links.
  trustedOrigins: ["aidra://", "exp://"],
  plugins: [expo(), bearer(), nextCookies()],
});

export type Session = typeof auth.$Infer.Session;

/** Phone numbers: digits with an optional leading +, 7 to 15 digits. Empty is fine. */
function normalizePhone(value: unknown): string | null | false {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value !== "string") return false;
  const compact = value.replace(/[\s().-]/g, "");
  return /^\+?\d{7,15}$/.test(compact) ? compact : false;
}
