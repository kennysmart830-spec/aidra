// End-to-end test of the pre-meeting brief (idea 2) and "while you were away" catch-up (idea 3). See docs/TESTING.md.
// Needs the app running with AI_GATEWAY_API_KEY and OPENROUTER_API_KEY (any value) and AIDRA_TEST_AI_URL pointing at
// scripts/fake-ai.mjs, the fake Google Calendar and fake Gmail, and the seeded calendar test user (cal-test-token).
// The database comes from DATABASE_URL.
import { execFileSync } from "node:child_process";

const base = process.env.AIDRA_URL ?? "http://localhost:3124";
const fakeAi = process.env.FAKE_AI ?? "http://localhost:4466";
const fakeGoogle = process.env.FAKE_GOOGLE ?? "http://localhost:4455";
const fakeGmail = process.env.FAKE_GMAIL ?? "http://localhost:4477";
const dbUrl = process.env.DATABASE_URL ?? "postgresql://postgres@127.0.0.1:5433/aidra_test";
const token = process.env.TOKEN_CAL ?? "cal-test-token";
const calUser = "33333333-3333-4333-8333-333333333333";

let failures = 0;
const check = (name, ok, extra = "") => {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${extra ? "  " + extra : ""}`);
  if (!ok) failures++;
};
const sql = (q) => execFileSync("psql", [dbUrl, "-qtA", "-c", q]).toString().trim();
const api = (path, init = {}) => fetch(base + path, { ...init, headers: { "content-type": "application/json", authorization: `Bearer ${token}` } });
const conversationId = crypto.randomUUID();
const say = async (text, conversation = conversationId) =>
  (await (await api("/api/assistant?stream=0", { method: "POST", body: JSON.stringify({ conversationId: conversation, text }) })).json()).message?.text ?? "";
const toolResult = (reply) => {
  const i = reply.indexOf("Tool said: ");
  try { return i === -1 ? null : JSON.parse(reply.slice(i + 11)); } catch { return null; }
};
const mode = (m) => fetch(fakeAi + "/__mode", { method: "POST", body: JSON.stringify(m) });
const aiLog = async () => (await fetch(fakeAi + "/__log")).json();

for (let i = 0; i < 40; i++) {
  try { await fetch(base + "/api/brain"); break; } catch { await new Promise((r) => setTimeout(r, 500)); }
}
await api("/api/me", { method: "PATCH", body: JSON.stringify({ timeZone: "Europe/London" }) });
// The calendar user also has Gmail for this test.
sql(`update accounts set scope = scope || ' https://www.googleapis.com/auth/gmail.readonly' where user_id = '${calUser}' and scope not like '%gmail%'`);

// A meeting in 30 minutes with Ada; another later with Femi; mail with both and with someone else.
const inMin = (m) => new Date(Date.now() + m * 60_000).toISOString();
await fetch(fakeGoogle + "/__seed", {
  method: "POST",
  headers: { authorization: "Bearer test-google-token", "content-type": "application/json" },
  body: JSON.stringify({
    events: [
      {
        id: "q1review", summary: "Q1 review", start: { dateTime: inMin(30) }, end: { dateTime: inMin(90) }, organizer: { self: true },
        attendees: [{ email: "me@example.com", self: true, responseStatus: "accepted" }, { email: "ada@partner.com", displayName: "Ada Obi", responseStatus: "accepted" }],
        hangoutLink: "https://meet.google.com/abc-defg-hij",
      },
      { id: "femi1", summary: "Femi catch-up", start: { dateTime: inMin(240) }, end: { dateTime: inMin(270) }, organizer: { self: false }, attendees: [{ email: "me@example.com", self: true }, { email: "femi@x.com" }] },
    ],
  }),
});
const me = "me@example.com";
await fetch(fakeGmail + "/__seed", {
  method: "POST",
  body: JSON.stringify({
    profile: me,
    threads: [
      { id: "adaq1", messages: [{ id: "a1", from: "Ada Obi <ada@partner.com>", to: me, subject: "Q1 numbers", snippet: "Can you bring the revenue split?", minutesAgo: 300 }] },
      { id: "femi", messages: [{ id: "f1", from: "Femi <femi@x.com>", to: me, subject: "Lunch", snippet: "Friday?", minutesAgo: 60 }] },
      { id: "news", messages: [{ id: "n1", from: "News <news@brew.com>", to: me, subject: "Top stories", snippet: "Markets", minutesAgo: 30, headers: { "List-Unsubscribe": "<mailto:u@x.com>" } }] },
    ],
  }),
});
await api("/api/tasks", { method: "POST", body: JSON.stringify({ title: "Send Ada the revenue split" }) });
await api("/api/tasks", { method: "POST", body: JSON.stringify({ title: "Book the dentist" }) });

// 1. Brief for the next meeting (Claude, a brain that doesn't train on data)
await mode({ claude: "ok", backup: "ok", openrouter: "ok" });
let reply = await say('Prepare me for my next meeting. TOOL meeting_brief {}');
let brief = toolResult(reply);
check("the brief is for the next meeting", brief?.meeting?.title === "Q1 review" && brief.meeting.startsInMinutes >= 28 && brief.meeting.startsInMinutes <= 31 && brief.meeting.videoLink === true, JSON.stringify(brief?.meeting));
const ada = brief?.people?.[0];
check("…lists the other people, not the user", brief?.people?.length === 1 && ada?.email === "ada@partner.com" && ada?.name === "Ada Obi", JSON.stringify(brief?.people));
check("…with recent emails with them only", ada?.recentEmails?.length === 1 && ada.recentEmails[0].subject === "Q1 numbers" && ada.recentEmails[0].lastFrom === "Ada Obi", JSON.stringify(ada?.recentEmails));
check("…and the user's open tasks that mention them", ada?.yourOpenTasks?.map((t) => t.title).join() === "Send Ada the revenue split", JSON.stringify(ada?.yourOpenTasks));
reply = await say('TOOL meeting_brief {"event_id":"femi1"}');
brief = toolResult(reply);
check("a named meeting can be briefed too", brief?.meeting?.title === "Femi catch-up" && brief.people[0].recentEmails[0].subject === "Lunch", JSON.stringify(brief?.meeting));
reply = await say('TOOL meeting_brief {"event_id":"../etc"}');
check("a bad event id is refused plainly", toolResult(reply)?.error?.includes("isn't valid"), reply.slice(0, 160));

// 2. Catch-up (private brain): mail, reminders that went off, overdue tasks
sql(`insert into reminders (user_id, title, remind_at, payload) values ('${calUser}', 'Call the bank', now() - interval '2 hours', '"self"')`);
sql(`insert into tasks (user_id, title, due_at) values ('${calUser}', 'Overdue thing', now() - interval '1 day')`);
reply = await say('Catch me up. TOOL catch_up {"hours":24}');
let cu = toolResult(reply);
check("catch-up covers the window asked for", cu?.window?.startsWith("the last 24 hours"), cu?.window);
check("…with new mail by group", cu?.newMail?.total === 3 && cu.newMail.readLater === 1, JSON.stringify(cu?.newMail));
check("…reminders that went off and overdue tasks", cu?.remindersThatWentOff?.some((r) => r.title === "Call the bank") && cu?.overdueTasks?.some((t) => t.title === "Overdue thing"), JSON.stringify([cu?.remindersThatWentOff, cu?.overdueTasks]));
reply = await say('TOOL catch_up {"hours":500}');
check("a window over a week is refused plainly", toolResult(reply)?.error?.includes("1 to 168"), reply.slice(0, 160));

// 3. Privacy: a brain that may train on data (OpenRouter's free models here) gets no meeting brief, and a catch-up
// without mail, calendar or card titles
// Something on the calendar and a reminder, both done by Aidra, so the free brain's list has both kinds to filter.
await api("/api/calendar/events", { method: "POST", body: JSON.stringify({ title: "Private dentist", start: inMin(600), end: inMin(630) }) });
const tomorrowDay = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London" }).format(new Date(Date.now() + 86_400_000));
// A fresh conversation, nothing private in it: an ordinary reminder.
await say(`TOOL create_reminder {"title":"Water the plants","at":"${tomorrowDay}T10:00"}`, crypto.randomUUID());
// This conversation has read the mail (the brief and catch-up above): what Aidra makes in it is private.
await say(`TOOL create_reminder {"title":"Chase Femi on the contract","at":"${tomorrowDay}T11:00"}`);
await say('TOOL add_task {"title":"Send Ada the revised deck"}');
// A promise taken from mail, overdue.
sql(`insert into tasks (user_id, title, due_at, source) values ('${calUser}', 'Promised Ada the Q3 numbers', now() - interval '1 day', 'email:msg-q3')`);
const privateList = toolResult(await say("TOOL list_tasks {}"));
check(
  "a private brain sees them all",
  JSON.stringify(privateList ?? {}).includes("Q3 numbers") && JSON.stringify(privateList).includes("revised deck") && !privateList.notShownHere,
  JSON.stringify(privateList),
);
await mode({ claude: "down", backup: "down", openrouter: "ok" });
reply = await say('Catch me up. TOOL catch_up {"hours":24}');
let log = (await aiLog()).filter((c) => c.service === "openrouter");
cu = toolResult(reply);
check("a free brain isn't offered the meeting brief", log.length > 0 && !log[0].tools.includes("meeting_brief") && log[0].tools.includes("catch_up"), JSON.stringify(log[0]?.tools));
check(
  "…and its catch-up has no mail, no calendar changes and no card titles",
  cu && !cu.newMail && typeof cu.waitingInNeedsYou === "object" && !Array.isArray(cu.waitingInNeedsYou) && cu.whatAidraDid.every((a) => !/calendar|Moved|Added .* at|Cancelled/.test(a.what)),
  JSON.stringify(cu),
);
check("…but still has the user's reminders and tasks", cu?.remindersThatWentOff?.some((r) => r.title === "Call the bank") && cu?.overdueTasks?.some((t) => t.title === "Overdue thing"));
check("…including what Aidra did with them, without the calendar change", cu?.whatAidraDid?.some((a) => a.what.startsWith("Reminder set: Water the plants")) && !cu?.whatAidraDid?.some((a) => a.what.includes("dentist")), JSON.stringify(cu?.whatAidraDid));
check(
  "…but nothing made from mail: no promise from Gmail, no reminder or task Aidra made after reading mail (only a count)",
  cu &&
    !JSON.stringify(cu).includes("Q3 numbers") &&
    !JSON.stringify(cu).includes("Femi") &&
    !JSON.stringify(cu).includes("revised deck") &&
    /^\d+ reminders and tasks made from your email or calendar/.test(cu.notShownHere ?? ""),
  JSON.stringify(cu),
);
let listed = toolResult(await say("TOOL list_tasks {}"));
check(
  "a free brain's task list leaves out tasks from mail, saying how many",
  listed && !JSON.stringify(listed).includes("Q3 numbers") && !JSON.stringify(listed).includes("revised deck") && /^2 more made from your email/.test(listed.notShownHere ?? ""),
  JSON.stringify(listed),
);
listed = toolResult(await say("TOOL list_reminders {}"));
check(
  "…and so does its reminder list",
  listed && listed.reminders.some((r) => r.title === "Water the plants") && !JSON.stringify(listed).includes("Femi") && /^1 more/.test(listed.notShownHere ?? ""),
  JSON.stringify(listed),
);
await mode({ claude: "ok", backup: "ok", openrouter: "ok" });

console.log(failures === 0 ? "ALL PASSED" : `${failures} FAILED`);
process.exit(failures === 0 ? 0 : 1);
