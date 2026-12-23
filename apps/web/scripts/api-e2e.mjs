// End-to-end API test: two devices of one test user. See docs/TESTING.md.
// Deletes the test account at the end (that is part of what it tests).
const base = process.env.AIDRA_URL ?? "http://localhost:3124";
for (let i = 0; i < 40; i++) { try { await fetch(base + "/api/auth/get-session"); break; } catch { await new Promise(r => setTimeout(r, 500)); } }
let failures = 0;
const check = (name, ok, extra = "") => { console.log(`${ok ? "PASS" : "FAIL"}  ${name}${extra ? "  " + extra : ""}`); if (!ok) failures++; };
const as = (token) => (path, init = {}) => fetch(base + path, { ...init, headers: { "content-type": "application/json", authorization: `Bearer ${token}`, ...(init.headers || {}) } });
const laptop = as(process.env.TOKEN_A ?? "local-test-token"), phone = as(process.env.TOKEN_B ?? "local-test-token-2");

check("signed-out request is refused", (await fetch(base + "/api/devices")).status === 401);
const s = await (await laptop("/api/auth/get-session")).json();
check("bearer session recognised", s?.user?.email === "robot@example.com", s?.user?.email);

const d1 = await (await laptop("/api/devices", { method: "POST", body: JSON.stringify({ name: "Chrome on Mac", platform: "web", timeZone: "Europe/London" }) })).json();
const d2 = await (await phone("/api/devices", { method: "POST", body: JSON.stringify({ name: "Aidra on iPhone", platform: "ios" }) })).json();
check("two devices registered", Boolean(d1.id && d2.id));
const again = await (await laptop("/api/devices", { method: "POST", body: JSON.stringify({ id: d1.id, name: "Chrome on Mac", platform: "web" }) })).json();
check("re-registering keeps the same device", again.id === d1.id);
check("bad device rejected", (await laptop("/api/devices", { method: "POST", body: JSON.stringify({ name: "", platform: "tv" }) })).status === 400);

const me = await (await laptop("/api/me")).json();
check("first device set the time zone", me.profile.timeZone === "Europe/London", me.profile.timeZone);
check("settings save", (await laptop("/api/me", { method: "PATCH", body: JSON.stringify({ sleepHour: 22, wakeHour: 6, assistantName: "Dela" }) })).ok);
check("bad time zone refused", (await laptop("/api/me", { method: "PATCH", body: JSON.stringify({ timeZone: "Mars/Base" }) })).status === 400);

const list = await (await laptop("/api/devices")).json();
check("devices list shows both, laptop marked current", list.devices.length === 2 && list.devices.find(d => d.id === d1.id)?.current === true);
check("quiet mode", (await (await laptop(`/api/devices/${d2.id}`, { method: "PATCH", body: JSON.stringify({ quiet: true }) })).json()).device?.quiet === true);

// Sync: approve on the laptop, phone sees it.
const ev = await (await laptop("/api/sync", { method: "POST", headers: { "x-aidra-device": d1.id }, body: JSON.stringify({ entity: "needs_you", entityId: "n-dentist", op: "delete", data: { outcome: "approved" } }) })).json();
check("change recorded with seq 1", ev.event?.seq === 1, JSON.stringify(ev.event?.seq));
const seen = await (await phone("/api/sync?after=0")).json();
check("phone receives the change", seen.events.some(e => e.entityId === "n-dentist" && e.op === "delete" && e.originDeviceId === d1.id));
// Concurrent writes keep seq unique and ordered.
await Promise.all(Array.from({ length: 20 }, (_, i) => phone("/api/sync", { method: "POST", body: JSON.stringify({ entity: "task", entityId: `t${i}`, op: "upsert", data: { i } }) })));
const all = (await (await laptop("/api/sync?after=0")).json()).events.map(e => e.seq);
check("20 simultaneous changes get unique, gap-free numbers", JSON.stringify(all) === JSON.stringify(Array.from({ length: 21 }, (_, i) => i + 1)), JSON.stringify(all));

