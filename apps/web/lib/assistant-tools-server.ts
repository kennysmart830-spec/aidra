import "server-only";
import { clockTime, dayPhrase, isAssistantTool, type UndoPlan, parseReminderInput, parseSnoozeInput, parseTaskInput } from "@aidra/core";
import type { ToolRun } from "./calendar-tools-server";
import { and, eq } from "drizzle-orm";
import { logActivity } from "./activity-server";
import { db, schema } from "./db";
import { GmailApiError, GmailNotConnected } from "./gmail";
import { sortedInbox } from "./mail-triage-server";
import { suggestTasksFromPromises } from "./promises-server";
import { completeReminder, createReminder, listReminders, ReminderNotFound, snoozeReminder } from "./reminders-server";
import { threadSummary } from "./summaries-server";
import { addTask, finishTask, listTasks, TaskNotFound } from "./tasks-server";

type Run = ToolRun & { undo?: UndoPlan };
const ok = (data: unknown, acted?: string, undo?: UndoPlan): Run => ({
  result: JSON.stringify(data),
  isError: false,
  ...(acted ? { acted } : {}),
  ...(acted && undo ? { undo } : {}),
});
const problem = (error: string): ToolRun => ({ result: JSON.stringify({ error }), isError: true });

/**
 * Runs one reminder, task or mail tool for the assistant. Results are short
 * JSON the model reads; `acted` (in plain words) is set when something was
 * changed, so the reply can say what happened if it is cut off.
 */
export async function runAssistantTool(
  userId: string,
  timeZone: string,
  name: string,
  input: Record<string, unknown>,
  now = new Date(),
): Promise<ToolRun> {
  if (!isAssistantTool(name)) return problem(`Unknown tool ${name}.`);
  const { undo, ...run } = await runTool(userId, timeZone, name, input, now);
  // What Aidra changed goes in Activity, with how to undo it for 24 hours.
  if (run.acted) await logActivity(userId, name, run.acted, undo).catch((e) => console.error("Could not log activity:", e));
  return run;
}

/** A reminder as it stands, so a snooze or "done" can be undone. */
async function reminderBefore(userId: string, id: string) {
  const [r] = await db
    .select({ remindAt: schema.reminders.remindAt, doneAt: schema.reminders.doneAt })
    .from(schema.reminders)
    .where(and(eq(schema.reminders.id, id), eq(schema.reminders.userId, userId)));
  return r;
}

