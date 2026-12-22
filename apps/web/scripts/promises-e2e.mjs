// End-to-end test: promises in sent mail become suggested tasks (part 1.3 groundwork). See docs/TESTING.md.
// Needs: the app running with the Gmail and AI test switches, scripts/fake-gmail.mjs on 4477,
// scripts/fake-ai.mjs on 4466, and the seeded mail test user (mail-test-token) and calendar test user
// (cal-test-token, without Gmail access).
const base = process.env.AIDRA_URL ?? "http://localhost:3124";
const fakeGmail = process.env.FAKE_GMAIL ?? "http://localhost:4477";
const fakeAi = process.env.FAKE_AI ?? "http://localhost:4466";
const token = process.env.TOKEN_MAIL ?? "mail-test-token";
const noMailToken = process.env.TOKEN_A ?? "cal-test-token";
const tz = "Europe/London";

let failures = 0;
const check = (name, ok, extra = "") => {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${extra ? "  " + extra : ""}`);
  if (!ok) failures++;
};
const as = (t) => (path, init = {}) => fetch(base + path, { ...init, headers: { "content-type": "application/json", authorization: `Bearer ${t}`, ...(init.headers ?? {}) } });
const me = as(token);
const scan = async (t = token) => {
  const res = await as(t)("/api/mail/promises", { method: "POST" });
  return { status: res.status, body: await res.json() };
};
const cards = async () => (await (await me("/api/needs-you")).json()).items;
const aiMode = (m) => fetch(fakeAi + "/__mode", { method: "POST", body: JSON.stringify(m) });
const aiCalls = async () => (await (await fetch(fakeAi + "/__log")).json()).filter((c) => c.extract);

for (let i = 0; i < 40; i++) {
  try { await fetch(base + "/api/brain"); break; } catch { await new Promise((r) => setTimeout(r, 500)); }
}

const signInEmail = "mail@example.com";
const gmailMe = "mail.tester@gmail.com";
const hoursAgo = (h) => Math.round(h * 60);
const sent = (id, to, body, hours, from = `Mail Tester <${gmailMe}>`) => ({ id, from, to, subject: "Re: things", snippet: body.slice(0, 100), body, minutesAgo: hoursAgo(hours), labelIds: ["SENT"] });
let threads = [
  { id: "t1", messages: [sent("s1", "Ada <ada@example.com>", "Hi Ada,\nI'll send the deck by Friday.\nBest, Mail", 24)] },
  { id: "t2", messages: [sent("s2", "Femi <femi@partner.com>", "Sure.\n\nOn Mon, 21 Dec 2026, Femi <femi@partner.com> wrote:\n> I'll pay the invoice on Monday", 2)] },
  { id: "t3", messages: [sent("s3", "Sarah <sarah@client.com>", "Thanks Sarah. I will get back to you soon.", 72)] },
  { id: "t4", messages: [
    { id: "r4", from: "Femi <femi@partner.com>", to: gmailMe, subject: "Call", snippet: "I'll call you tomorrow", body: "I'll call you tomorrow", minutesAgo: hoursAgo(5), labelIds: ["INBOX"] },
    sent("s4", "Femi <femi@partner.com>", "Thanks!", 4),
  ] },
  { id: "t5", messages: [sent("s5", "Tunde <tunde@team.com>", "I'll review the contract tomorrow.", 24 * 10)] },
  { id: "t6", messages: [sent("s6", "Venue <events@venue.com>", "Hello. I'm going to book the venue tomorrow.", 6, `Mail Tester <${signInEmail}>`)] },
];
const seed = () => fetch(fakeGmail + "/__seed", { method: "POST", body: JSON.stringify({ profile: gmailMe, threads }) });
await seed();
await aiMode({ claude: "ok", extract: "ok" });

// 1. Without Gmail access
const none = await scan(noMailToken);
check("a user without Gmail access gets a clear 'not connected'", none.status === 409 && none.body.code === "gmail_not_connected", JSON.stringify(none.body));

// 2. The first read
let r = await scan();
let calls = await aiCalls();
check("sent mail from the last 7 days is read once, from both of the user's addresses", r.status === 200 && r.body.read === 5 && r.body.leftForLater === 0, JSON.stringify(r.body));
check("…in one AI request that leaves out the 10-day-old message", calls.length === 1 && calls[0].extract.sort().join(",") === "s1,s2,s3,s4,s6", JSON.stringify(calls.map((c) => c.extract)));
check("…on Claude Haiku", calls[0]?.model === "anthropic/claude-haiku-5.5", calls[0]?.model);
let titles = (await cards()).map((c) => c.title);
const deck = titles.find((t) => t.startsWith("Add a task: Send the deck"));
check("a promise becomes a card with its due day", /^Add a task: Send the deck (by .+|today)\?$/.test(deck ?? ""), deck);
check("a promise with no clear date gets a card without one", titles.includes("Add a task: Get back to you soon?"), JSON.stringify(titles));
check("mail sent from the sign-in address counts too", titles.some((t) => t.startsWith("Add a task: Book the venue")), JSON.stringify(titles));
check("promises others made, or only in a quoted reply, are not the user's", !titles.some((t) => /invoice|call you/i.test(t)), JSON.stringify(titles));
const deckCard = (await cards()).find((c) => c.title === deck);
check("the card quotes the user's own words", deckCard?.detail === "You wrote to Ada: “I'll send the deck by Friday.”", deckCard?.detail);

// 3. Not twice
r = await scan();
check("reading again sends nothing to the AI and adds no cards", r.body.read === 0 && (await aiCalls()).length === 1 && (await cards()).filter((c) => c.title === deck).length === 1, JSON.stringify(r.body));

// 4. Approving a card adds the task
const approved = await (await me(`/api/needs-you/${deckCard.id}`, { method: "POST", body: JSON.stringify({ decision: "approve" }) })).json();
const sync = await (await me("/api/sync?after=0")).json();
const taskEvent = (sync.events ?? sync.changes ?? []).find((e) => e.entity === "task" && e.data?.title === "Send the deck");
const dueAt = taskEvent?.data?.dueAt ? new Date(taskEvent.data.dueAt) : null;
const london = dueAt && new Intl.DateTimeFormat("en-GB", { timeZone: tz, weekday: "long", hour: "2-digit", minute: "2-digit" }).format(dueAt);
check("approving adds the task, due Friday at 17:00, from that email", approved.handled && taskEvent?.data?.source === "email:s1" && london === "Friday 17:00", `${approved.summary} | ${london} | ${taskEvent?.data?.source}`);
check("…and says so in plain words", /^Added the task Send the deck, due (today|tomorrow|on [A-Z][a-z]+day \d+ [A-Z][a-z]+)$/.test(approved.summary ?? ""), approved.summary);

// 5. A bad AI answer: no task, and the message is read again later
threads = [...threads, { id: "t7", messages: [sent("s7", "Ada <ada@example.com>", "I'll share the budget by Monday.", 1)] }];
await seed();
await aiMode({ extract: "bad" });
r = await scan();
check("an unusable AI answer adds no card and leaves the message for later", r.body.read === 0 && r.body.leftForLater === 1 && !(await cards()).some((c) => c.title.includes("budget")), JSON.stringify(r.body));
await aiMode({ extract: "ok" });
r = await scan();
check("…next time it is read and the card appears", r.body.read === 1 && (await cards()).some((c) => c.title.startsWith("Add a task: Share the budget")), JSON.stringify(r.body));

// 6. An invented promise is refused
threads = [...threads, { id: "t8", messages: [sent("s8", "Ada <ada@example.com>", "See you at the meeting.", 1)] }];
await seed();
await aiMode({ extract: "invent" });
r = await scan();
check("a promise whose words aren't in the email never becomes a card", r.body.read === 1 && r.body.suggested.length === 0 && !(await cards()).some((c) => c.title.includes("lunch")), JSON.stringify(r.body));
await aiMode({ extract: "ok" });

// 7. With the AI down: nothing is guessed, nothing is lost
threads = [...threads, { id: "t9", messages: [sent("s9", "Ada <ada@example.com>", "I'll print the agenda tomorrow.", 1)] }];
await seed();
await aiMode({ claude: "down", gemini: "down", openrouter: "down" });
r = await scan();
check("with the AI down, no card and the message waits", r.status === 200 && r.body.leftForLater === 1 && r.body.suggested.length === 0, JSON.stringify(r.body));
await aiMode({ claude: "ok", gemini: "ok", openrouter: "ok" });

// 8. Read-only
const gmailLog = await (await fetch(fakeGmail + "/__log")).json();
check("Gmail was only read, never changed", gmailLog.length > 0 && gmailLog.every((l) => l.startsWith("GET ")));

console.log(failures === 0 ? "ALL PASSED" : `${failures} FAILED`);
process.exit(failures === 0 ? 0 : 1);
