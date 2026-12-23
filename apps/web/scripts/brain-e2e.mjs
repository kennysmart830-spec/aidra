import { execFileSync } from "node:child_process";
// End-to-end test of the brain shifts against scripts/fake-ai.mjs. See docs/TESTING.md.
const base = process.env.AIDRA_URL ?? "http://localhost:3124";
const ai = process.env.AIDRA_TEST_AI_URL ?? "http://localhost:4466";
for (let i = 0; i < 40; i++) { try { await fetch(base + "/api/auth/get-session"); break; } catch { await new Promise((r) => setTimeout(r, 500)); } }
let failures = 0;
const check = (name, ok, extra = "") => { console.log(`${ok ? "PASS" : "FAIL"}  ${name}${extra ? "  " + extra : ""}`); if (!ok) failures++; };
const token = process.env.TOKEN_A ?? "local-test-token";
const mode = (m) => fetch(ai + "/__mode", { method: "POST", body: JSON.stringify(m) });
const calls = async () => (await fetch(ai + "/__log")).json();
const ask = async (text) => {
  const res = await fetch(base + "/api/assistant?stream=0", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
    body: JSON.stringify({ conversationId: crypto.randomUUID(), text }),
  });
  return (await res.json()).message?.text ?? "";
};

// 1. Normal day: Claude answers on its own.
await mode({ claude: "ok", backup: "ok", openrouter: "ok" });
let reply = await ask("Move my 3pm with Ada to Thursday");
let log = await calls();
check("Claude answers when it is up", reply === "Your 3pm with Ada is moved to Thursday at 10:00, and I told her.", reply);
check("only Claude was asked", log.length === 1 && log[0].service === "claude" && log[0].model === "anthropic/claude-sonnet-5.5");

// 1b. Smart routing: a simple request goes to the fast model (Claude Haiku 5.5, thinking off),
// writing and planning to the advanced one (Sonnet 5.5, thinking between tool calls). Cost is recorded per model.
await mode({ claude: "ok", backup: "ok", openrouter: "ok" });
reply = await ask("Remind me to call Mum at 5");
log = await calls();
check("a simple request goes to the fast model, with thinking off", log[0]?.model === "anthropic/claude-haiku-5.5" && log[0]?.thinkingType === "disabled", JSON.stringify(log[0]));
const dbUrlRouting = process.env.DATABASE_URL ?? "postgresql://postgres@127.0.0.1:5433/aidra_test";
const lastCostModel = () =>
  execFileSync("psql", [dbUrlRouting, "-qtA", "-c", "select model from ai_usage where user_id = '11111111-1111-4111-8111-111111111111' order by at desc limit 1"]).toString().trim();
check("…and its cost is recorded under the fast model", lastCostModel() === "anthropic/claude-haiku-5.5", lastCostModel());
await mode({});
reply = await ask("Draft a reply to Ada about the launch");
log = await calls();
check("writing goes to the advanced model, thinking between tool calls", log[0]?.model === "anthropic/claude-sonnet-5.5" && log[0]?.thinkingType === "between_tools", JSON.stringify(log[0]));
check("…recorded under the advanced model", lastCostModel() === "anthropic/claude-sonnet-5.5", lastCostModel());