async function runTool(userId: string, timeZone: string, name: string, input: Record<string, unknown>, now: Date): Promise<Run> {
  const when = (d: Date) => `${clockTime(d, timeZone)} ${dayPhrase(d, timeZone, now)}`;
  try {
    switch (name) {
      case "create_reminder": {
        const req = parseReminderInput(input, timeZone, now);
        if (!req.ok) return problem(req.error);
        const r = await createReminder(userId, { title: req.title, ...(req.at ? { remindAt: req.at } : {}), ...(req.repeat ? { repeat: req.repeat } : {}), urgent: req.urgent }, now);
        if (!r) return problem("That repeat rule has no times left.");
        const summary = `Reminder set: ${r.title}, ${r.repeatText ?? when(new Date(r.remindAt))}${r.heldForQuietHours ? ` (it falls in your sleeping hours, so it will come at ${when(new Date(r.deliverAt))})` : ""}`;
        return ok({ status: "done", summary, reminder: r }, summary, { kind: "reminder.delete", reminderId: r.id, after: { remindAt: r.remindAt } });
      }
      case "list_reminders": {
        const list = await listReminders(userId, now);
        return ok({ reminders: list.slice(0, 50).map((r) => ({ id: r.id, title: r.title, at: when(new Date(r.remindAt)), repeat: r.repeatText, urgent: r.urgent })) });
      }
      case "snooze_reminder": {
        const req = parseSnoozeInput(input);
        if (!req.ok) return problem(req.error);
        const before = await reminderBefore(userId, req.id);
        const r = await snoozeReminder(userId, req.id, req.option, now);
        const summary = `Snoozed ${r.title} until ${when(new Date(r.remindAt))}`;
        return ok(
          { status: "done", summary },
          summary,
          before ? { kind: "reminder.restore", reminderId: req.id, remindAt: before.remindAt.toISOString(), done: false, after: { remindAt: r.remindAt, done: false } } : undefined,
        );
      }
      case "complete_reminder": {
        const id = typeof input.reminder_id === "string" ? input.reminder_id.trim() : "";
        if (!id) return problem("reminder_id is needed. Look it up with list_reminders.");
        const before = await reminderBefore(userId, id);
        const r = await completeReminder(userId, id, now);
        const summary = r.done ? "Reminder done" : `Done for now; next time ${when(new Date(r.next!.remindAt))}`;
        return ok(
          { status: "done", summary },
          summary,
          before
            ? {
                kind: "reminder.restore",
                reminderId: id,
                remindAt: before.remindAt.toISOString(),
                done: false,
                after: r.done ? { remindAt: before.remindAt.toISOString(), done: true } : { remindAt: r.next!.remindAt, done: false },
              }
            : undefined,
        );
      }
      case "add_task": {
        const req = parseTaskInput(input);
        if (!req.ok) return problem(req.error);
        const t = await addTask(userId, { title: req.title, ...(req.due ? { due: req.due } : {}), ...(req.notes ? { notes: req.notes } : {}), source: "assistant" }, now);
        const summary = `Task added: ${t.title}${t.dueText ? `, due ${t.dueText}` : ""}`;
        return ok({ status: "done", summary, task: { id: t.id, title: t.title, due: t.dueText } }, summary, { kind: "task.delete", taskId: t.id });
      }
      case "list_tasks": {
        const list = await listTasks(userId, now);
        return ok({ tasks: list.slice(0, 50).map((t) => ({ id: t.id, title: t.title, due: t.dueText, overdue: t.overdue })) });
      }
      case "complete_task": {
        const id = typeof input.task_id === "string" ? input.task_id.trim() : "";
        if (!id) return problem("task_id is needed. Look it up with list_tasks.");
        await finishTask(userId, id);
        return ok({ status: "done", summary: "Task done" }, "Task marked done", { kind: "task.reopen", taskId: id });
      }
      case "inbox_overview": {
        const threads = await sortedInbox(userId);
        return ok({
          threads: threads.slice(0, 30).map((t) => ({ id: t.id, bucket: t.bucketLabel, subject: t.subject, from: t.from, reason: t.reason, ...(t.chaseDue ? { followUpDue: true } : {}) })),
        });
      }
      case "summarize_thread": {
        const id = typeof input.thread_id === "string" ? input.thread_id.trim() : "";
        if (!/^[A-Za-z0-9_-]{1,100}$/.test(id)) return problem("thread_id is needed. Look it up with inbox_overview.");
        const s = await threadSummary(userId, id);
        if (s.status === "short") return ok({ status: "short", note: "This thread is short; no summary needed." });
        if (s.status === "unavailable") return ok({ status: "unavailable", note: "No trustworthy summary just now." });
        return ok({ summary: s.summary, askedOfYou: s.askedOfYou });
      }
      case "find_promises": {
        const scan = await suggestTasksFromPromises(userId, now);
        const summary = scan.suggested.length > 0 ? `${scan.suggested.length} promise${scan.suggested.length === 1 ? "" : "s"} suggested as tasks in Needs you` : "";
        return ok({ read: scan.read, suggested: scan.suggested.map((s) => s.title), leftForLater: scan.leftForLater }, summary || undefined);
      }
    }
    return problem(`Unknown tool ${name}.`);
  } catch (error) {
    if (error instanceof ReminderNotFound) return problem("No open reminder with that id. Look it up with list_reminders.");
    if (error instanceof TaskNotFound) return problem("No open task with that id. Look it up with list_tasks.");
    if (error instanceof GmailNotConnected) return problem("Gmail isn't connected. Ask the user to tap Connect Gmail on the Inbox page.");
    if (error instanceof GmailApiError) return problem(error.rateLimited ? "Gmail is busy; try again in a minute." : `Gmail said: ${error.message}`);
    console.error("Assistant tool failed:", error);
    return problem("Something went wrong. Tell the user to try again in a moment.");
  }
}
