import "server-only";
import {
  catchUpSince,
  clockTime,
  dayPhrase,
  mentionsPerson,
  otherPeople,
  pickNextMeeting,
  threadsWith,
  type CalEvent,
} from "@aidra/core";
import { and, eq } from "drizzle-orm";
import { listActivity } from "./activity-server";
import { db, schema } from "./db";
import { gmailAccount, gmailAddress, listRecentThreads } from "./gmail";
import { calendarAccount, getEvent, listEvents } from "./google-calendar";
import { sortedInbox } from "./mail-triage-server";
import { listReminders } from "./reminders-server";
import { listTasks, taskFromPrivate } from "./tasks-server";

/** Pre-meeting brief (idea 2) and "while you were away" catch-up (idea 3): the facts the assistant turns into words. */

export class BriefProblem extends Error {}

/** Activity kinds that touch only the user's own reminders and tasks (safe for any AI service). */
const ORGANISER_KINDS = new Set(["create_reminder", "snooze_reminder", "complete_reminder", "add_task", "complete_task"]);

async function openCards(userId: string) {
  return db
    .select({ title: schema.needsYou.title, detail: schema.needsYou.detail })
    .from(schema.needsYou)
    .where(and(eq(schema.needsYou.userId, userId), eq(schema.needsYou.status, "open")));
}

async function selfEmails(userId: string): Promise<string[]> {
  const [u] = await db.select({ email: schema.users.email }).from(schema.users).where(eq(schema.users.id, userId));
  const gmail = await gmailAddress(userId).catch(() => "");
  return [u?.email ?? "", gmail].filter(Boolean);
}

export async function meetingBrief(userId: string, timeZone: string, eventId: string | undefined, now = new Date()) {
  if (!(await calendarAccount(userId))) throw new BriefProblem("Google Calendar isn't connected. Ask the user to connect it on the Today page.");
  let event: CalEvent | null;
  if (eventId) {
    if (!/^[A-Za-z0-9_@.-]{1,200}$/.test(eventId)) throw new BriefProblem("That event id isn't valid. Look it up with list_events.");
    event = await getEvent(userId, eventId);
    if (event.cancelled) event = null;
  } else {
    event = pickNextMeeting(await listEvents(userId, { start: new Date(now.getTime() - 10 * 60_000), end: new Date(now.getTime() + 7 * 86_400_000) }), now);
  }
  if (!event) return { meeting: null, note: "No meeting coming up in the next 7 days." };

  const people = otherPeople(event);
  const hasMail = Boolean(await gmailAccount(userId).catch(() => null));
  const [threads, self, tasks, cards] = await Promise.all([
    hasMail && people.length > 0 ? listRecentThreads(userId, { days: 30, max: 50 }) : Promise.resolve([]),
    hasMail ? selfEmails(userId) : Promise.resolve([]),
    listTasks(userId, now),
    openCards(userId),
  ]);
  const when = (d: Date) => `${clockTime(d, timeZone)} ${dayPhrase(d, timeZone, now)}`;
  return {
    meeting: {
      id: event.id,
      title: event.title,
      when: `${when(event.start)} to ${clockTime(event.end, timeZone)}`,
      startsInMinutes: Math.round((event.start.getTime() - now.getTime()) / 60_000),
      ...(event.location ? { where: event.location } : {}),
      ...(event.meetingLink ? { videoLink: true } : {}),
      youOrganiseIt: Boolean(event.organizerSelf),
    },
    people: people.map((p) => ({
      name: p.name ?? p.email,
      email: p.email,
      ...(hasMail
        ? {
            recentEmails: threadsWith(threads, [p.email], self, 3).map((t) => ({
              subject: t.subject,
              lastFrom: t.lastFrom,
              when: when(t.lastAt),
              preview: t.snippet,
            })),
          }
        : {}),
      yourOpenTasks: tasks.filter((t) => mentionsPerson(`${t.title} ${t.notes ?? ""}`, p)).map((t) => ({ title: t.title, due: t.dueText })),
      waitingInNeedsYou: cards.filter((c) => mentionsPerson(`${c.title} ${c.detail ?? ""}`, p)).map((c) => c.title),
    })),
    ...(hasMail ? {} : { note: "Gmail isn't connected, so there are no emails in this brief." }),
  };
}

/**
 * The catch-up. With `privateData` false (an AI service that may train on what it's sent), only the
 * user's own reminders, tasks and their activity are included: no mail, no calendar, no card titles.
 */
export async function catchUp(userId: string, timeZone: string, hoursInput: unknown, privateData: boolean, now = new Date()) {
  const window = catchUpSince(hoursInput, now);
  if (!window.ok) throw new BriefProblem(window.error);
  const { since, hours } = window;
  const when = (d: Date) => `${clockTime(d, timeZone)} ${dayPhrase(d, timeZone, now)}`;
  const hasMail = privateData && Boolean(await gmailAccount(userId).catch(() => null));
  const [reminders, tasks, cards, activity, mail] = await Promise.all([
    listReminders(userId, now),
    listTasks(userId, now),
    openCards(userId),
    listActivity(userId, now),
    hasMail ? sortedInbox(userId, { days: Math.min(7, Math.ceil(hours / 24) + 1), max: 50 }) : Promise.resolve(null),
  ]);
  // For an AI service that may train: nothing made from the user's mail or calendar, only how many.
  const shownReminders = privateData ? reminders : reminders.filter((r) => !r.fromPrivate);
  const shownTasks = privateData ? tasks : tasks.filter((t) => !taskFromPrivate(t.source));
  const hidden = reminders.length - shownReminders.length + tasks.length - shownTasks.length;
  const wentOff = shownReminders.filter((r) => {
    const at = new Date(r.deliverAt);
    return at >= since && at <= now;
  });
  const did = activity.filter((a) => new Date(a.at) >= since && (privateData || (a.kind === "did" && a.source !== undefined && ORGANISER_KINDS.has(a.source))));
  const newMail = mail?.filter((t) => new Date(t.lastAt) >= since) ?? null;
  return {
    window: `the last ${hours} hours (since ${when(since)})`,
    remindersThatWentOff: wentOff.map((r) => ({ title: r.title, at: when(new Date(r.deliverAt)) })),
    overdueTasks: shownTasks.filter((t) => t.overdue).map((t) => ({ title: t.title, due: t.dueText })),
    waitingInNeedsYou: privateData ? cards.map((c) => c.title) : { count: cards.length },
    ...(hidden > 0 ? { notShownHere: `${hidden} reminders and tasks made from your email or calendar, which aren't included in this reply` } : {}),
    whatAidraDid: did.slice(0, 15).map((a) => ({ what: a.summary, when: a.when, kind: a.kind })),
    ...(newMail
      ? {
          newMail: {
            total: newMail.length,
            actNow: newMail.filter((t) => t.bucket === "act_now").slice(0, 5).map((t) => ({ subject: t.subject, from: t.from, why: t.reason })),
            reply: newMail.filter((t) => t.bucket === "reply").slice(0, 5).map((t) => ({ subject: t.subject, from: t.from })),
            waitingOn: newMail.filter((t) => t.bucket === "waiting_on").length,
            readLater: newMail.filter((t) => t.bucket === "read_later").length,
          },
        }
      : privateData
        ? { note: "Gmail isn't connected, so there's no mail in this catch-up." }
        : { note: "Email and calendar aren't included in this reply." }),
  };
}