// Live stream delivers a new change within ~2 s.
const ctrl = new AbortController();
const streamRes = await laptop("/api/sync/stream?after=21", { signal: ctrl.signal });
const reader = streamRes.body.getReader(); const dec = new TextDecoder();
const t0 = Date.now();
setTimeout(() => phone("/api/sync", { method: "POST", body: JSON.stringify({ entity: "task", entityId: "live", op: "upsert", data: {} }) }), 300);
let got = false, buf = "";
while (Date.now() - t0 < 6000) { const { value, done } = await reader.read(); if (done) break; buf += dec.decode(value); if (buf.includes('"entityId":"live"')) { got = true; break; } }
ctrl.abort();
check("live stream delivers a change from another device", got, `${Date.now() - t0} ms`);

// Talk to Aidra (demo mode): streamed reply, saved for every device.
const convo = crypto.randomUUID();
const res = await laptop("/api/assistant", { method: "POST", headers: { "x-aidra-device": d1.id }, body: JSON.stringify({ conversationId: convo, text: "Remind Ada and Femi about the launch on Monday" }) });
const lines = (await res.text()).trim().split("\n").map(l => JSON.parse(l));
const done = lines.find(l => l.type === "done");
check("reply streams in pieces", lines.filter(l => l.type === "delta").length > 5);
check("reply has a plan card", done?.message?.plan?.length === 1 && done.message.text.includes("Dela"), done?.message?.text?.slice(0, 40));
const phoneView = (await (await phone("/api/sync?after=22")).json()).events.filter(e => e.entity === "message");
check("phone sees both messages of the conversation", phoneView.length === 2 && phoneView.every(e => e.data.conversationId === convo));
const phoneReply = await (await phone("/api/assistant?stream=0", { method: "POST", body: JSON.stringify({ conversationId: convo, text: "Thanks!" }) })).json();
check("phone can reply in the same conversation (no-stream mode)", phoneReply.message?.role === "assistant" && !phoneReply.message.plan);
check("empty message refused", (await laptop("/api/assistant", { method: "POST", body: JSON.stringify({ conversationId: convo, text: "  " }) })).status === 400);

// Export, remote sign-out, delete.
const exp = await laptop("/api/account/export");
const data = await exp.json();
check("export downloads my data without secrets", exp.headers.get("content-disposition")?.includes("attachment") && data.devices.length === 2 && !JSON.stringify(data).includes(process.env.TOKEN_A ?? "local-test-token"));
// Every section of the export, as listed in packages/db/src/export-plan.ts (whose own test catches a new table
// that isn't listed there). A section missing here means the export route forgot it.
const EXPORT_KEYS = ["profile", "devices", "linkedAccounts", "tasks", "reminders", "approvals", "activity", "memory", "writingStyle", "aiUsage", "emailsRead", "threadSummaries", "conversations"];
const missingSections = EXPORT_KEYS.filter((k) => !(k in data));
check("export has every section of my data", missingSections.length === 0, missingSections.join(", "));
check("export includes my conversation with the assistant", data.conversations?.some((c) => c.entity === "message" && typeof c.data?.text === "string"), String(data.conversations?.length));
check("sign out the phone remotely", (await laptop(`/api/devices/${d2.id}`, { method: "DELETE" })).ok);
check("signed-out phone can no longer use the account", (await phone("/api/devices")).status === 401);
check("delete needs confirmation", (await laptop("/api/account", { method: "DELETE", body: "{}" })).status === 400);
check("delete account", (await laptop("/api/account", { method: "DELETE", body: JSON.stringify({ confirm: "DELETE" }) })).ok);
check("deleted account can no longer sign in", (await laptop("/api/devices")).status === 401);
{
  const page = await (await fetch(base + "/sign-in")).text();
  check("without free AI services, the sign-in page has no free-AI note", page.includes("never train AI") && !page.includes("free AI services"));
}

console.log(failures === 0 ? "\nALL PASSED" : `\n${failures} FAILED`);
