// A small stand-in for the AI services (Claude through the AI Gateway, the
// Gateway's backup models, OpenRouter), for local tests of the brain shifts.
// Usage: node scripts/fake-ai.mjs 4466
// POST /__mode {claude, backup, openrouter}: each "ok", "down", "cut" (stops
// halfway through) or "auth" (refuses the key); {triage}: "ok", "bad" or
// "partial" for mail sorting. GET /__log lists the calls.
// Calendar tools: when tools are offered and the newest user message contains
// "TOOL <name> <json input>", Claude asks for that tool; after the tool result
// comes back, it answers "Tool said: <result>". "TOOLLOOP" makes it ask for
// list_events every round until tool_choice is "none".
// Like the real API, it refuses (400) a request whose history has tool calls
// but no tools, and one whose thinking blocks came back changed or after the
// system prompt, tools or earlier messages changed (the history-editing check).
import { createHash } from "node:crypto";
import http from "node:http";

const port = Number(process.argv[2] ?? 4466);
let mode = { claude: "ok", backup: "ok", openrouter: "ok", gemini: "ok", triage: "ok", extract: "ok", summary: "ok", unavailable: [] };
let log = [];

const CLAUDE_REPLY = ["Your 3pm with Ada ", "is moved to Thursday ", "at 10:00, and I told her."];
const BACKUP_REPLY = ["is moved to Thursday ", "at 10:00, and I told her."];

const json = (res, status, body) => {
  res.writeHead(status, { "content-type": "application/json" });
  res.end(JSON.stringify(body));
};
const sse = (res) => res.writeHead(200, { "content-type": "text/event-stream" });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const USAGE = {
  summary: { input_tokens: 900, output_tokens: 60 },
  extract: { input_tokens: 600, output_tokens: 120 },
  triage: { input_tokens: 400, output_tokens: 80 },
};

/**
 * Background jobs (mail sorting, summaries, promise finding), answered the same way whichever endpoint
 * asks (Claude, Gemini or OpenRouter). Returns null for anything that isn't one of these jobs.
 */
function jobAnswer(systemText, user, entry, data) {
  // Thread summaries: names the people who wrote (from the thread), and asks the user to reply when a
  // message has a question. Modes: summary "ok", "bad" (not JSON), "invent" (a name not in the thread).
  if (systemText.startsWith("You summarise an email thread")) {
    const subject = /<thread subject="([^"]*)">/.exec(user)?.[1] ?? "";
    const names = [...new Set([...user.matchAll(/<message from="([A-Z][a-z]+) \(/g)].map((m) => m[1]))];
    entry.summary = subject;
    const summary = mode.summary === "invent" ? "Ada and Tunde agreed it on Monday." : `${names.join(" and ") || "People"} wrote about ${subject.toLowerCase()}.`;
    // Only the newest message counts: if it asks something, the user is asked to reply to its writer.
    const last = [...user.matchAll(/<message from="([^"]+?)(?: \([^)]*\))?" [^>]*>\n([\s\S]*?)\n<\/message>/g)].at(-1);
    const askedOfYou = last && last[2].trim().endsWith("?") ? `Reply to ${last[1]}.` : "";
    const text = mode.summary === "bad" ? "This thread is about a budget." : JSON.stringify({ summary, askedOfYou });
    return { text, usage: USAGE.summary };
  }
  // Promise finding: every "I'll / I will / I'm going to …" sentence in a message becomes a promise,
  // with the first "by X / on X / tomorrow / today / end of the week / in N days" as when.
  // Modes: extract "ok", "bad" (not JSON), "invent" (a quote that isn't in the email).
  if (systemText.startsWith("You find promises")) {
    const blocks = [...user.matchAll(/<message id="([^"]+)" sent="[^"]+">\nTo: [^\n]*\nSubject: [^\n]*\n([\s\S]*?)\n<\/message>/g)];
    entry.extract = blocks.map((b) => b[1]);
    const results = [];
    for (const [, id, text] of blocks) {
      for (const sentence of text.match(/\b(I'll|I will|I'm going to)[^.!?\n]*[.!?]?/g) ?? []) {
        const when = /\b(by [A-Za-z]+|tomorrow|today|end of the week|in \d+ days|on [A-Z][a-z]+)\b/.exec(sentence)?.[1] ?? "";
        const title = sentence.replace(/^(I'll|I will|I'm going to)\s+/, "").replace(/[.!?]$/, "").replace(/\s+(by|on) [A-Za-z]+$/, "");
        results.push({ messageId: id, title: title.charAt(0).toUpperCase() + title.slice(1), for: "", quote: mode.extract === "invent" ? "I'll buy the team lunch on Friday." : sentence, when });
      }
    }
    const text = mode.extract === "bad" ? "Here are the promises: one about a deck." : JSON.stringify({ results });
    return { text, usage: USAGE.extract };
  }
  if (systemText.startsWith("You sort email threads")) {
    const threads = [...user.matchAll(/<thread id="([^"]+)">\nSubject: (.*)/g)].map((m) => ({ id: m[1], subject: m[2] }));
    entry.triage = threads.map((t) => t.id);
    entry.thinking = data.thinking?.type;
    let results = threads.map((t) => ({ id: t.id, bucket: /\[(act_now|reply|waiting_on|read_later)\]/.exec(t.subject)?.[1] ?? "reply", reason: `Sorted by the fake AI: ${t.subject}` }));
    if (mode.triage === "partial") results = results.slice(0, 1);
    const text = mode.triage === "bad" ? "I think the first one is urgent!" : JSON.stringify({ results });
    return { text, usage: USAGE.triage };
  }
  return null;
}

