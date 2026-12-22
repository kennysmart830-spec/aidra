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
check("…and a model that failed rests for a minute (not asked again)", log.length === 1 && log[0]?.model === "gemini-2.5-flash", log.map((c) => c.model).join(","));
await mode({ unavailable: [] });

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

// 4. Mail tools when Gmail is connected
await say("Hello", mailToken);
log = await calls();
check("a user with Gmail gets the mail tools", log.at(-1)?.tools.includes("inbox_overview") && log.at(-1)?.tools.includes("find_promises"), JSON.stringify(log.at(-1)?.tools));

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

console.log(failures === 0 ? "ALL PASSED" : `${failures} FAILED`);
process.exit(failures === 0 ? 0 : 1);
