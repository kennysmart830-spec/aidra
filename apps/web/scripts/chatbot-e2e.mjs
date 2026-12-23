import { execFileSync } from "node:child_process";
// End-to-end test of the chatbot with Gemini and OpenRouter (free models): model rotation, and real
// tools (reminders, tasks, mail) on every brain. See docs/TESTING.md.
// Needs: the app running with GEMINI_API_KEY and OPENROUTER_API_KEY set (any value) and AIDRA_TEST_AI_URL
// pointing at scripts/fake-ai.mjs (4466), plus the seeded test users (no-cal-token: no calendar, no Gmail;
// mail-test-token: Gmail).
const base = process.env.AIDRA_URL ?? "http://localhost:3124";
const fakeAi = process.env.FAKE_AI ?? "http://localhost:4466";
const token = process.env.TOKEN_B ?? "no-cal-token";
const mailToken = process.env.TOKEN_MAIL ?? "mail-test-token";

let failures = 0;
const check = (name, ok, extra = "") => {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${extra ? "  " + extra : ""}`);
  if (!ok) failures++;
};
const conversationId = crypto.randomUUID();
const say = async (text, t = token) => {
  const res = await fetch(base + "/api/assistant?stream=0", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${t}` },
    body: JSON.stringify({ conversationId, text }),
  });
  return (await res.json()).message?.text ?? "";
};
const mode = (m) => fetch(fakeAi + "/__mode", { method: "POST", body: JSON.stringify(m) });
const calls = async () => (await (await fetch(fakeAi + "/__log")).json()).filter((c) => c.service === "gemini" || c.service === "openrouter");
const tool = (name, input) => `Please. TOOL ${name} ${JSON.stringify(input)}`;
const tomorrow = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(Date.now() + 86_400_000));

for (let i = 0; i < 40; i++) {
  try { await fetch(base + "/api/brain"); break; } catch { await new Promise((r) => setTimeout(r, 500)); }
}
await fetch(base + "/api/me", { method: "PATCH", headers: { "content-type": "application/json", authorization: `Bearer ${token}` }, body: JSON.stringify({ timeZone: "Europe/London", sleepHour: 23, wakeHour: 7 }) });

// 1. Gemini answers
await mode({ gemini: "ok", openrouter: "ok", unavailable: [] });
let reply = await say("Good morning");
let log = await calls();
check("Gemini answers", reply === "Here is a full answer from Gemini." && log[0]?.model === "gemini-3.5-flash", `${reply} | ${log[0]?.model}`);
check("…with the reminder and task tools, and no calendar or mail tools when those aren't connected", ["create_reminder", "list_reminders", "add_task", "list_tasks"].every((n) => log[0]?.tools.includes(n)) && !log[0]?.tools.includes("list_events") && !log[0]?.tools.includes("inbox_overview"), JSON.stringify(log[0]?.tools));

// 2. Rotation: models the account can't use are skipped at once
await mode({ unavailable: ["gemini-3.5-flash", "gemini-3-flash"] });
reply = await say("Anything new?");
log = await calls();
check("models the account can't use are skipped, the next one answers", reply === "Here is a full answer from Gemini." && log.map((c) => c.model).join(",") === "gemini-3.5-flash,gemini-3-flash,gemini-2.5-flash", log.map((c) => c.model).join(","));
await mode({}); // clears the call log, keeps the modes
reply = await say("And now?");
log = await calls();
check("…and a model that failed isn't asked again", log.length === 1 && log[0]?.model === "gemini-2.5-flash", log.map((c) => c.model).join(","));
await mode({ unavailable: [] });
reply = await say("And now, with those models back?");
log = await calls();
check("…a model that doesn't exist on the account rests a day, not a minute", log.length === 1 && log[0]?.model === "gemini-2.5-flash", log.map((c) => c.model).join(","));

// 3. Real tools through Gemini
reply = await say(tool("create_reminder", { title: "Call the bank", at: `${tomorrow}T10:00` }));
check("the chatbot sets a real reminder", reply.includes("Tool said:") && reply.includes("Reminder set: Call the bank"), reply.slice(0, 160));
const reminders = (await (await fetch(base + "/api/reminders", { headers: { authorization: `Bearer ${token}` } })).json()).reminders;
check("…which is really there", reminders.some((r) => r.title === "Call the bank"), String(reminders.length));
reply = await say(tool("create_reminder", { title: "Weekly review", repeat: { freq: "weekly", days: ["mon"], time: "09:00", start: tomorrow } }));
check("…and a repeating one, in plain words", reply.includes("every Monday at 9:00"), reply.slice(0, 200));
reply = await say(tool("add_task", { title: "Send the Q1 deck", due: tomorrow }));
check("the chatbot adds a task", reply.includes("Task added: Send the Q1 deck, due tomorrow"), reply.slice(0, 160));
reply = await say(tool("list_tasks", {}));
check("…and finds it again", reply.includes("Send the Q1 deck"), reply.slice(0, 160));
reply = await say(tool("create_reminder", { title: "Late", at: "2020-01-01T10:00" }));
check("a bad request comes back as a plain reason, nothing set", reply.includes("already passed"), reply.slice(0, 160));

