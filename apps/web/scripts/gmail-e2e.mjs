// End-to-end test of mail sorting (part 1.2 groundwork). See docs/TESTING.md.
// Needs: the app running with the Gmail and AI test switches, scripts/fake-gmail.mjs on 4477,
// scripts/fake-ai.mjs on 4466, and the seeded mail test user (mail-test-token, with Gmail
// read access) plus the calendar test user (cal-test-token, without it).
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
const sorted = async (t = token) => {
  const res = await fetch(base + "/api/mail/sorted", { headers: { authorization: `Bearer ${t}` } });
  return { status: res.status, body: await res.json() };
};
const aiMode = (m) => fetch(fakeAi + "/__mode", { method: "POST", body: JSON.stringify(m) });
const aiLog = async () => (await fetch(fakeAi + "/__log")).json();

for (let i = 0; i < 40; i++) {
  try { await fetch(base + "/api/brain"); break; } catch { await new Promise((r) => setTimeout(r, 500)); }
}

const me = "mail@example.com";
// The connected Gmail account has a different address from the Aidra sign-in email.
const gmailMe = "mail.tester@gmail.com";
const ago = (hours) => Math.round(hours * 60);
const seed = (extra = {}) =>
  fetch(fakeGmail + "/__seed", {
    method: "POST",
    body: JSON.stringify({ profile: gmailMe, threads, ...extra }),
  });
const threads = [
      { id: "news", messages: [{ id: "n1", from: "Morning Brew <crew@morningbrew.com>", to: me, subject: "Today's top stories", snippet: "Markets rallied&#39;s…", minutesAgo: ago(2), headers: { "List-Unsubscribe": "<mailto:u@morningbrew.com>" } }] },
      { id: "ship", messages: [{ id: "s1", from: "Shop <no-reply@shop.com>", to: me, subject: "Your order has shipped", snippet: "Tracking number 123", minutesAgo: ago(3) }] },
      { id: "alert", messages: [{ id: "a1", from: "Bank <no-reply@bank.com>", to: me, subject: "[act_now] Security alert: new sign-in", snippet: "A new device signed in", minutesAgo: ago(1) }] },
      { id: "ask", messages: [{ id: "q1", from: "Femi Ade <femi@partner.com>", to: me, subject: "Contract question", snippet: "Don&#39;t forget: can you confirm the start date?", minutesAgo: ago(5) }] },
      { id: "chase", messages: [
        { id: "c1", from: "Sarah <sarah@client.com>", to: me, subject: "Proposal", snippet: "Could you send the proposal?", minutesAgo: ago(24 * 6) },
        { id: "c2", from: `Mail Tester <${me}>`, to: "Sarah <sarah@client.com>", subject: "Re: Proposal", snippet: "Here it is. Thoughts?", minutesAgo: ago(24 * 5) },
      ] },
      { id: "fresh", messages: [{ id: "f1", from: `Mail Tester <${me}>`, to: "tunde@team.com", subject: "Agenda", snippet: "Draft agenda attached", minutesAgo: ago(20) }] },
      { id: "old", messages: [{ id: "o1", from: "Old Friend <old@friend.com>", to: me, subject: "Long ago", snippet: "Hi", minutesAgo: ago(24 * 10) }] },
      { id: "archived", messages: [{ id: "x1", from: "Someone <s@x.com>", to: me, subject: "Archived", snippet: "Hi", minutesAgo: ago(4), labelIds: ["CATEGORY_PERSONAL"] }] },
      // Written from and to the Gmail address (not the sign-in email)
      { id: "gchase", messages: [{ id: "g1", from: `Mail Tester <${gmailMe}>`, to: "Tunde <tunde@team.com>", subject: "Budget", snippet: "Any update on the budget?", minutesAgo: ago(24 * 4) }] },
      { id: "gask", messages: [{ id: "g2", from: "Ngozi <ngozi@friend.com>", to: gmailMe, subject: "Dinner", snippet: "Are you free on Friday?", minutesAgo: ago(6) }] },
      // Filed by Gmail under Updates, from a no-reply sender, urgent only in its preview
      { id: "flight", messages: [{ id: "fl1", from: "Airline <no-reply@airline.com>", to: gmailMe, subject: "Your booking update", snippet: "Flight BA117 is delayed by 3 hours", minutesAgo: ago(0.5), labelIds: ["INBOX", "CATEGORY_UPDATES"] }] },
      // A note to self
      { id: "note", messages: [{ id: "nt1", from: `Mail Tester <${gmailMe}>`, to: gmailMe, subject: "Ideas", snippet: "Call the lawyer about the lease", minutesAgo: ago(24 * 4) }] },
];
await seed();

// 1. Without Gmail access
const none = await sorted(noMailToken);
check("a user without Gmail access gets a clear 'not connected'", none.status === 409 && none.body.code === "gmail_not_connected", JSON.stringify(none.body));

