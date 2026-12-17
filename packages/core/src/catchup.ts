/**
 * Catch-up: what arrived while the user was away or asleep, and call-back
 * reminders.
 */
export interface SleepWindow {
  /** Hour the user usually goes to sleep, 0–23, in their time zone. */
  sleepHour: number;
  /** Hour the user usually wakes, 0–23, in their time zone. */
  wakeHour: number;
}

export const DEFAULT_SLEEP: SleepWindow = { sleepHour: 23, wakeHour: 7 };

/** The hour (0–23) of a moment in the given IANA time zone. */
export function localHour(at: Date, timeZone: string): number {
  const hour = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    hour: "numeric",
    hourCycle: "h23",
  }).format(at);
  return Number(hour);
}

export function isDuringSleep(hour: number, sleep: SleepWindow): boolean {
  if (sleep.sleepHour === sleep.wakeHour) return false;
  return sleep.sleepHour < sleep.wakeHour
    ? hour >= sleep.sleepHour && hour < sleep.wakeHour
    : hour >= sleep.sleepHour || hour < sleep.wakeHour;
}

export type ArrivalLabel = "while you were asleep" | "this morning" | "while you were away";

/** How Aidra describes when something arrived, in the morning brief and catch-up. */
export function arrivalLabel(
  receivedAt: Date,
  timeZone: string,
  sleep: SleepWindow = DEFAULT_SLEEP,
): ArrivalLabel {
  const hour = localHour(receivedAt, timeZone);
  if (isDuringSleep(hour, sleep)) return "while you were asleep";
  if (hour >= sleep.wakeHour && hour < 12) return "this morning";
  return "while you were away";
}

export interface Arrival {
  id: string;
  receivedAt: Date;
}

/** Items that arrived after the user was last active, newest first. */
export function missedSince<T extends Arrival>(items: readonly T[], lastActiveAt: Date): T[] {
  return items
    .filter((item) => item.receivedAt.getTime() > lastActiveAt.getTime())
    .sort((a, b) => b.receivedAt.getTime() - a.receivedAt.getTime());
}

/** The choices offered for a missed email. */
export const EMAIL_CATCHUP_CHOICES = ["Reply", "Schedule a reply", "Ignore"] as const;

/** The choices offered for a missed call. */
export const CALL_CATCHUP_CHOICES = ["Call back now", "Call back later"] as const;

export const CALL_REMINDER_LEAD_MINUTES = 5;

/** When to remind the user before a "call back later" call. */
export function callBackReminderAt(
  callAt: Date,
  leadMinutes: number = CALL_REMINDER_LEAD_MINUTES,
): Date {
  return new Date(callAt.getTime() - leadMinutes * 60_000);
}
