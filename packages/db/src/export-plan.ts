/**
 * The data export ("Download my data"): every table that holds a user's data,
 * and the key it appears under in the export (apps/web/app/api/account/export).
 * A test (export-plan.test.ts) fails if a table with a user_id is in neither
 * list, so a new table can't be left out of the export by accident.
 */
export const EXPORTED_TABLES = {
  users: "profile",
  devices: "devices",
  accounts: "linkedAccounts",
  tasks: "tasks",
  reminders: "reminders",
  needs_you: "approvals",
  actions: "activity",
  memory_facts: "memory",
  style_profiles: "writingStyle",
  ai_usage: "aiUsage",
  processed_messages: "emailsRead",
  thread_summaries: "threadSummaries",
  sync_events: "conversations",
} as const;

/** Tables with a user_id that are left out on purpose, and why. */
export const NOT_EXPORTED: Readonly<Record<string, string>> = {
  sessions: "sign-in secrets (session tokens); the devices list covers where you're signed in",
};

/** The keys the export file has, in order. */
export const EXPORT_KEYS = Object.values(EXPORTED_TABLES);