http
  .createServer(async (req, res) => {
    let body = "";
    for await (const chunk of req) body += chunk;
    const data = body ? JSON.parse(body) : {};
    const url = new URL(req.url, `http://localhost:${port}`);
    if (url.pathname === "/__mode") {
      mode = { ...mode, ...data };
      log = [];
      return json(res, 200, mode);
    }
    if (url.pathname === "/__log") return json(res, 200, log);

    if (url.pathname === "/v1/messages") {
      log.push({ service: "claude", model: data.model, continuing: String(data.system).includes("<reply_so_far>"), thinkingType: data.thinking?.type });
      if (mode.claude === "auth") return json(res, 401, { type: "error", error: { type: "authentication_error", message: "bad key" } });
      if (mode.claude === "down") return json(res, 529, { type: "error", error: { type: "overloaded_error", message: "Overloaded" } });
      // Mail sorting (a one-off, non-streamed request). Each thread gets the bucket written in its
      // subject as "[act_now]" etc. (else "reply"). Modes: triage "ok", "bad" (not JSON), "partial" (first thread only).
      const systemText = typeof data.system === "string" ? data.system : (data.system ?? []).map((b) => b.text).join("\n");
      const job = jobAnswer(systemText, data.messages[0].content, log[log.length - 1], data);
      if (job)
        return json(res, 200, {
          id: "msg_job", type: "message", role: "assistant", model: data.model, stop_reason: "end_turn", stop_sequence: null,
          content: [{ type: "text", text: job.text }],
          usage: { ...job.usage, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 },
        });
      // The checks the real API makes on a tool conversation.
      const blocks = (m) => (Array.isArray(m.content) ? m.content : []);
      const hasToolBlocks = data.messages.some((m) => blocks(m).some((b) => b.type === "tool_use" || b.type === "tool_result"));
      if (hasToolBlocks && !data.tools)
        return json(res, 400, { type: "error", error: { type: "invalid_request_error", message: "Requests which include tool_use or tool_result blocks must define tools." } });
      const prefixSignature = (upTo) =>
        createHash("sha256").update(JSON.stringify([data.system, data.tools ?? null, data.messages.slice(0, upTo)])).digest("hex");
      for (const [i, m] of data.messages.entries()) {
        for (const b of blocks(m)) {
          if (b.type === "thinking" && b.signature !== prefixSignature(i))
            return json(res, 400, { type: "error", error: { type: "invalid_request_error", message: "thinking block does not match the conversation it came from" } });
        }
      }
      sse(res);
      const send = (event, payload) => res.write(`event: ${event}\ndata: ${JSON.stringify({ type: event, ...payload })}\n\n`);
      send("message_start", { message: { id: "msg_1", type: "message", role: "assistant", model: data.model, content: [], stop_reason: null, usage: { input_tokens: 50, output_tokens: 0 } } });
      const last = data.messages[data.messages.length - 1];
      const toolResult = Array.isArray(last.content) ? last.content.find((b) => b.type === "tool_result") : null;
      const typed = [...data.messages].reverse().find((m) => m.role === "user" && typeof m.content === "string");
      const looping = (typed?.content ?? "").includes("TOOLLOOP");
      const statusPing = (data.tools ?? []).some((t) => t.name === "ping") && !toolResult;
      const ask = looping
        ? [null, "list_events", JSON.stringify({ date: new Date().toISOString().slice(0, 10) })]
        : statusPing
          ? [null, "ping", "{}"]
          : typeof last.content === "string"
          ? /TOOL (\w+) (\{.*\})/.exec(last.content)
          : null;
      log[log.length - 1].tools = (data.tools ?? []).map((t) => t.name);
      log[log.length - 1].toolChoice = data.tool_choice?.type ?? "auto";
      if (toolResult) log[log.length - 1].toolResult = toolResult.content;
      // Like a real model, it only calls a tool it was offered.
      if (data.tools && ask && data.tools.some((t) => t.name === ask[1]) && data.tool_choice?.type !== "none") {
        // Ask for a tool, as Claude does: a short progress note (a thinking
        // block, signed for this exact conversation), then the tool call.
        const signature = prefixSignature(data.messages.length);
        send("content_block_start", { index: 0, content_block: { type: "thinking", thinking: "", signature: "" } });
        send("content_block_delta", { index: 0, delta: { type: "thinking_delta", thinking: "Checking the calendar." } });
        send("content_block_delta", { index: 0, delta: { type: "signature_delta", signature } });
        send("content_block_stop", { index: 0 });
        send("content_block_start", { index: 1, content_block: { type: "tool_use", id: `toolu_${log.length}`, name: ask[1], input: {} } });
        send("content_block_delta", { index: 1, delta: { type: "input_json_delta", partial_json: ask[2] } });
        send("content_block_stop", { index: 1 });
        send("message_delta", { delta: { stop_reason: "tool_use" }, usage: { output_tokens: 20 } });
        send("message_stop", {});
        return res.end();
      }
      send("content_block_start", { index: 0, content_block: { type: "text", text: "" } });
      // A fast model (Haiku) asked something it can't do with the tools it has says so ("NEEDSCALENDAR" in the request).
      // Like a real model, it says so when it can't do the request with the tools it has: "NEEDSCALENDAR" in the
      // request, or a "TOOL <name>" it wasn't offered.
      const notOffered = ask && ask[1] !== "ping" && !(data.tools ?? []).some((t) => t.name === ask[1]);
      const cantHere = String(data.model).includes("haiku") && ((typed?.content ?? "").includes("NEEDSCALENDAR") || Boolean(notOffered));
      const parts = data.max_tokens <= 200 ? ["ready"] : toolResult ? [`Tool said: ${toolResult.content}`] : cantHere ? ["Sorry, I can't ", "reach your calendar from here."] : CLAUDE_REPLY;
      for (const [i, text] of parts.entries()) {
        if (mode.claude === "cut" && i === 1) {
          await wait(30);
          return res.destroy(); // the connection drops halfway
        }
        send("content_block_delta", { index: 0, delta: { type: "text_delta", text } });
        await wait(10);
      }
      send("content_block_stop", { index: 0 });
      send("message_delta", { delta: { stop_reason: "end_turn" }, usage: { output_tokens: 20 } });
      send("message_stop", {});
      return res.end();
    }

    const chat = url.pathname.match(/^\/(v1|openrouter|gemini)\/chat\/completions$/);
    if (chat) {
      const service = chat[1] === "v1" ? "backup" : chat[1];
      const continuing = data.messages[0].content.includes("<reply_so_far>");
      log.push({
        service, model: data.model, models: data.models, continuing, tools: (data.tools ?? []).map((t) => t.function.name), toolChoice: data.tool_choice,
        system: String(data.messages[0].content),
        history: data.messages.filter((m) => m.role === "user" || m.role === "assistant").map((m) => m.content ?? ""),
      });
      if (mode[service] === "auth") return json(res, 401, { error: { message: "bad key" } });
      if (mode[service] === "down") return json(res, 503, { error: { message: "down" } });
      // OpenRouter's free daily allowance used up (per account; resets at the time in the header).
      if (mode[service] === "cap") {
        res.writeHead(429, { "content-type": "application/json", "x-ratelimit-reset": String(Date.now() + 3 * 3600_000) });
        return res.end(JSON.stringify({ error: { message: "Rate limit exceeded: free-models-per-day" } }));
      }
      // Gemini 3, as Google documents it: every tool call sent back must carry the thought signature it came
      // with (tool_calls[].extra_content.google.thought_signature), and a tool-call turn may not carry text.
      if (service === "gemini") {
        for (const m of data.messages.filter((m) => m.role === "assistant" && m.tool_calls)) {
          if (m.tool_calls.some((c) => c.extra_content?.google?.thought_signature !== `sig-${c.function.name}`))
            return json(res, 400, { error: { message: "Function call is missing a thought_signature in functionCall parts." } });
          if (m.content) return json(res, 400, { error: { message: "A function call turn may not include text." } });
        }
      }
      // A model that isn't available on the account (e.g. not on the free tier): every model whose name is in
      // mode.unavailable fails, so the rotation moves on.
      if ((mode.unavailable ?? []).includes(data.model)) return json(res, 404, { error: { message: `model ${data.model} not found` } });
      const job = jobAnswer(String(data.messages[0].content), String(data.messages[1]?.content ?? ""), log[log.length - 1], data);
      sse(res);
      const chunk = (delta, extra = {}) => res.write(`data: ${JSON.stringify({ model: data.model, choices: [{ delta, ...extra }] })}\n\n`);
      const last = data.messages[data.messages.length - 1];
      const typed = [...data.messages].reverse().find((m) => m.role === "user");
      // Tools, OpenAI style: "TOOL <name> <json>" in the newest user message asks for that tool (ping for the
      // status check); after the tool result, the answer is "Tool said: <result>".
      const ask = /TOOL (\w+) (\{.*\})/.exec(typed?.content ?? "") ?? (/ping tool/.test(typed?.content ?? "") ? [null, "ping", "{}"] : null);
      if (job) {
        chunk({ content: job.text });
        chunk({}, { finish_reason: "stop" });
        res.write(`data: ${JSON.stringify({ model: data.model, choices: [], usage: { prompt_tokens: job.usage.input_tokens, completion_tokens: job.usage.output_tokens } })}\n\n`);
        res.write("data: [DONE]\n\n");
        return res.end();
      }
      if (data.tools && ask && data.tools.some((t) => t.function.name === ask[1]) && last.role !== "tool" && data.tool_choice !== "none") {
        if (service === "gemini") {
          // Gemini: a short note, then the whole call in one piece, no index, with its thought signature;
          // the round ends with finish_reason "stop".
          chunk({ content: "One moment. " });
          chunk({ tool_calls: [{ id: `call_${log.length}`, type: "function", function: { name: ask[1], arguments: ask[2] }, extra_content: { google: { thought_signature: `sig-${ask[1]}` } } }] }, { finish_reason: "stop" });
        } else {
          chunk({ tool_calls: [{ index: 0, id: `call_${log.length}`, type: "function", function: { name: ask[1], arguments: "" } }] });
          chunk({ tool_calls: [{ index: 0, function: { arguments: ask[2] } }] }, { finish_reason: "tool_calls" });
        }
        res.write("data: [DONE]\n\n");
        return res.end();
      }
      if (last.role === "tool") log[log.length - 1].toolResult = last.content;
      const parts =
        last.role === "tool" ? [data.max_tokens <= 200 ? "ready" : `Tool said: ${last.content}`] : data.max_tokens <= 200 ? ["ready"] : continuing ? BACKUP_REPLY : [`Here is a full answer from ${service === "gemini" ? "Gemini" : "the backup"}.`];
      for (const text of parts) {
        chunk({ content: text });
        await wait(10);
      }
      chunk({}, { finish_reason: "stop" });
      res.write(`data: ${JSON.stringify({ model: data.model, choices: [], usage: { prompt_tokens: 60, completion_tokens: 12 } })}\n\n`);
      res.write("data: [DONE]\n\n");
      return res.end();
    }
    json(res, 404, { error: { message: "not found" } });
  })
  .listen(port, () => console.log(`fake AI on ${port}`));