// 2. Sorting
await aiMode({ claude: "ok", triage: "ok" });
const { status, body } = await sorted();
const by = Object.fromEntries((body.threads ?? []).map((t) => [t.id, t]));
check("the recent inbox is read (last 7 days, inbox only)", status === 200 && Object.keys(by).sort().join(",") === "alert,ask,chase,flight,fresh,gask,gchase,news,note,ship", Object.keys(by).join(","));
check("newsletters go to Read later, by rule", by.news?.bucket === "read_later" && by.news?.source === "rule" && by.news?.bucketLabel === "Read later");
check("no-reply mail goes to Read later, by rule", by.ship?.bucket === "read_later" && by.ship?.source === "rule");
check("a no-reply security alert is not filed away: the model sorts it", by.alert?.bucket === "act_now" && by.alert?.source === "model", JSON.stringify(by.alert));
check("mail from a person is sorted by the model", by.ask?.bucket === "reply" && by.ask?.source === "model", JSON.stringify(by.ask));
check("you wrote last 5 days ago: Waiting on, due a chase", by.chase?.bucket === "waiting_on" && by.chase?.chaseDue === true, JSON.stringify(by.chase));
check("you wrote last today: Waiting on, not due a chase yet", by.fresh?.bucket === "waiting_on" && by.fresh?.chaseDue === false);
check("previews read as plain text", by.ask?.preview === "Don't forget: can you confirm the start date?", by.ask?.preview);
check("each thread says who wrote last and why it's in its bucket", by.ask?.from === "Femi Ade" && by.chase?.reason.includes("5 days ago"), by.chase?.reason);

let calls = (await aiLog()).filter((c) => c.triage);
check("you wrote last from your Gmail address: Waiting on, due a chase", by.gchase?.bucket === "waiting_on" && by.gchase?.chaseDue === true, JSON.stringify(by.gchase));
check("a note to yourself is left to the model", by.note?.source === "model", JSON.stringify(by.note));
check("no-reply mail filed under Updates that looks urgent goes to the model", by.flight?.source === "model", JSON.stringify(by.flight));
check("one model request, for only the threads the rules couldn't sort", calls.length === 1 && calls[0].triage.sort().join(",") === "alert,ask,flight,gask,note", JSON.stringify(calls.map((c) => c.triage)));
check("mail is sorted by Claude Haiku with thinking off", calls[0]?.model === "anthropic/claude-haiku-5.5" && calls[0]?.thinking === "disabled", `${calls[0]?.model} ${calls[0]?.thinking}`);

// 3. When the model's answer is bad, missing or the AI is down: the safe fallback
await aiMode({ triage: "bad" });
let r = await sorted();
let t = Object.fromEntries(r.body.threads.map((x) => [x.id, x]));
check("an unusable answer falls back: mail written to you goes to Reply", t.ask?.bucket === "reply" && t.ask?.source === "fallback" && t.alert?.source === "fallback", JSON.stringify(t.alert));
check("…and the rules still sort the rest", t.news?.source === "rule" && t.chase?.source === "rule");
check("…mail written to your Gmail address also goes to Reply", t.gask?.bucket === "reply" && t.gask?.source === "fallback", JSON.stringify(t.gask));
check("…machine mail that looked urgent goes to Act now", t.flight?.bucket === "act_now" && t.flight?.source === "fallback", JSON.stringify(t.flight));
await aiMode({ triage: "partial" });
r = await sorted();
t = Object.fromEntries(r.body.threads.map((x) => [x.id, x]));
const leftToModel = ["alert", "ask", "flight", "gask", "note"].map((id) => t[id]?.source);
check(
  "threads the model left out get the fallback",
  leftToModel.filter((x) => x === "model").length === 1 && leftToModel.filter((x) => x === "fallback").length === 4,
  leftToModel.join(","),
);
await aiMode({ claude: "down", gemini: "down", openrouter: "down", triage: "ok" });
r = await sorted();
check("with the AI down, sorting still works", r.status === 200 && r.body.threads.every((x) => x.source !== "model"), String(r.status));
await aiMode({ claude: "ok", gemini: "ok", openrouter: "ok", triage: "ok" });

// 4. Rate limits are not "not connected"
for (const rateLimit of ["403", "429"]) {
  await seed({ rateLimit });
  const busy = await sorted();
  check(`Gmail asking to slow down (${rateLimit}) says try again, not reconnect`, busy.status === 503 && busy.body.code === "gmail_busy", JSON.stringify(busy.body));
}
await seed();
await sorted();

// 5. Read-only
const gmailLog = await (await fetch(fakeGmail + "/__log")).json();
check("Gmail was only read, never changed", gmailLog.length > 0 && gmailLog.every((l) => l.startsWith("GET ")), JSON.stringify(gmailLog.filter((l) => !l.startsWith("GET "))));
check("sorting reads headers and previews only, not message bodies", gmailLog.filter((l) => l.includes("/threads/")).every((l) => l.includes("format=metadata")));

console.log(failures === 0 ? "ALL PASSED" : `${failures} FAILED`);
process.exit(failures === 0 ? 0 : 1);
