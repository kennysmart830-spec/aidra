// End-to-end test: asking Aidra to add, move and cancel events. See docs/TESTING.md.
// Needs: the app running with both test switches (fake Google Calendar and fake AI),
// scripts/fake-google-calendar.mjs on 4455, scripts/fake-ai.mjs on 4466, and the
// seeded calendar test users. The fake AI asks for whichever tool the message names
// ("TOOL <name> <json>"), so this tests the real server path: tool call, autonomy
// door, Google, "Needs you" and the answer back.
import { randomUUID } from "node:crypto";

const base = process.env.AIDRA_URL ?? "http://localhost:3124";
const fakeGoogle = process.env.FAKE_GOOGLE ?? "http://localhost:4455";
const fakeAi = process.env.FAKE_AI ?? "http://localhost:4466";
const token = process.env.TOKEN_A ?? "cal-test-token";
const noCalendarToken = process.env.TOKEN_B ?? "no-cal-token";
const tz = "Europe/London";

let failures = 0;
const check = (name, ok, extra = "") => {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${extra ? "  " + extra : ""}`);
  if (!ok) failures++;
};
const api = (t) => (path, init = {}) =>
  fetch(base + path, { ...init, headers: { "content-type": "application/json", authorization: `Bearer ${t}`, ...(init.headers ?? {}) } });
const me = api(token);
const google = (path, init = {}) =>
  fetch(fakeGoogle + path, { ...init, headers: { authorization: "Bearer test-google-token", "content-type": "application/json" } });
const conversationId = randomUUID();
const say = async (t, text) => {
  const res = await api(t)("/api/assistant?stream=0", { method: "POST", body: JSON.stringify({ conversationId, text }) });
  const body = await res.json();
  return body.message?.text ?? JSON.stringify(body);
};
const tool = (name, input) => `Please do this. TOOL ${name} ${JSON.stringify(input)}`;

// Tomorrow in London, and a time on it (London is on UTC in winter, BST in summer).
const tomorrow = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(Date.now() + 86_400_000));
const offsetHours = Number(new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "numeric", hourCycle: "h23" }).format(new Date(`${tomorrow}T12:00:00Z`))) - 12;
const at = (h, m) => new Date(Date.UTC(...tomorrow.split("-").map((v, i) => (i === 1 ? Number(v) - 1 : Number(v))), h - offsetHours, m)).toISOString();

for (let i = 0; i < 40; i++) {
  try { await fetch(base + "/api/brain"); break; } catch { await new Promise((r) => setTimeout(r, 500)); }
}
await me("/api/me", { method: "PATCH", body: JSON.stringify({ timeZone: tz }) });
await fetch(fakeAi + "/__mode", { method: "POST", body: JSON.stringify({ claude: "ok", backup: "ok", openrouter: "ok" }) });
await google("/__seed", {
  method: "POST",
  body: JSON.stringify({
    events: [
      { id: "gym", summary: "Gym", start: { dateTime: at(7, 0) }, end: { dateTime: at(8, 0) }, organizer: { self: true } },
      { id: "board", summary: "Board call", start: { dateTime: at(15, 0) }, end: { dateTime: at(16, 0) }, organizer: { self: true },
        attendees: [{ email: "me@example.com", self: true, responseStatus: "accepted" }, { email: "chair@example.com", responseStatus: "accepted" }] },
    ],
  }),
});
const needsYouTitles = async () => (await (await me("/api/needs-you")).json()).items.map((i) => i.title);

// 1. Looking things up
let reply = await say(token, tool("list_events", { date: tomorrow }));
check("Aidra lists tomorrow's events with their ids", reply.includes('"id":"gym"') && reply.includes('"id":"board"') && reply.includes('"start":"07:00"'), reply.slice(0, 160));
// Simple-looking requests try the fast model first (reminder and task tools only), which hands calendar work to
// the advanced model; the advanced model's request is the one with the calendar tools.
const calls = (await (await fetch(fakeAi + "/__log")).json()).filter((c) => !String(c.model).includes("haiku"));
check(
  "the calendar tools are offered to Claude, with reminders, tasks, the meeting brief, catch-up, decision search and the time audit (no mail tools without Gmail)",
  calls[0]?.tools?.join(",") === "list_events,create_event,move_event,cancel_event,create_reminder,list_reminders,snooze_reminder,complete_reminder,add_task,list_tasks,complete_task,meeting_brief,catch_up,search_decisions,time_audit",
  JSON.stringify(calls[0]?.tools),
);

// 2. A private event is added at once
reply = await say(token, tool("create_event", { title: "Focus time", start: `${tomorrow}T10:00`, duration_minutes: 60 }));
check("a private event is added at once", reply.includes('"status":"done"') && reply.includes("Added Focus time at 10:00"), reply.slice(0, 160));
let log = await (await google("/__log")).json();
check("Google was asked to add it", log.some((l) => l.startsWith("POST /calendars/primary/events")));

// 3. An event with a guest waits for approval
reply = await say(token, tool("create_event", { title: "Lunch with Ada", start: `${tomorrow}T12:30`, attendees: ["ada@example.com"] }));
check("an event with a guest waits for your OK", reply.includes("waiting_for_approval"), reply.slice(0, 160));
check("…as a Needs you card", (await needsYouTitles()).includes("Add Lunch with Ada with ada@example.com?"));

// 3b. The same requests sent twice don't make the change twice
const postsBefore = (await (await google("/__log")).json()).filter((l) => l.startsWith("POST /calendars/primary/events")).length;
reply = await say(token, tool("create_event", { title: "Focus time", start: `${tomorrow}T10:00`, duration_minutes: 60 }));
const postsAfter = (await (await google("/__log")).json()).filter((l) => l.startsWith("POST /calendars/primary/events")).length;
check("adding the same event again changes nothing", reply.includes('"status":"already_done"') && postsAfter === postsBefore, reply.slice(0, 160));
reply = await say(token, tool("create_event", { title: "Lunch with Ada", start: `${tomorrow}T12:30`, attendees: ["ada@example.com"] }));
check("asking again for a change that waits makes no second card", reply.includes("already_waiting_for_approval") && (await needsYouTitles()).filter((t) => t === "Add Lunch with Ada with ada@example.com?").length === 1, reply.slice(0, 160));

// 4. Moving a private event keeps its length
reply = await say(token, tool("move_event", { event_id: "gym", start: `${tomorrow}T18:00` }));
const gym = await (await google("/calendars/primary/events/gym")).json();
check("a private event is moved at once, keeping its length", reply.includes("Moved Gym to 18:00") && gym.start?.dateTime === at(18, 0) && gym.end?.dateTime === at(19, 0), JSON.stringify(gym.start));

// 5. Cancelling a meeting with guests waits for approval
reply = await say(token, tool("cancel_event", { event_id: "board" }));
const board = await google("/calendars/primary/events/board");
check("cancelling a meeting with guests waits for your OK", reply.includes("waiting_for_approval") && board.status === 200, reply.slice(0, 160));
check("…as a Needs you card", (await needsYouTitles()).includes("Cancel Board call?"));

// 6. Mistakes come back as plain reasons, and nothing changes
reply = await say(token, tool("move_event", { event_id: "nope", start: `${tomorrow}T18:00` }));
check("an unknown event gives a clear reason", reply.includes("No event with that id"), reply.slice(0, 160));
reply = await say(token, tool("create_event", { title: "Late", start: "2020-01-01T10:00" }));
check("a time in the past is refused", reply.includes("already passed"), reply.slice(0, 160));

// 7. A private cancellation happens at once
reply = await say(token, tool("cancel_event", { event_id: "gym" }));
check("a private event is cancelled at once", reply.includes("Cancelled Gym") && (await google("/calendars/primary/events/gym")).status === 404, reply.slice(0, 160));

// 8. Every change is in the activity log for Undo later (checked through the sync log)
const sync = await (await me("/api/sync?after=0")).json();
const activity = (sync.events ?? sync.changes ?? []).filter((e) => e.data?.kind === "activity").map((e) => e.data.summary);
check("the changes are logged as activity", ["Added Focus time", "Moved Gym", "Cancelled Gym"].every((s) => activity.some((a) => a.startsWith(s))), JSON.stringify(activity));

// 9. Focus time: added as a protected block, and a clash moves the other event, not the focus block
reply = await say(token, tool("create_event", { title: "Focus time", start: `${tomorrow}T13:00`, duration_minutes: 120, focus: true }));
check("Aidra adds focus time at once", reply.includes("Added Focus time at 13:00"), reply.slice(0, 160));
const listed = await say(token, tool("list_events", { date: tomorrow }));
check("the focus block is marked as protected", /"title":"Focus time"[^}]*"protectedFocus":true/.test(listed), listed.slice(0, 300));
reply = await say(token, tool("create_event", { title: "Deep work", start: `${tomorrow}T13:00`, focus: true, attendees: ["ada@example.com"] }));
check("a focus block can't have guests", reply.includes("can't have guests"), reply.slice(0, 160));

// 9b. A tool round sends Claude's whole turn back (its signed thinking block too) with the same
// tools; the fake AI refuses anything else, as the real API does. After 6 rounds Aidra stops
// the tool calls with tool_choice "none", without changing the tools.
await fetch(fakeAi + "/__mode", { method: "POST", body: JSON.stringify({}) });
reply = await say(token, "TOOLLOOP keep checking");
const loop = await (await fetch(fakeAi + "/__log")).json();
const claudeCalls = loop.filter((c) => c.service === "claude");
check(
  "after 6 tool rounds Aidra answers, keeping the same tools",
  claudeCalls.length === 7 &&
    claudeCalls.every((c) => c.tools?.length === 13) &&
    claudeCalls.slice(0, 6).every((c) => c.toolChoice === "auto") &&
    claudeCalls[6].toolChoice === "none" &&
    reply.startsWith("Tool said:"),
  JSON.stringify(claudeCalls.map((c) => c.toolChoice)) + " " + reply.slice(0, 80),
);
check("no brain failed or handed over during the tool rounds", loop.every((c) => c.service === "claude"), JSON.stringify(loop.map((c) => c.service)));

// 10. Without a calendar, no tools are offered
await fetch(fakeAi + "/__mode", { method: "POST", body: JSON.stringify({}) });
reply = await say(noCalendarToken, tool("create_event", { title: "X", start: `${tomorrow}T10:00` }));
const noCalCalls = await (await fetch(fakeAi + "/__log")).json();
check(
  "a user without a calendar gets no calendar tools (only reminders and tasks)",
  !noCalCalls[0]?.tools?.includes("create_event") && noCalCalls[0]?.tools?.includes("create_reminder") && !reply.includes("Tool said"),
  JSON.stringify(noCalCalls[0]),
);

console.log(failures === 0 ? "ALL PASSED" : `${failures} FAILED`);
process.exit(failures === 0 ? 0 : 1);
