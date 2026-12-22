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

console.log(failures ? `\n${failures} FAILED` : "\nALL PASSED");
process.exit(failures ? 1 : 0);
