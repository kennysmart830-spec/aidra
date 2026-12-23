/**
 * The assistant's organiser and mail tools: reminders, tasks, and (with Gmail)
 * reading the inbox. Definitions in the Claude tool shape (the server turns
 * them into the OpenAI shape for other brains) and strict checks on what the
 * AI asks for. Calendar tools live in calendar-tools.ts.
 */
import type { ToolDefinition } from "./calendar-tools";
import { parseToolTime } from "./calendar-tools";
import { parseRepeat, type Repeat, type SnoozeOption } from "./tasks";

const LOCAL_TIME = "Local wall-clock time in the user's time zone, as YYYY-MM-DDTHH:mm (for example 2027-01-14T15:30).";
const ID = (what: string) => ({ type: "string", description: `The ${what} id from the list tool.` });

export const REMINDER_TOOLS: readonly ToolDefinition[] = [
  {
    name: "create_reminder",
    description:
      "Sets a reminder for the user. Give `at` for a one-off reminder, or `repeat` for a regular one. Aidra holds non-urgent reminders during the user's sleeping hours.",
    input_schema: {
      type: "object",
      properties: {
        title: { type: "string", description: "What to remind them of, in a few words: \"Call the bank\"." },
        at: { type: "string", description: LOCAL_TIME },
        repeat: {
          type: "object",
          description:
            'A repeat rule. freq: "daily" (optional interval), "weekdays", "weekly" (days: ["mon",…], optional interval), "monthly" (day: 1-31, or week: 1-4 or -1 for last, with weekday), "yearly" (month, day). Always time "HH:mm" and start "YYYY-MM-DD"; optional until "YYYY-MM-DD" or count.',
        },
        urgent: { type: "boolean", description: "True only if the user said it is urgent: it then goes even in their sleeping hours." },
      },
      required: ["title"],
    },
  },
  { name: "list_reminders", description: "Lists the user's open reminders, soonest first, with ids.", input_schema: { type: "object", properties: {} } },
  {
    name: "snooze_reminder",
    description: 'Snoozes a reminder: "10m", "1h" or "morning" (the user\'s next wake-up).',
    input_schema: {
      type: "object",
      properties: { reminder_id: ID("reminder"), option: { type: "string", enum: ["10m", "1h", "morning"] } },
      required: ["reminder_id", "option"],
    },
  },
  {
    name: "complete_reminder",
    description: "Marks a reminder done. A repeating one moves on to its next time.",
    input_schema: { type: "object", properties: { reminder_id: ID("reminder") }, required: ["reminder_id"] },
  },
];

export const TASK_TOOLS: readonly ToolDefinition[] = [
  {
    name: "add_task",
    description: "Adds a task to the user's task list.",
    input_schema: {
      type: "object",
      properties: {
        title: { type: "string", description: "The task in a few plain words." },
        due: { type: "string", description: "Optional due day, YYYY-MM-DD in the user's time zone." },
        notes: { type: "string", description: "Optional short note." },
      },
      required: ["title"],
    },
  },
  { name: "list_tasks", description: "Lists the user's open tasks, with ids and due days.", input_schema: { type: "object", properties: {} } },
  {
    name: "complete_task",
    description: "Marks a task done.",
    input_schema: { type: "object", properties: { task_id: ID("task") }, required: ["task_id"] },
  },
];

export const MAIL_TOOLS: readonly ToolDefinition[] = [
  {
    name: "inbox_overview",
    description: "The user's inbox from the last 7 days, sorted into Act now, Reply, Waiting on and Read later, with a reason for each thread and its id.",
    input_schema: { type: "object", properties: {} },
  },
  {
    name: "summarize_thread",
    description: "A short summary of one long email thread and what is asked of the user.",
    input_schema: { type: "object", properties: { thread_id: { type: "string", description: "The thread id from inbox_overview." } }, required: ["thread_id"] },
  },
  {
    name: "find_promises",
    description: "Reads the user's sent mail from the last 7 days and suggests a task, in Needs you, for each promise they made.",
    input_schema: { type: "object", properties: {} },
  },
];

/** Pre-meeting brief (idea 2): needs the calendar; uses mail too when connected. */
export const BRIEF_TOOLS: readonly ToolDefinition[] = [
  {
    name: "meeting_brief",
    description:
      "Facts for a short brief before a meeting: the meeting (the next one, or the one with this id), who is coming, your recent emails with each of them, your open tasks and promises that mention them, and requests waiting in Needs you. Turn them into a brief of a few lines: who they are to you, what was said last, what you promised, and one suggested goal.",
    input_schema: { type: "object", properties: { event_id: { type: "string", description: "Optional: an event id from list_events. Leave it out for the next meeting." } } },
  },
];

/** "While you were away" catch-up (idea 3). */
export const CATCH_UP_TOOLS: readonly ToolDefinition[] = [
  {
    name: "catch_up",
    description:
      "What happened while the user was away: new mail by group (when Gmail is connected), what Aidra did, reminders that went off, requests waiting in Needs you, and overdue tasks. Give it as a short spoken-style summary (about 2 minutes), ending with the 3 decisions that need the user.",
    input_schema: {
      type: "object",
      properties: { hours: { type: "number", description: "How far back, 1 to 168 hours. Default 12 (overnight). Use more after a flight or a holiday." } },
    },
  },
];