// 3b. The Tasks screen's API and Activity
const api = (path, init = {}) => fetch(base + path, { ...init, headers: { "content-type": "application/json", authorization: `Bearer ${token}` } });
let res = await api("/api/tasks", { method: "POST", body: JSON.stringify({ title: "Bad date", due: "2027-02-30" }) });
check("a task with an impossible due day is refused", res.status === 400);
res = await api("/api/tasks", { method: "POST", body: JSON.stringify({ title: "Water the plants" }) });
const added = (await res.json()).task;
check("the Tasks screen adds a task", res.status === 201 && added?.title === "Water the plants");
res = await api(`/api/tasks/${added.id}`, { method: "POST", body: JSON.stringify({ action: "done" }) });
const open = (await (await api("/api/tasks")).json()).tasks;
check("…and marks it done", res.ok && !open.some((t) => t.id === added.id) && open.some((t) => t.title === "Send the Q1 deck"));
res = await api(`/api/tasks/${added.id}`, { method: "POST", body: JSON.stringify({ action: "done" }) });
check("…only once", res.status === 404);
res = await api("/api/reminders", { method: "POST", body: JSON.stringify({ title: "Stand-up", at: `${tomorrow}T08:15` }) });
const standUp = (await res.json()).reminder;
const londonTime = standUp && new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", hour: "2-digit", minute: "2-digit" }).format(new Date(standUp.remindAt));
check("a reminder time from the screen is in the user's own time zone", res.status === 201 && londonTime === "08:15", londonTime);
const activity = (await (await api("/api/activity")).json()).activity;
check("Activity lists what the chatbot did", activity.some((a) => a.summary.startsWith("Reminder set: Call the bank") && a.kind === "did") && activity.some((a) => a.summary.startsWith("Task added: Send the Q1 deck")), JSON.stringify(activity.map((a) => a.summary)));
check("…but not what the user did themselves", !activity.some((a) => a.summary.includes("Water the plants") || a.summary.includes("Stand-up")));

// 4. Privacy: free tiers may train on what they're sent, so they never get Gmail or Calendar content
await mode({});
await say("What's in my inbox?", mailToken);
log = await calls();
check(
  "a user with Gmail gets no mail tools on a free brain",
  log.length === 1 && !log[0].tools.includes("inbox_overview") && !log[0].tools.includes("find_promises") && log[0].tools.includes("create_reminder"),
  JSON.stringify(log[0]?.tools),
);
check("…and the brain is told it can't read the mail in this reply", log[0]?.system.includes("can't read it in this reply"));
const mailConversation = crypto.randomUUID();
const mailUser = "55555555-5555-4555-8555-555555555555";
const addMessage = (data) =>
  execFileSync("psql", [
    process.env.DATABASE_URL ?? "postgresql://postgres@127.0.0.1:5433/aidra_test", "-q", "-c",
    // The same numbering the app uses (users.sync_seq).
    `with next as (update users set sync_seq = sync_seq + 1 where id = '${mailUser}' returning sync_seq)
     insert into sync_events (user_id, seq, entity, entity_id, op, data)
       select '${mailUser}', next.sync_seq, 'message', gen_random_uuid()::text, 'upsert', '${JSON.stringify(data).replace(/'/g, "''")}'::jsonb from next`,
  ]);
addMessage({ conversationId: mailConversation, role: "user", text: "Anything from the bank?", at: "2026-01-01T09:00:00Z" });
addMessage({ conversationId: mailConversation, role: "assistant", text: "Yes: Zenith Bank wrote about your loan of 4 million naira.", private: true, at: "2026-01-01T09:00:05Z" });
await mode({});
await fetch(base + "/api/assistant?stream=0", {
  method: "POST",
  headers: { "content-type": "application/json", authorization: `Bearer ${mailToken}` },
  body: JSON.stringify({ conversationId: mailConversation, text: "Thanks. Remind me to call them." }),
});
log = await calls();
const history = log[0]?.history.join(" | ") ?? "";
check(
  "an earlier reply that used the mail is withheld from a free brain",
  history.includes("Anything from the bank?") && !history.includes("Zenith") && history.includes("withheld from this AI service"),
  history,
);

// 5. Gemini down: OpenRouter's free models take over
await mode({ gemini: "down" });
reply = await say("Still there?");
log = await calls();
check("with Gemini down, OpenRouter's free models answer", reply === "Here is a full answer from the backup." && log.some((c) => c.service === "openrouter" && c.model.endsWith(":free")), log.map((c) => `${c.service}:${c.model}`).join(","));
await mode({ gemini: "ok" });

// 6. Status check covers Gemini and OpenRouter, with a real tool call
const status = await (await fetch(base + "/api/brain")).json();
check("brain status lists Gemini and OpenRouter", status.shifts?.some((s) => s.label === "Google Gemini") && status.shifts?.some((s) => s.label.startsWith("OpenRouter")), JSON.stringify(status.shifts?.map((s) => s.label)));
check("…and checks their tool calls", status.shifts?.filter((s) => s.working).every((s) => s.detail.includes("(tool call worked)")), JSON.stringify(status.shifts));

// 7. OpenRouter's free daily allowance used up: the whole shift rests until it resets
await mode({ gemini: "down", openrouter: "cap" });
await say("Hello again");
log = await calls();
check("OpenRouter's daily cap stops the rotation at once (one request, not six)", log.filter((c) => c.service === "openrouter").length === 1, log.map((c) => `${c.service}:${c.model}`).join(","));
await mode({ gemini: "down", openrouter: "ok" });
await say("And again");
log = await calls();
check("…and OpenRouter isn't asked again until it resets", !log.some((c) => c.service === "openrouter"), log.map((c) => `${c.service}:${c.model}`).join(","));
await mode({ gemini: "ok", openrouter: "ok" });

// 8. Honest wording: with free AI services connected, sign-in says so
const signInPage = await (await fetch(base + "/sign-in")).text();
check("the sign-in page says plainly that free AI services may see chat (never email or calendar)", signInPage.includes("free AI services") && signInPage.includes("Your email and calendar are never sent to them"));

console.log(failures === 0 ? "ALL PASSED" : `${failures} FAILED`);
process.exit(failures === 0 ? 0 : 1);