// 1c. Defence in depth: on the fast route Haiku gets only the reminder and task tools; if it can't do the
// request, the reply starts again on Sonnet, and the user only sees Sonnet's answer.
await mode({});
// As the calendar test user, so calendar tools exist and must be held back from the fast model.
reply = (
  await (
    await fetch(base + "/api/assistant?stream=0", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${process.env.TOKEN_CAL ?? "cal-test-token"}` },
      body: JSON.stringify({ conversationId: crypto.randomUUID(), text: "Remind me about the NEEDSCALENDAR thing" }),
    })
  ).json()
).message?.text ?? "";
log = await calls();
check(
  "the fast route offers only reminder and task tools, even with a calendar connected",
  log[0]?.model === "anthropic/claude-haiku-5.5" && log[0]?.tools?.length === 7 && log[0].tools.every((t) => /reminder|task/.test(t)),
  JSON.stringify(log[0]?.tools),
);
check("…while the advanced model gets the calendar tools too", log[1]?.tools?.includes("list_events"), JSON.stringify(log[1]?.tools));
check(
  "a fast reply that can't help is handed to the advanced model, which answers",
  log.length === 2 && log[1]?.model === "anthropic/claude-sonnet-5.5" && reply === "Your 3pm with Ada is moved to Thursday at 10:00, and I told her." && !reply.includes("can't"),
  `${JSON.stringify(log.map((c) => c.model))} | ${reply}`,
);

// 2. Claude cut off halfway: the backup carries on from where it stopped.
await mode({ claude: "cut" });
reply = await ask("Move my 3pm with Ada to Thursday");
log = await calls();
check("a cut-off reply is finished by the next brain", reply === "Your 3pm with Ada is moved to Thursday at 10:00, and I told her.", JSON.stringify(reply));
check("the backup was told to continue, with its own backups listed", log[1]?.service === "backup" && log[1].continuing && log[1].models?.length >= 2, JSON.stringify(log[1]));

// 3. Claude rests after failing, so the next request goes straight to the backup.
await mode({ claude: "ok" });
reply = await ask("Anything else today?");
log = await calls();
check("a failed brain rests: the backup answers next", log[0]?.service === "backup" && reply === "Here is a full answer from the backup.", JSON.stringify(log));

// 4. Everything down: demo reply, never an error.
await mode({ claude: "down", backup: "down", openrouter: "down" });
reply = await ask("Hello");
check("with every brain down, Aidra still answers (demo)", reply.length > 20 && !reply.includes("Here is"), reply.slice(0, 60));

// 5. OpenRouter covers when the Gateway is down (only if its key is set).
await mode({ claude: "down", backup: "down", openrouter: "ok" });
reply = await ask("Hello again");
log = await calls();
check("OpenRouter takes a shift when the Gateway is down", reply === "Here is a full answer from the backup." && log.some((c) => c.service === "openrouter"), JSON.stringify(log.map((c) => c.service)));

// 6. Status check lists every shift.
await mode({ claude: "ok", backup: "auth", openrouter: "ok" });
const status = await (await fetch(base + "/api/brain")).json();
check("brain status lists each shift", status.shifts?.length === 3 && status.working, JSON.stringify(status));
check("brain status checks Claude's tool round trip", status.shifts?.[0]?.detail?.includes("(tool call worked)"), status.shifts?.[0]?.detail);
check("brain status explains a refused key", status.shifts?.[1]?.detail?.includes("did not accept"), status.shifts?.[1]?.detail);

// 7. Privacy: an earlier reply that used the mail or calendar (marked private) is in the history.
// The test database is read from DATABASE_URL, as the app reads it.
const dbUrl = process.env.DATABASE_URL ?? "postgresql://postgres@127.0.0.1:5433/aidra_test";
const robot = "11111111-1111-4111-8111-111111111111";
const sql = (q) => execFileSync("psql", [dbUrl, "-qtA", "-c", q]).toString().trim();
const addMessage = (data) =>
  sql(`with next as (update users set sync_seq = sync_seq + 1 where id = '${robot}' returning sync_seq)
       insert into sync_events (user_id, seq, entity, entity_id, op, data)
       select '${robot}', next.sync_seq, 'message', gen_random_uuid()::text, 'upsert', '${JSON.stringify(data).replace(/'/g, "''")}'::jsonb from next`);
const privateConversation = crypto.randomUUID();
addMessage({ conversationId: privateConversation, role: "user", text: "Anything from the bank?", at: "2026-01-01T09:00:00Z" });
addMessage({ conversationId: privateConversation, role: "assistant", text: "Zenith Bank wrote about your loan.", private: true, at: "2026-01-01T09:00:05Z" });
const askIn = async (conversationId, text) =>
  (await (await fetch(base + "/api/assistant?stream=0", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
    body: JSON.stringify({ conversationId, text }),
  })).json()).message?.text ?? "";
// Claude failed in step 5 and rests for a minute; wait it out so Claude takes this shift.
await new Promise((r) => setTimeout(r, 61_000));
await mode({ claude: "ok", backup: "down", openrouter: "ok" });
reply = await askIn(privateConversation, "What did they say again?");
const lastPrivate = () =>
  sql(`select coalesce(data->>'private', 'false') from sync_events where user_id = '${robot}' and entity = 'message'
       and data->>'conversationId' = '${privateConversation}' and data->>'role' = 'assistant' order by seq desc limit 1`);
check("a reply Claude writes from private history is itself marked private (no tool needed)", reply.length > 0 && lastPrivate() === "true", `${reply} | ${lastPrivate()}`);
await mode({ claude: "cut", backup: "down", openrouter: "ok" });
reply = await askIn(privateConversation, "And the amount?");
log = await calls();
check(
  "a cut-off reply built on private history is never handed to a brain that may train on it",
  !log.some((c) => c.service === "openrouter") && reply.includes("lost my connection"),
  `${JSON.stringify(log.map((c) => c.service))} | ${reply}`,
);

console.log(failures ? `\n${failures} FAILED` : "\nALL PASSED");
process.exit(failures ? 1 : 0);
