// End-to-end test of open loops (idea 1), decision search (idea 9) and the weekly time audit (idea 18).
// See docs/TESTING.md. Same set-up as briefs-e2e.mjs (fake AI with the Gateway and OpenRouter keys, fake Google
// Calendar and fake Gmail, the calendar test user). The database comes from DATABASE_URL.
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
const say = async (text) =>
  (await (await api("/api/assistant?stream=0", { method: "POST", body: JSON.stringify({ conversationId, text }) })).json()).message?.text ?? "";
const result = (reply) => {
  const i = reply.indexOf("Tool said: ");
  try { return i === -1 ? null : JSON.parse(reply.slice(i + 11)); } catch { return null; }
};
const mode = (m) => fetch(fakeAi + "/__mode", { method: "POST", body: JSON.stringify(m) });
const aiLog = async () => (await fetch(fakeAi + "/__log")).json();

for (let i = 0; i < 40; i++) {
  try { await fetch(base + "/api/brain"); break; } catch { await new Promise((r) => setTimeout(r, 500)); }
}
await api("/api/me", { method: "PATCH", body: JSON.stringify({ timeZone: "Europe/London" }) });
sql(`update accounts set scope = scope || ' https://www.googleapis.com/auth/gmail.readonly' where user_id = '${calUser}' and scope not like '%gmail%'`);
await mode({ claude: "ok", backup: "ok", openrouter: "ok" });

// 1. Open loops: a promise from email, and a thread where the user is waiting
sql(`insert into tasks (user_id, title, due_at, source) values ('${calUser}', 'Send Ada the deck', now() - interval '1 day', 'email:m1')`);
sql(`insert into tasks (user_id, title, source) values ('${calUser}', 'Buy printer ink', 'user')`);
const me = "me@example.com";
await fetch(fakeGmail + "/__seed", {
  method: "POST",
  body: JSON.stringify({
    profile: me,
    threads: [
      { id: "chase", messages: [
        { id: "c1", from: "Sarah <sarah@client.com>", to: me, subject: "Proposal", snippet: "Could you send it?", minutesAgo: 60 * 24 * 6 },
        { id: "c2", from: `Me <${me}>`, to: "Sarah <sarah@client.com>", subject: "Re: Proposal", snippet: "Here it is. Thoughts?", minutesAgo: 60 * 24 * 5 },
      ] },
      { id: "ask", messages: [{ id: "q1", from: "Femi <femi@x.com>", to: me, subject: "Contract", snippet: "Can you confirm?", minutesAgo: 120 }] },
    ],
  }),
});
let reply = await say("What am I waiting on? TOOL open_loops {}");
let r = result(reply);
check("open loops: promises the user made from email (not their own tasks)", r?.youPromised?.length === 1 && r.youPromised[0].title === "Send Ada the deck" && r.youPromised[0].overdue === true, JSON.stringify(r?.youPromised));
check("…and threads where someone owes the user, naming them (not the user), with chase time", r?.othersOweYou?.length === 1 && r.othersOweYou[0].subject === "Proposal" && r.othersOweYou[0].waitingOn === "Sarah" && r.othersOweYou[0].timeToChase === true, JSON.stringify(r?.othersOweYou));
check("…saying how long since the last message", /^(\d+ (minutes|hours|days) ago|yesterday|1 (minute|hour) ago)$/.test(r?.othersOweYou?.[0]?.lastMessage ?? "") && !("since" in (r?.othersOweYou?.[0] ?? {})), JSON.stringify(r?.othersOweYou));

// 2. Decision search
sql(`insert into needs_you (user_id, action_kind, title, proposal, status, resolved_at) values
  ('${calUser}', 'send_message', 'Accept the Lagos offer from Zenith?', '{}', 'declined', now() - interval '3 days'),
  ('${calUser}', 'change_calendar_shared', 'Move the board meeting to Thursday?', '{}', 'approved', now() - interval '2 days'),
  ('${calUser}', 'send_message', 'Still waiting card', '{}', 'open', null)`);
