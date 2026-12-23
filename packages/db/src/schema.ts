import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

const id = () => uuid("id").primaryKey().defaultRandom();
const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updatedAt = () => timestamp("updated_at", { withTimezone: true }).notNull().defaultNow();
const userRef = () =>
  uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" });

export const platformEnum = pgEnum("platform", ["ios", "android", "web"]);
export const planEnum = pgEnum("plan", ["free", "personal", "executive", "team"]);
export const taskStatusEnum = pgEnum("task_status", ["open", "done", "cancelled"]);
export const needsYouStatusEnum = pgEnum("needs_you_status", ["open", "approved", "declined", "expired"]);
export const actionStatusEnum = pgEnum("action_status", ["done", "undone", "failed"]);

export const users = pgTable("users", {
  id: id(),
  email: text("email").notNull().unique(),
  /** Better Auth requires a name; Google provides one. */
  name: text("name").notNull().default(""),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  /** Optional; used later for texts and call-backs. */
  phone: text("phone"),
  timeZone: text("time_zone").notNull().default("UTC"),
  plan: planEnum("plan").notNull().default("free"),
  /** The assistant's name as the user chose it (default "Aidra"). */
  assistantName: text("assistant_name").notNull().default("Aidra"),
  /** Chosen stock voice, or "own" once a consented voice clone exists. */
  voiceId: text("voice_id"),
  sleepHour: integer("sleep_hour").notNull().default(23),
  wakeHour: integer("wake_hour").notNull().default(7),
  /** Per-action overrides of the default autonomy levels (locked ones are ignored). */
  autonomy: jsonb("autonomy").$type<Record<string, "do" | "ask" | "never">>().notNull().default({}),
  lastActiveAt: timestamp("last_active_at", { withTimezone: true }),
  /** Last sync seq handed out for this user; incremented atomically per change. */
  syncSeq: bigint("sync_seq", { mode: "number" }).notNull().default(0),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

/** Every phone or computer the user is signed in on. */
export const devices = pgTable(
  "devices",
  {
    id: id(),
    userId: userRef(),
    name: text("name").notNull(),
    platform: platformEnum("platform").notNull(),
    /** Push token (Expo for phones, Web Push subscription JSON for browsers). */
    pushToken: text("push_token"),
    /** The sign-in session this device uses; deleting it signs the device out. */
    sessionId: uuid("session_id").references(() => sessions.id, { onDelete: "set null" }),
    quiet: boolean("quiet").notNull().default(false),
    /**
     * The user's main device ("headquarters"): phone-only actions such as
     * calls and alarms run here, and it always rings. One per user.
     */
    isPrimary: boolean("is_primary").notNull().default(false),
    /** The last sync event this device has applied. */
    lastSeq: bigint("last_seq", { mode: "number" }).notNull().default(0),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull().defaultNow(),
    signedOutAt: timestamp("signed_out_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [
    index("devices_user_idx").on(t.userId),
    uniqueIndex("devices_one_primary_per_user").on(t.userId).where(sql`${t.isPrimary}`),
  ],
);

/**
 * Sign-in sessions (Better Auth). Each signed-in device has its own session,
 * so signing a device out deletes its session.
 */
export const sessions = pgTable(
  "sessions",
  {
    id: id(),
    userId: userRef(),
    token: text("token").notNull().unique(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("sessions_user_idx").on(t.userId)],
);

/**
 * Linked sign-in accounts (Better Auth): Google now, Microsoft in Phase 2.
 * OAuth tokens are encrypted before storage (account.encryptOAuthTokens).
 * Calendar and Gmail access are added to the same Google account in Phase 1.
 */
export const accounts = pgTable(
  "accounts",
  {
    id: id(),
    userId: userRef(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true }),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { withTimezone: true }),
    scope: text("scope"),
    password: text("password"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("accounts_user_idx").on(t.userId)],
);

/** One-time values for sign-in flows (Better Auth). */
export const verifications = pgTable("verifications", {
  id: id(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

/**
 * The change log that keeps every device in sync. seq increases by one per user;
 * devices apply events in order (see @aidra/core sync.ts).
 */
export const syncEvents = pgTable(
  "sync_events",
  {
    id: id(),
    userId: userRef(),
    seq: bigint("seq", { mode: "number" }).notNull(),
    entity: text("entity").notNull(),
    entityId: text("entity_id").notNull(),
    op: text("op").notNull(),
    data: jsonb("data"),
    originDeviceId: uuid("origin_device_id"),
    at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("sync_events_user_seq").on(t.userId, t.seq)],
);

export const tasks = pgTable(
  "tasks",
  {
    id: id(),
    userId: userRef(),
    title: text("title").notNull(),
    notes: text("notes"),
    dueAt: timestamp("due_at", { withTimezone: true }),
    /**
     * Repeat rule as JSON text, the `Repeat` type in packages/core/src/tasks.ts,
     * e.g. {"freq":"weekly","days":["mon"],"time":"09:00","start":"2027-01-04"}.
     */
    recurrence: text("recurrence"),
    status: taskStatusEnum("status").notNull().default("open"),
    /** Where it came from: "user", "email:<messageId>", ... */
    source: text("source").notNull().default("user"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("tasks_user_due_idx").on(t.userId, t.dueAt)],
);

export const reminders = pgTable(
  "reminders",
  {
    id: id(),
    userId: userRef(),
    remindAt: timestamp("remind_at", { withTimezone: true }).notNull(),
    title: text("title").notNull(),
    /** "self", or a call-back: { kind: "call", phone, name } */
    payload: jsonb("payload"),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    /** Urgent reminders reach the user even in their quiet hours. */
    urgent: boolean("urgent").notNull().default(false),
    /** Repeat rule (the `Repeat` type in packages/core/src/tasks.ts); remindAt is the next time. */
    repeat: jsonb("repeat"),
    /** The task it belongs to, if any. */
    taskId: uuid("task_id").references(() => tasks.id, { onDelete: "set null" }),
    /** Set when done (for a repeating reminder: when it has no more times). */
    doneAt: timestamp("done_at", { withTimezone: true }),
    /** Made by Aidra from the user's mail or calendar: never shown to an AI service that may train on it. */
    fromPrivate: boolean("from_private").notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [index("reminders_due_idx").on(t.remindAt), index("reminders_user_idx").on(t.userId, t.doneAt)],
);

/** Approval cards: things Aidra prepared and is waiting on the user for. */
export const needsYou = pgTable(
  "needs_you",
  {
    id: id(),
    userId: userRef(),
    actionKind: text("action_kind").notNull(),
    title: text("title").notNull(),
    detail: text("detail"),
    /** Everything needed to carry the action out once approved. */
    proposal: jsonb("proposal").notNull(),
    status: needsYouStatusEnum("status").notNull().default("open"),
    resolvedOnDeviceId: uuid("resolved_on_device_id"),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [
    index("needs_you_user_status_idx").on(t.userId, t.status),
    // One open card per proposal key, so the same suggestion or request can't
    // be asked twice when two requests race (askUser relies on this).
    uniqueIndex("needs_you_open_key_idx")
      .on(t.userId, sql`(${t.proposal}->>'key')`)
      .where(sql`${t.status} = 'open' and ${t.proposal} ? 'key'`),
  ],
);

/**
 * Emails a background job has already read (e.g. "promises": sent mail checked
 * for promises), so each message goes to the AI only once.
 */
export const processedMessages = pgTable(
  "processed_messages",
  {
    userId: userRef(),
    job: text("job").notNull(),
    messageId: text("message_id").notNull(),
    at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.job, t.messageId] })],
);

/**
 * Thread summaries, one per thread, for the thread as it was at its newest
 * message (`version`). A thread whose newest message hasn't changed is never
 * summarised again. `summary` is empty when the AI's answer failed the checks
 * (kept so the same version isn't paid for twice).
 */
export const threadSummaries = pgTable(
  "thread_summaries",
  {
    userId: userRef(),
    threadId: text("thread_id").notNull(),
    version: text("version").notNull(),
    summary: text("summary"),
    askedOfYou: text("asked_of_you"),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.threadId] })],
);

/** Activity log: everything Aidra did, with what is needed to undo it. */
export const actions = pgTable(
  "actions",
  {
    id: id(),
    userId: userRef(),
    kind: text("kind").notNull(),
    summary: text("summary").notNull(),
    undo: jsonb("undo"),
    status: actionStatusEnum("status").notNull().default("done"),
    createdAt: createdAt(),
  },
  (t) => [index("actions_user_time_idx").on(t.userId, t.createdAt)],
);

/** "What I know about you": facts the user can read and edit. */
export const memoryFacts = pgTable(
  "memory_facts",
  {
    id: id(),
    userId: userRef(),
    category: text("category").notNull(), // preference, person, routine, travel
    fact: text("fact").notNull(),
    source: text("source"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("memory_user_idx").on(t.userId)],
);

/** "How I write as you": the learned writing style, shown and editable. */
export const styleProfiles = pgTable("style_profiles", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  greetings: text("greetings").array().notNull().default([]),
  signOffs: text("sign_offs").array().notNull().default([]),
  favouritePhrases: text("favourite_phrases").array().notNull().default([]),
  avgSentenceWords: integer("avg_sentence_words"),
  /** Formality per contact or group, 1 (casual) to 5 (formal). */
  formalityByContact: jsonb("formality_by_contact").$type<Record<string, number>>().notNull().default({}),
  /** Corrections the user made to drafts, used to keep improving. */
  learnedFromEdits: integer("learned_from_edits").notNull().default(0),
  updatedAt: updatedAt(),
});

/** AI cost tracking per call, to keep every plan profitable. */
export const aiUsage = pgTable(
  "ai_usage",
  {
    id: id(),
    userId: userRef(),
    job: text("job").notNull(),
    model: text("model").notNull(),
    inputTokens: integer("input_tokens").notNull(),
    outputTokens: integer("output_tokens").notNull(),
    cacheReadTokens: integer("cache_read_tokens").notNull().default(0),
    costUsd: numeric("cost_usd", { precision: 12, scale: 6 }).notNull(),
    at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("ai_usage_user_time_idx").on(t.userId, t.at)],
);
