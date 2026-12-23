// End-to-end test of "undo anything for 24 hours" (idea 5). See docs/TESTING.md.
// Needs the app running with GEMINI_API_KEY (any value) and AIDRA_TEST_AI_URL pointing at scripts/fake-ai.mjs,
// the fake Google Calendar (AIDRA_TEST_GOOGLE_API), and the seeded test users: no-cal-token (no calendar),
// cal-test-token (calendar), mail-test-token (another user). The database comes from DATABASE_URL.
import { execFileSync } from "node:child_process";

const base = process.env.AIDRA_URL ?? "http://localhost:3124";
const fakeAi = process.env.FAKE_AI ?? "http://localhost:4466";
const fakeGoogle = process.env.FAKE_GOOGLE ?? "http://localhost:4455";
const dbUrl = process.env.DATABASE_URL ?? "postgresql://postgres@127.0.0.1:5433/aidra_test";
const token = process.env.TOKEN_B ?? "no-cal-token";
const calToken = process.env.TOKEN_CAL ?? "cal-test-token";
const otherToken = process.env.TOKEN_MAIL ?? "mail-test-token";

let failures = 0;
const check = (name, ok, extra = "") => {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${extra ? "  " + extra : ""}`);
  if (!ok) failures++;
};
const sql = (q) => execFileSync("psql", [dbUrl, "-qtA", "-c", q]).toString().trim();
const api = (path, t = token, init = {}) =>
  fetch(base + path, { ...init, headers: { "content-type": "application/json", authorization: `Bearer ${t}`, ...(init.headers ?? {}) } });
const conversationId = crypto.randomUUID();
const say = async (text) =>
  (await (await api("/api/assistant?stream=0", token, { method: "POST", body: JSON.stringify({ conversationId, text }) })).json()).message?.text ?? "";
const tool = (name, input) => `Please. TOOL ${name} ${JSON.stringify(input)}`;
const activity = async (t = token) => (await (await api("/api/activity", t)).json()).activity;
const undo = (id, t = token) => api(`/api/activity/${id}/undo`, t, { method: "POST" });
const tomorrow = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London" }).format(new Date(Date.now() + 86_400_000));

for (let i = 0; i < 40; i++) {
  try { await fetch(base + "/api/brain"); break; } catch { await new Promise((r) => setTimeout(r, 500)); }
}
await fetch(fakeAi + "/__mode", { method: "POST", body: JSON.stringify({ gemini: "ok", openrouter: "ok", unavailable: [] }) });

// 1. A reminder Aidra set can be undone, once, for 24 hours
await say(tool("create_reminder", { title: "Call the bank", at: `${tomorrow}T10:00` }));
let list = await activity();
let item = list.find((a) => a.summary.startsWith("Reminder set: Call the bank"));
check("Activity offers Undo on a reminder Aidra set, with until when", Boolean(item?.undoUntil), JSON.stringify(item));
let res = await undo(item.id);
check("Undo works", res.ok, String(res.status));
const reminders = (await (await api("/api/reminders")).json()).reminders;
check("…and the reminder is gone", !reminders.some((r) => r.title === "Call the bank"), JSON.stringify(reminders.map((r) => r.title)));
list = await activity();
check("…the action shows as undone, with no second Undo", list.find((a) => a.id === item.id)?.undone === true && !list.find((a) => a.id === item.id)?.undoUntil);
check("…and the undo itself is in Activity", list.some((a) => a.summary === `Undid: ${item.summary}`));
res = await undo(item.id);
check("undoing twice is refused", res.status === 409, String(res.status));

// 2. Tasks: added, then finished
await say(tool("add_task", { title: "Send the Q1 deck" }));
const added = (await activity()).find((a) => a.summary.startsWith("Task added: Send the Q1 deck"));
await undo(added.id);
let tasks = (await (await api("/api/tasks")).json()).tasks;
check("undoing an added task removes it", !tasks.some((t) => t.title === "Send the Q1 deck"));
await say(tool("add_task", { title: "Book flights" }));
tasks = (await (await api("/api/tasks")).json()).tasks;
const flights = tasks.find((t) => t.title === "Book flights");
await say(tool("complete_task", { task_id: flights.id }));
const finished = (await activity()).find((a) => a.summary === "Task marked done");
await undo(finished.id);
tasks = (await (await api("/api/tasks")).json()).tasks;
check("undoing 'done' puts the task back on the list", tasks.some((t) => t.id === flights.id));

// 3. Snooze undone: back to the time it had
await say(tool("create_reminder", { title: "Stand-up", at: `${tomorrow}T08:15` }));
let r = (await (await api("/api/reminders")).json()).reminders.find((x) => x.title === "Stand-up");
const before = r.remindAt;
await say(tool("snooze_reminder", { reminder_id: r.id, option: "1h" }));
const moved = (await (await api("/api/reminders")).json()).reminders.find((x) => x.title === "Stand-up");
check("(the snooze really moved it first)", moved && moved.remindAt !== before, `${moved?.remindAt} vs ${before}`);
const snoozed = (await activity()).find((a) => a.summary.startsWith("Snoozed Stand-up"));
await undo(snoozed.id);
r = (await (await api("/api/reminders")).json()).reminders.find((x) => x.title === "Stand-up");
check("undoing a snooze restores the reminder's time", r?.remindAt === before, `${r?.remindAt} vs ${before}`);

// 3b. Two taps (or two devices) at once: undone exactly once
await say(tool("create_reminder", { title: "Race", at: `${tomorrow}T13:00` }));
const race = (await activity()).find((a) => a.summary.startsWith("Reminder set: Race"));
const both = await Promise.all([undo(race.id), undo(race.id)]);
const undos = (await activity()).filter((a) => a.summary === `Undid: ${race.summary}`);
check("two undos at once: one works, one is refused, one entry in Activity", both.map((x) => x.status).sort().join(",") === "200,409" && undos.length === 1, both.map((x) => x.status).join(","));

// 4. After 24 hours the option ends
await say(tool("create_reminder", { title: "Old one", at: `${tomorrow}T11:00` }));
const old = (await activity()).find((a) => a.summary.startsWith("Reminder set: Old one"));
sql(`update actions set created_at = now() - interval '24 hours 1 minute' where id = '${old.id}'`);
check("after 24 hours there is no Undo", !(await activity()).find((a) => a.id === old.id)?.undoUntil);
res = await undo(old.id);
check("…and undoing is refused", res.status === 409, String(res.status));

// 5. Nobody can undo someone else's action
await say(tool("create_reminder", { title: "Private", at: `${tomorrow}T12:00` }));
const mine = (await activity()).find((a) => a.summary.startsWith("Reminder set: Private"));
res = await undo(mine.id, otherToken);
check("another user's action can't be undone (looks like it doesn't exist)", res.status === 404, String(res.status));
check("…and it is still undoable by its owner", Boolean((await activity()).find((a) => a.id === mine.id)?.undoUntil));

// 6. Calendar: an event Aidra added is removed again
res = await api("/api/calendar/events", calToken, {
  method: "POST",
  body: JSON.stringify({ title: "Undo me", start: `${tomorrow}T15:00:00Z`, end: `${tomorrow}T15:30:00Z` }),
});
const created = (await res.json()).event;
const calItem = (await activity(calToken)).find((a) => a.summary.startsWith("Added Undo me"));
check("a calendar change can be undone", res.ok && Boolean(calItem?.undoUntil) && !calItem?.undoNotifiesOthers, JSON.stringify(calItem));
res = await undo(calItem.id, calToken);
const fakeLog = await (await fetch(fakeGoogle + "/__log", { headers: { authorization: "Bearer test-google-token" } })).json().catch(() => []);
check(
  "…undoing deletes the event, without notifying anyone",
  res.ok && JSON.stringify(fakeLog).includes(`DELETE`) && JSON.stringify(fakeLog).includes(created?.id ?? "?") && JSON.stringify(fakeLog).includes("sendUpdates=none"),
  `${res.status} ${JSON.stringify(fakeLog).slice(-300)}`,
);

// 7. Never over a later change: if the item changed since, Undo refuses and leaves it alone
await say(tool("create_reminder", { title: "Changed later", at: `${tomorrow}T14:00` }));
const changed = (await activity()).find((a) => a.summary.startsWith("Reminder set: Changed later"));
const later = (await (await api("/api/reminders")).json()).reminders.find((x) => x.title === "Changed later");
await api(`/api/reminders/${later.id}`, token, { method: "POST", body: JSON.stringify({ action: "snooze", option: "1h" }) }); // the user's own change
res = await undo(changed.id);
let body = await res.json();
check("a reminder changed since isn't undone (plain reason)", res.status === 409 && body.error === "This has changed since, so I left it alone.", `${res.status} ${body.error}`);
check("…the reminder is left as the user set it", (await (await api("/api/reminders")).json()).reminders.some((x) => x.id === later.id));
check("…and Undo stays offered (nothing was used up)", Boolean((await activity()).find((a) => a.id === changed.id)?.undoUntil));

await say(tool("add_task", { title: "Finished by hand" }));
const handTask = (await activity()).find((a) => a.summary.startsWith("Task added: Finished by hand"));
const handId = (await (await api("/api/tasks")).json()).tasks.find((t) => t.title === "Finished by hand").id;
await api(`/api/tasks/${handId}`, token, { method: "POST", body: JSON.stringify({ action: "done" }) });
res = await undo(handTask.id);
check("a task finished since isn't undone", res.status === 409, String(res.status));

res = await api("/api/calendar/events", calToken, {
  method: "POST",
  body: JSON.stringify({ title: "Moved later", start: `${tomorrow}T16:00:00Z`, end: `${tomorrow}T16:30:00Z` }),
});
const movedLater = (await res.json()).event;
const addedItem = (await activity(calToken)).find((a) => a.summary.startsWith("Added Moved later"));
await api(`/api/calendar/events/${movedLater.id}`, calToken, { method: "PATCH", body: JSON.stringify({ start: `${tomorrow}T17:00:00Z`, end: `${tomorrow}T17:30:00Z` }) });
res = await undo(addedItem.id, calToken);
check("an event moved since isn't removed by undoing its 'added'", res.status === 409, String(res.status));

// 8. Undoing a cancel restores the same event (its id, guests and replies), not a new one
res = await api("/api/calendar/events", calToken, {
  method: "POST",
  body: JSON.stringify({ title: "Bring back", start: `${tomorrow}T18:00:00Z`, end: `${tomorrow}T18:30:00Z` }),
});
const bringBack = (await res.json()).event;
await api(`/api/calendar/events/${bringBack.id}`, calToken, { method: "DELETE" });
const cancelItem = (await activity(calToken)).find((a) => a.summary === "Cancelled Bring back");
const logBefore = (await (await fetch(fakeGoogle + "/__log", { headers: { authorization: "Bearer test-google-token" } })).json()).length;
res = await undo(cancelItem.id, calToken);
const newCalls = (await (await fetch(fakeGoogle + "/__log", { headers: { authorization: "Bearer test-google-token" } })).json()).slice(logBefore);
check(
  "undoing a cancel restores the same event (no new event, no new invitations)",
  res.ok && newCalls.some((c) => c.startsWith(`PATCH /calendars/primary/events/${bringBack.id}`)) && !newCalls.some((c) => c.startsWith("POST /calendars/primary/events")),
  `${res.status} ${JSON.stringify(newCalls)}`,
);

console.log(failures === 0 ? "ALL PASSED" : `${failures} FAILED`);
process.exit(failures === 0 ? 0 : 1);
