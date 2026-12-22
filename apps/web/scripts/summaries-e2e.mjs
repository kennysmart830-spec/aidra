// End-to-end test: short summaries of long threads (part 1.2 groundwork). See docs/TESTING.md.
// Needs: the app running with the Gmail and AI test switches, scripts/fake-gmail.mjs on 4477,
// scripts/fake-ai.mjs on 4466, the seeded mail test user (mail-test-token) and the calendar test user
// (cal-test-token, without Gmail access), and migration 0007.
const base = process.env.AIDRA_URL ?? "http://localhost:3124";
const fakeGmail = process.env.FAKE_GMAIL ?? "http://localhost:4477";
const fakeAi = process.env.FAKE_AI ?? "http://localhost:4466";
const token = process.env.TOKEN_MAIL ?? "mail-test-token";
const noMailToken = process.env.TOKEN_A ?? "cal-test-token";

let failures = 0;
const check = (name, ok, extra = "") => {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${extra ? "  " + extra : ""}`);
  if (!ok) failures++;
};
const summary = async (id, t = token) => {
  const res = await fetch(`${base}/api/mail/threads/${id}/summary`, { headers: { authorization: `Bearer ${t}` } });
  return { status: res.status, body: await res.json() };
};
const aiMode = (m) => fetch(fakeAi + "/__mode", { method: "POST", body: JSON.stringify(m) });
const aiCalls = async () => (await (await fetch(fakeAi + "/__log")).json()).filter((c) => c.summary !== undefined);

for (let i = 0; i < 40; i++) {
  try { await fetch(base + "/api/brain"); break; } catch { await new Promise((r) => setTimeout(r, 500)); }
}

const me = "mail.tester@gmail.com";
const m = (id, from, body, hours) => ({ id, from, to: me, subject: "Q1 budget", snippet: body.slice(0, 100), body, minutesAgo: Math.round(hours * 60) });
const budget = [
  m("b1", "Ada <ada@example.com>", "The Q1 budget is £40,000. Thoughts?", 50),
  m("b2", "Femi <femi@example.com>", "Marketing needs £5,000 more.", 40),
  m("b3", "Ada <ada@example.com>", "Fine by me. New total £45,000.", 30),
  m("b4", "Femi <femi@example.com>", "Can you approve the £45,000 by Friday?", 20),
];
let threads = [
  { id: "budget", messages: budget },
  { id: "short", messages: [m("s1", "Ada <ada@example.com>", "Lunch on Friday?", 2)] },
  { id: "hiring", messages: [1, 2, 3, 4].map((i) => ({ ...m(`h${i}`, i % 2 ? "Ada <ada@example.com>" : "Femi <femi@example.com>", `Hiring note ${i}.`, 10 - i), subject: "Hiring plan" })) },
  { id: "travel", messages: [1, 2, 3, 4].map((i) => ({ ...m(`t${i}`, "Ada <ada@example.com>", `Travel note ${i}.`, 10 - i), subject: "Travel" })) },
];
const seed = () => fetch(fakeGmail + "/__seed", { method: "POST", body: JSON.stringify({ profile: me, threads }) });
await seed();
await aiMode({ claude: "ok", summary: "ok" });

// 1. Who and what
check("a user without Gmail access gets 'not connected'", (await summary("budget", noMailToken)).status === 409);
check("an unknown thread is 'not found'", (await summary("nope")).status === 404);
check("a bad thread id is refused", (await summary("bad%20id")).status === 404);
let r = await summary("short");
check("a short thread needs no summary, and no AI is asked", r.body.status === "short" && (await aiCalls()).length === 0, JSON.stringify(r.body));

// 2. A long thread
r = await summary("budget");
let calls = await aiCalls();
check(
  "a long thread gets 1 to 3 sentences and what's asked of the user",
  r.body.status === "ready" && r.body.summary === "Ada and Femi wrote about q1 budget." && r.body.askedOfYou === "Reply to Femi." && r.body.cached === false,
  JSON.stringify(r.body),
);
check("…written by Claude Haiku", calls.length === 1 && calls[0].model === "anthropic/claude-haiku-5.5", calls[0]?.model);
r = await summary("budget");
check("an unchanged thread is never summarised twice", r.body.cached === true && (await aiCalls()).length === 1, JSON.stringify(r.body));

// 3. A new message makes a new summary
threads = threads.map((t) => (t.id === "budget" ? { ...t, messages: [...budget, m("b5", "Ada <ada@example.com>", "Approved on my side.", 1)] } : t));
await seed();
r = await summary("budget");
check("a thread with a new message is summarised again", r.body.status === "ready" && r.body.cached === false && r.body.askedOfYou === null, JSON.stringify(r.body));

// 4. Untrustworthy answers give no summary, and aren't paid for twice
await aiMode({ summary: "invent" });
r = await summary("hiring");
check("a summary naming someone not in the thread is dropped", r.body.status === "unavailable" && r.body.reason === "unusable", JSON.stringify(r.body));
await aiMode({ summary: "ok" });
const before = (await aiCalls()).length;
r = await summary("hiring");
check("…and the same version isn't sent to the AI again", r.body.status === "unavailable" && (await aiCalls()).length === before, JSON.stringify(r.body));
await aiMode({ summary: "bad" });
r = await summary("travel");
check("an answer that isn't the JSON asked for gives no summary", r.body.status === "unavailable" && r.body.reason === "unusable", JSON.stringify(r.body));

// 5. With the AI down: no summary, tried again later
threads = threads.map((t) => (t.id === "travel" ? { ...t, messages: [...t.messages, { ...m("t5", "Ada <ada@example.com>", "Travel note 5.", 0.5), subject: "Travel" }] } : t));
await seed();
await aiMode({ claude: "down", gemini: "down", openrouter: "down", summary: "ok" });
r = await summary("travel");
check("with the AI down there's no summary", r.body.status === "unavailable" && r.body.reason === "ai_down", JSON.stringify(r.body));
await aiMode({ claude: "ok", gemini: "ok", openrouter: "ok" });
r = await summary("travel");
check("…and it is tried again once the AI is back", r.body.status === "ready" && r.body.cached === false, JSON.stringify(r.body));

// 6. With Claude down, the free brains (which may train on what they're sent) never see the mail
threads = threads.map((t) => (t.id === "travel" ? { ...t, messages: [...t.messages, { ...m("t6", "Ada <ada@example.com>", "Travel note 6.", 0.2), subject: "Travel" }] } : t));
await seed();
await fetch(fakeAi + "/__mode", { method: "POST", body: JSON.stringify({}) });
await aiMode({ claude: "down", summary: "ok" });
r = await summary("travel");
const freeCalls = (await (await fetch(fakeAi + "/__log")).json()).filter((c) => c.service === "openrouter" || c.service === "gemini");
check("with Claude down, no free brain is sent the mail: no summary just now", r.body.status === "unavailable" && freeCalls.length === 0, JSON.stringify(r.body) + " " + JSON.stringify(freeCalls.map((c) => c.service)));
await aiMode({ claude: "ok" });

// 7. Read-only
const gmailLog = await (await fetch(fakeGmail + "/__log")).json();
check("Gmail was only read, never changed", gmailLog.length > 0 && gmailLog.every((l) => l.startsWith("GET ")));

console.log(failures === 0 ? "ALL PASSED" : `${failures} FAILED`);
process.exit(failures === 0 ? 0 : 1);
