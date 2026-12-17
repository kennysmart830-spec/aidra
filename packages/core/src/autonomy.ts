/**
 * Autonomy levels: how much Aidra may do without asking.
 *
 * - "do":   act, then tell the user (shown in the activity log).
 * - "ask":  prepare it, then wait for the user's approval in "Needs you".
 * - "never": never act alone; show options only and wait for the user.
 *
 * Money and bookings are locked to "never": no setting can lower them.
 */
export type AutonomyLevel = "do" | "ask" | "never";

export type ActionKind =
  | "remind_self"
  | "sort_email"
  | "add_buffer"
  | "read_data"
  | "send_email"
  | "send_message"
  | "remind_others"
  | "change_calendar_self"
  | "change_calendar_shared"
  | "place_call"
  | "make_payment"
  | "make_booking";

export const DEFAULT_AUTONOMY: Readonly<Record<ActionKind, AutonomyLevel>> = {
  remind_self: "do",
  sort_email: "do",
  add_buffer: "do",
  read_data: "do",
  change_calendar_self: "do",
  send_email: "ask",
  send_message: "ask",
  remind_others: "ask",
  change_calendar_shared: "ask",
  place_call: "ask",
  make_payment: "never",
  make_booking: "never",
};

/** Actions whose level is fixed and cannot be changed in settings. */
export const LOCKED_ACTIONS: ReadonlySet<ActionKind> = new Set<ActionKind>([
  "make_payment",
  "make_booking",
]);

export type AutonomySettings = Partial<Record<ActionKind, AutonomyLevel>>;

/** The level that applies to an action, after the user's settings. */
export function autonomyFor(
  action: ActionKind,
  settings: AutonomySettings = {},
): AutonomyLevel {
  if (LOCKED_ACTIONS.has(action)) return DEFAULT_AUTONOMY[action];
  return settings[action] ?? DEFAULT_AUTONOMY[action];
}

/** True when Aidra may carry out the action without the user's approval. */
export function mayActAlone(
  action: ActionKind,
  settings: AutonomySettings = {},
): boolean {
  return autonomyFor(action, settings) === "do";
}

/**
 * Validates a settings change. Locked actions cannot be changed;
 * returns the cleaned settings with locked entries removed.
 */
export function sanitizeSettings(settings: AutonomySettings): AutonomySettings {
  const clean: AutonomySettings = {};
  for (const [key, level] of Object.entries(settings) as [ActionKind, AutonomyLevel][]) {
    if (!(key in DEFAULT_AUTONOMY)) continue;
    if (LOCKED_ACTIONS.has(key)) continue;
    clean[key] = level;
  }
  return clean;
}