reply = await say('Why did we decline the Lagos offer? TOOL search_decisions {"query":"decline the Lagos offer"}');
r = result(reply);
check("decision search finds the declined offer first", r?.matches?.[0]?.what === "Accept the Lagos offer from Zenith?" && r.matches[0].outcome === "you said no", JSON.stringify(r?.matches?.[0]));
check("…says plainly that reasons aren't recorded", r?.note?.includes("Reasons are not recorded yet"));
reply = await say('TOOL search_decisions {"query":"Nairobi"}');
check("…and says when nothing matches", result(reply)?.matches?.length === 0 && result(reply)?.note?.startsWith("Nothing recorded matches"), reply.slice(0, 200));
reply = await say('TOOL search_decisions {"query":"x"}');
check("…refusing a query that's too short", result(reply)?.error?.includes("2 to 200"), reply.slice(0, 160));
reply = await say("TOOL search_decisions {}");
check("…or missing", result(reply)?.error?.includes("2 to 200"), reply.slice(0, 160));

// 3. Weekly time audit from last week's calendar
const daysAgo = (d, h, m = 0) => {
  const t = new Date(Date.now() - d * 86_400_000);
  t.setUTCHours(h, m, 0, 0);
  return t.toISOString();
};
await fetch(fakeGoogle + "/__seed", {
  method: "POST",
  headers: { authorization: "Bearer test-google-token", "content-type": "application/json" },
  body: JSON.stringify({
    events: [
      { id: "w1", summary: "Planning", start: { dateTime: daysAgo(3, 10) }, end: { dateTime: daysAgo(3, 11) }, attendees: [{ email: me, self: true }, { email: "ada@x.com" }] },
      { id: "w2", summary: "Review", start: { dateTime: daysAgo(3, 11) }, end: { dateTime: daysAgo(3, 12) }, attendees: [{ email: me, self: true }, { email: "femi@x.com" }] },
      // Overlaps the review: the hour counts once.
      { id: "w2b", summary: "Review (copy)", start: { dateTime: daysAgo(3, 11) }, end: { dateTime: daysAgo(3, 12) }, attendees: [{ email: "tunde@x.com" }] },
      // Nobody else: a solo block, not a meeting.
      { id: "w4", summary: "Gym", start: { dateTime: daysAgo(4, 7) }, end: { dateTime: daysAgo(4, 8) } },
      { id: "w3", summary: "Focus time", start: { dateTime: daysAgo(2, 13) }, end: { dateTime: daysAgo(2, 15) }, extendedProperties: { private: { aidra: "focus" } } },
    ],
  }),
});
reply = await say("Where did my week go? TOOL time_audit {}");
r = result(reply);
check("the time audit adds up the week", r?.meetingHours === 2 && r?.focusHours === 2 && r?.backToBack >= 1 && r?.days?.length === 7, JSON.stringify(r));
check("…overlapping meetings count once, and a solo block isn't a meeting", r?.meetingCount === 3 && r?.soloBlocks === 1 && r?.soloHours === 1 && r?.workingHours === "09:00–18:00", JSON.stringify(r));

// 4. A brain that may train on data gets none of these three
await mode({ claude: "down", backup: "down", openrouter: "ok" });
await say("What am I waiting on?");
const free = (await aiLog()).filter((c) => c.service === "openrouter");
check("free brains aren't offered open loops, decision search or the time audit", free.length > 0 && !["open_loops", "search_decisions", "time_audit"].some((n) => free[0].tools.includes(n)), JSON.stringify(free[0]?.tools));
await mode({ claude: "ok", backup: "ok", openrouter: "ok" });

console.log(failures === 0 ? "ALL PASSED" : `${failures} FAILED`);
process.exit(failures === 0 ? 0 : 1);