/** Close the loop (idea 1): needs Gmail. */
export const LOOP_TOOLS: readonly ToolDefinition[] = [
  {
    name: "open_loops",
    description:
      "Everything still open between the user and other people: promises the user made (tasks from their email, with due days) and things others owe the user (threads where the user wrote last and is waiting, how many days, and whether it's time to chase). Use it for \"what am I waiting on?\" or \"what do I owe people?\". Offer to draft a polite chase in the user's voice for anything overdue; you can't send it yet.",
    input_schema: { type: "object", properties: {} },
  },
];

/** Decision search (idea 9). */
export const DECISION_TOOLS: readonly ToolDefinition[] = [
  {
    name: "search_decisions",
    description:
      "Searches what the user approved or declined in Needs you, and what Aidra did, by words (\"the Lagos offer\", \"board meeting\"). Returns the best matches with the date and outcome. Say plainly if nothing matches; don't guess a reason that isn't recorded.",
    input_schema: { type: "object", properties: { query: { type: "string", description: "The words to look for." } }, required: ["query"] },
  },
];

/** Weekly time audit (idea 18): needs the calendar. */
export const AUDIT_TOOLS: readonly ToolDefinition[] = [
  {
    name: "time_audit",
    description:
      "Where the user's last 7 days went, from the calendar: meeting hours (events with other people; overlaps counted once) and count, focus hours, solo blocks (events with nobody else), back-to-back meetings, the busiest day, and meeting time on weekdays outside the working hours it names. Give 3 plain findings and one change that would win back time.",
    input_schema: { type: "object", properties: {} },
  },
];

const TOOL_NAMES = new Set(
  [...REMINDER_TOOLS, ...TASK_TOOLS, ...MAIL_TOOLS, ...BRIEF_TOOLS, ...CATCH_UP_TOOLS, ...LOOP_TOOLS, ...DECISION_TOOLS, ...AUDIT_TOOLS].map((t) => t.name),
);
export const isAssistantTool = (name: string) => TOOL_NAMES.has(name);

export type ToolCheck<T> = ({ ok: true } & T) | { ok: false; error: string };

const title = (value: unknown, max = 200): string | null => {
  if (typeof value !== "string") return null;
  const t = value.trim().replace(/\s+/g, " ");
  return t.length > 0 && t.length <= max ? t : null;
};

/** Checks create_reminder: a title, and either a time (not in the past) or a repeat rule. */
export function parseReminderInput(
  input: Record<string, unknown>,
  timeZone: string,
  now: Date,
): ToolCheck<{ title: string; at?: Date; repeat?: Repeat; urgent: boolean }> {
  const t = title(input.title);
  if (!t) return { ok: false, error: "A title of up to 200 characters is needed." };
  if (input.urgent !== undefined && typeof input.urgent !== "boolean") return { ok: false, error: "urgent must be true or false." };
  const urgent = input.urgent === true;
  if (input.repeat !== undefined && input.repeat !== null) {
    if (input.at !== undefined) return { ok: false, error: "Give at or repeat, not both." };
    const r = parseRepeat(input.repeat);
    return r.ok ? { ok: true, title: t, repeat: r.repeat, urgent } : { ok: false, error: r.error };
  }
  const at = parseToolTime(input.at, timeZone);
  if (!at) return { ok: false, error: "at must be YYYY-MM-DDTHH:mm in the user's time zone (or give repeat)." };
  if (at.getTime() < now.getTime() - 5 * 60_000) return { ok: false, error: "That time has already passed." };
  return { ok: true, title: t, at, urgent };
}

export function parseSnoozeInput(input: Record<string, unknown>): ToolCheck<{ id: string; option: SnoozeOption }> {
  const id = typeof input.reminder_id === "string" ? input.reminder_id.trim() : "";
  if (!id) return { ok: false, error: "reminder_id is needed. Look it up with list_reminders." };
  if (input.option !== "10m" && input.option !== "1h" && input.option !== "morning") return { ok: false, error: 'option must be "10m", "1h" or "morning".' };
  return { ok: true, id, option: input.option };
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Checks add_task: a title, an optional due day and notes. */
export function parseTaskInput(input: Record<string, unknown>): ToolCheck<{ title: string; due?: string; notes?: string }> {
  const t = title(input.title);
  if (!t) return { ok: false, error: "A title of up to 200 characters is needed." };
  let due: string | undefined;
  if (input.due !== undefined && input.due !== null && input.due !== "") {
    if (typeof input.due !== "string" || !DATE.test(input.due) || new Date(`${input.due}T12:00:00Z`).toISOString().slice(0, 10) !== input.due)
      return { ok: false, error: "due must be a date, YYYY-MM-DD." };
    due = input.due;
  }
  const notes = input.notes === undefined || input.notes === "" ? undefined : title(input.notes, 1000);
  if (input.notes !== undefined && input.notes !== "" && !notes) return { ok: false, error: "notes must be up to 1,000 characters." };
  return { ok: true, title: t, ...(due ? { due } : {}), ...(notes ? { notes } : {}) };
}
