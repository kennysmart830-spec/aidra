import "server-only";
import { clockTime, dayPhrase, isAssistantTool, parseReminderInput, parseSnoozeInput, parseTaskInput } from "@aidra/core";
import type { ToolRun } from "./calendar-tools-server";
import { logActivity } from "./activity-server";
import { BriefProblem, catchUp, meetingBrief } from "./briefs-server";
import { CalendarNotConnected } from "./google-calendar";
import { GmailApiError, GmailNotConnected } from "./gmail";
import { sortedInbox } from "./mail-triage-server";
import { suggestTasksFromPromises } from "./promises-server";
import { completeReminder, createReminder, listReminders, ReminderNotFound, snoozeReminder } from "./reminders-server";
import { threadSummary } from "./summaries-server";
import { addTask, finishTask, listTasks, TaskNotFound } from "./tasks-server";

const ok = (data: unknown, acted?: string): ToolRun => ({ result: JSON.stringify(data), isError: false, ...(acted ? { acted } : {}) });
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
  { privateData = true }: { privateData?: boolean } = {},
): Promise<ToolRun> {
  if (!isAssistantTool(name)) return problem(`Unknown tool ${name}.`);
  const run = await runTool(userId, timeZone, name, input, now, privateData);
  // What Aidra changed goes in Activity.
  if (run.acted) await logActivity(userId, name, run.acted).catch((e) => console.error("Could not log activity:", e));
  return run;
}

async function runTool(userId: string, timeZone: string, name: string, input: Record<string, unknown>, now: Date, privateData: boolean): Promise<ToolRun> {
  const when = (d: Date) => `${clockTime(d, timeZone)} ${dayPhrase(d, timeZone, now)}`;
  try {
    switch (name) {
      case "create_reminder": {
        const req = parseReminderInput(input, timeZone, now);
        if (!req.ok) return problem(req.error);
        const r = await createReminder(userId, { title: req.title, ...(req.at ? { remindAt: req.at } : {}), ...(req.repeat ? { repeat: req.repeat } : {}), urgent: req.urgent }, now);
        if (!r) return problem("That repeat rule has no times left.");
        const summary = `Reminder set: ${r.title}, ${r.repeatText ?? when(new Date(r.remindAt))}${r.heldForQuietHours ? ` (it falls in your sleeping hours, so it will come at ${when(new Date(r.deliverAt))})` : ""}`;
        return ok({ status: "done", summary, reminder: r }, summary);
      }
      case "list_reminders": {
        const list = await listReminders(userId, now);
        return ok({ reminders: list.slice(0, 50).map((r) => ({ id: r.id, title: r.title, at: when(new Date(r.remindAt)), repeat: r.repeatText, urgent: r.urgent })) });
      }
      case "snooze_reminder": {
        const req = parseSnoozeInput(input);
        if (!req.ok) return problem(req.error);
        const r = await snoozeReminder(userId, req.id, req.option, now);
        const summary = `Snoozed ${r.title} until ${when(new Date(r.remindAt))}`;
        return ok({ status: "done", summary }, summary);
      }
      case "complete_reminder": {
        const id = typeof input.reminder_id === "string" ? input.reminder_id.trim() : "";
        if (!id) return problem("reminder_id is needed. Look it up with list_reminders.");
        const r = await completeReminder(userId, id, now);
        const summary = r.done ? "Reminder done" : `Done for now; next time ${when(new Date(r.next!.remindAt))}`;
        return ok({ status: "done", summary }, summary);
      }
      case "add_task": {
        const req = parseTaskInput(input);
        if (!req.ok) return problem(req.error);
        const t = await addTask(userId, { title: req.title, ...(req.due ? { due: req.due } : {}), ...(req.notes ? { notes: req.notes } : {}), source: "assistant" }, now);
        const summary = `Task added: ${t.title}${t.dueText ? `, due ${t.dueText}` : ""}`;
        return ok({ status: "done", summary, task: { id: t.id, title: t.title, due: t.dueText } }, summary);
      }
      case "list_tasks": {
        const list = await listTasks(userId, now);
        return ok({ tasks: list.slice(0, 50).map((t) => ({ id: t.id, title: t.title, due: t.dueText, overdue: t.overdue })) });
      }
      case "complete_task": {
        const id = typeof input.task_id === "string" ? input.task_id.trim() : "";
        if (!id) return problem("task_id is needed. Look it up with list_tasks.");
        await finishTask(userId, id);
        return ok({ status: "done", summary: "Task done" }, "Task marked done");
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
      case "meeting_brief": {
        // Only offered to AI services that don't train on data (it reads the calendar and mail).
        if (!privateData) return problem("This needs the calendar, which isn't available in this reply.");
        const eventId = typeof input.event_id === "string" && input.event_id.trim() ? input.event_id.trim() : undefined;
        return ok(await meetingBrief(userId, timeZone, eventId, now));
      }
      case "catch_up":
        return ok(await catchUp(userId, timeZone, input.hours, privateData, now));
    }
    return problem(`Unknown tool ${name}.`);
  } catch (error) {
    if (error instanceof BriefProblem) return problem(error.message);
    if (error instanceof CalendarNotConnected) return problem("Google Calendar isn't connected. Ask the user to connect it on the Today page.");
    if (error instanceof ReminderNotFound) return problem("No open reminder with that id. Look it up with list_reminders.");
    if (error instanceof TaskNotFound) return problem("No open task with that id. Look it up with list_tasks.");
    if (error instanceof GmailNotConnected) return problem("Gmail isn't connected. Ask the user to tap Connect Gmail on the Inbox page.");
    if (error instanceof GmailApiError) return problem(error.rateLimited ? "Gmail is busy; try again in a minute." : `Gmail said: ${error.message}`);
    console.error("Assistant tool failed:", error);
    return problem("Something went wrong. Tell the user to try again in a moment.");
  }
}
