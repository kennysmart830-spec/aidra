import "server-only";
import {
  CALENDAR_TOOLS,
  MAIL_TOOLS,
  REMINDER_TOOLS,
  TASK_TOOLS,
  assistantSystemPrompt,
  isAssistantTool,
  brainShifts,
  contextLine,
  continuationNote,
  costOf,
  demoReply,
  gatewayModelId,
  joinContinuation,
  modelForJob,
  rotatesModels,
  shiftOrder,
  type AiJob,
  type Brain,
  type BrainHealth,
  type ChatMessageData,
  type TokenUsage,
} from "@aidra/core";
import Anthropic from "@anthropic-ai/sdk";
import { getVercelOidcToken } from "@vercel/oidc";
import { sql } from "drizzle-orm";
import { runAssistantTool } from "./assistant-tools-server";
import { hasCalendar, runCalendarTool, type ToolRun } from "./calendar-tools-server";
import { gmailAccount } from "./gmail";
import { db, schema } from "./db";

const MAX_HISTORY = 20;
const MAX_CHARS = 4000;
const MAX_TOKENS = 4000;
/** Most tool rounds in one reply (look up, then change, then a little slack). */
const MAX_TOOL_ROUNDS = 6;
/** A brain that goes quiet this long (before or during its reply) is treated as down. */
const FIRST_WORD_TIMEOUT_MS = 25_000;
const IDLE_TIMEOUT_MS = 20_000;

/**
 * Test seam: against a local test database only, AIDRA_TEST_AI_URL points
 * every brain at a fake AI service (scripts/fake-ai.mjs).
 */
const testAi =
  process.env.AIDRA_TEST_AI_URL && /@(localhost|127\.0\.0\.1)[:/]/.test(process.env.DATABASE_URL ?? "")
    ? process.env.AIDRA_TEST_AI_URL
    : null;
const GATEWAY_URL = testAi ?? "https://ai-gateway.vercel.sh";
const OPENROUTER_URL = testAi ? `${testAi}/openrouter` : "https://openrouter.ai/api/v1";
const GEMINI_URL = testAi ? `${testAi}/gemini` : "https://generativelanguage.googleapis.com/v1beta/openai";

/** "shifts" when at least one AI service is connected, "demo" otherwise. */
export type BrainMode = "shifts" | "demo";

/** The brains on duty, strongest first (see packages/core/src/brains.ts). */
export function shifts(): Brain[] {
  return brainShifts(process.env, modelForJob("conversation", process.env));
}

export function brainMode(): BrainMode {
  return shifts().length > 0 ? "shifts" : "demo";
}

/** When each brain last failed, for this server instance. */
const health: BrainHealth = {};

let directClient: Anthropic | null = null;

/** A Claude client for the brain. Gateway clients are made per request: an OIDC token is short-lived. */
async function claudeClient(brain: Brain): Promise<Anthropic> {
  // No automatic retries: the next shift takes over at once instead.
  if (brain.kind === "anthropic") return (directClient ??= new Anthropic({ maxRetries: 0 }));
  return new Anthropic({ authToken: await gatewayToken(), baseURL: GATEWAY_URL, maxRetries: 0 });
}

async function gatewayToken(): Promise<string> {
  return process.env.AI_GATEWAY_API_KEY ?? (await getVercelOidcToken());
}

interface BrainInput {
  system: string;
  messages: Anthropic.MessageParam[];
  maxTokens: number;
  /** Tools this reply may use, and how to run them. */
  tools?: { definitions: readonly Anthropic.Tool[]; run(name: string, input: Record<string, unknown>): Promise<ToolRun> };
}

interface BrainResult {
  model: string;
  usage: TokenUsage;
  refused?: boolean;
  /** How many rounds of tool calls ran before the answer. */
  toolRounds?: number;
}

/** Thrown when a brain says nothing for too long. */
class QuietError extends Error {}

/**
 * Calls `onQuiet` if `touch` is not called within the time allowed: first
 * FIRST_WORD_TIMEOUT_MS, then IDLE_TIMEOUT_MS between pieces of the reply.
 */
function quietWatch(onQuiet: () => void) {
  let timer = setTimeout(onQuiet, FIRST_WORD_TIMEOUT_MS);
  return {
    touch() {
      clearTimeout(timer);
      timer = setTimeout(onQuiet, IDLE_TIMEOUT_MS);
    },
    stop() {
      clearTimeout(timer);
    },
  };
}

/**
 * Claude, directly or through the Gateway. Thinking only between tool calls
 * and low effort: quick and inexpensive. With tools, Claude may look up and
 * change the calendar; each round's tool results go back to it until it answers.
 */
async function* runClaude(brain: Brain, input: BrainInput): AsyncGenerator<string, BrainResult> {
  const client = await claudeClient(brain);
  const controller = new AbortController();
  const watch = quietWatch(() => controller.abort(new QuietError("No answer in time")));
  const messages = [...input.messages];
  const usage: TokenUsage = { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0 };
  try {
    for (let round = 0; ; round++) {
      // The tools stay the same on every round: Claude's thinking is tied to the
      // system prompt, the tools and the history, so changing them mid-reply can
      // fail the request. On the last round tool_choice "none" makes it answer.
      const lastRound = round >= MAX_TOOL_ROUNDS;
      const stream = client.messages.stream(
        {
          model: brain.model,
          max_tokens: input.maxTokens,
          system: input.system,
          messages,
          ...(input.tools
            ? { tools: [...input.tools.definitions], ...(lastRound ? { tool_choice: { type: "none" as const } } : {}) }
            : {}),
          thinking: { type: "between_tools" },
          output_config: { effort: "low" },
          cache_control: { type: "ephemeral" },
        },
        { signal: controller.signal },
      );
      for await (const event of stream) {
        watch.touch();
        if (event.type === "content_block_delta" && event.delta.type === "text_delta") yield event.delta.text;
      }
      const final = await stream.finalMessage();
      const cacheRead = final.usage.cache_read_input_tokens ?? 0;
      const cacheWrite = final.usage.cache_creation_input_tokens ?? 0;
      usage.inputTokens += final.usage.input_tokens + cacheWrite;
      usage.outputTokens += final.usage.output_tokens;
      usage.cacheReadTokens = (usage.cacheReadTokens ?? 0) + cacheRead;

      const calls = final.content.filter((b): b is Anthropic.ToolUseBlock => b.type === "tool_use");
      if (final.stop_reason !== "tool_use" || calls.length === 0 || !input.tools || lastRound) {
        return { model: brain.model, usage, refused: final.stop_reason === "refusal", toolRounds: round };
      }
      // Run the tools one at a time (a change may depend on the look-up before it).
      const results: Anthropic.ToolResultBlockParam[] = [];
      for (const call of calls) {
        const run = await input.tools!.run(call.name, (call.input ?? {}) as Record<string, unknown>);
        watch.touch();
        results.push({ type: "tool_result", tool_use_id: call.id, content: run.result, ...(run.isError ? { is_error: true } : {}) });
      }
      // Claude's whole turn goes back unchanged, thinking blocks included (the API requires it).
      messages.push({ role: "assistant", content: final.content }, { role: "user", content: results });
      // Keep the words of each round apart.
      if (final.content.some((b) => b.type === "text")) yield "\n\n";
    }
  } finally {
    watch.stop();
  }
}

interface ToolCallDelta {
  index?: number;
  id?: string;
  function?: { name?: string; arguments?: string };
}

interface ChatChunk {
  model?: string;
  choices?: { delta?: { content?: string | null; tool_calls?: ToolCallDelta[] }; finish_reason?: string | null }[];
  usage?: { prompt_tokens?: number; completion_tokens?: number; prompt_tokens_details?: { cached_tokens?: number } };
  error?: { message?: string };
}

type ChatMessage =
  | { role: "system" | "user"; content: string }
  | { role: "assistant"; content: string | null; tool_calls?: { id: string; type: "function"; function: { name: string; arguments: string } }[] }
  | { role: "tool"; tool_call_id: string; content: string };

/** Where an OpenAI-compatible brain is, and its key. */
async function chatEndpoint(brain: Brain): Promise<{ url: string; key: string }> {
  if (brain.kind === "gateway-backup") return { url: `${GATEWAY_URL}/v1/chat/completions`, key: await gatewayToken() };
  if (brain.kind === "gemini") return { url: `${GEMINI_URL}/chat/completions`, key: process.env.GEMINI_API_KEY as string };
  return { url: `${OPENROUTER_URL}/chat/completions`, key: process.env.OPENROUTER_API_KEY as string };
}

/** The same tools, in the OpenAI function-calling shape that Gemini, OpenRouter and the Gateway take. */
function chatTools(defs: readonly Anthropic.Tool[]) {
  return defs.map((t) => ({ type: "function" as const, function: { name: t.name, description: t.description ?? "", parameters: t.input_schema } }));
}

/**
 * One model through an OpenAI-compatible service, with tool rounds: the model
 * asks for tools, Aidra runs them and sends the results back, until it answers
 * (at most MAX_TOOL_ROUNDS; then it must answer without tools).
 */
async function* runChatModel(brain: Brain, model: string, input: BrainInput): AsyncGenerator<string, BrainResult> {
  const { url, key } = await chatEndpoint(brain);
  const controller = new AbortController();
  const watch = quietWatch(() => controller.abort(new QuietError("No answer in time")));
  const messages: ChatMessage[] = [
    { role: "system", content: input.system },
    ...input.messages.map((m) => ({ role: m.role, content: typeof m.content === "string" ? m.content : "" })),
  ];
  const tools = input.tools ? chatTools(input.tools.definitions) : undefined;
  const usage: TokenUsage = { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0 };
  let servedBy = model;
  try {
    for (let round = 0; ; round++) {
      const lastRound = round >= MAX_TOOL_ROUNDS;
      const response = await fetch(url, {
        method: "POST",
        signal: controller.signal,
        headers: {
          Authorization: `Bearer ${key}`,
          "Content-Type": "application/json",
          ...(brain.kind === "openrouter" ? { "X-Title": "Aidra" } : {}),
        },
        body: JSON.stringify({
          model,
          // The AI Gateway tries the backups itself; Gemini and OpenRouter rotate in Aidra (runChatCompletions).
          ...(brain.kind === "gateway-backup" ? { models: brain.backups, reasoning: { effort: "low" } } : {}),
          messages,
          ...(tools ? { tools, tool_choice: lastRound ? "none" : "auto" } : {}),
          max_tokens: input.maxTokens,
          stream: true,
          ...(brain.kind === "gemini" ? {} : { stream_options: { include_usage: true } }),
        }),
      });
      if (!response.ok || !response.body) {
        const detail = await response.text().catch(() => "");
        throw new BrainHttpError(response.status, detail.slice(0, 200));
      }
      const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
      let buffer = "";
      let text = "";
      let finish: string | null = null;
      const calls = new Map<number, { id: string; name: string; args: string }>();
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        watch.touch();
        buffer += value;
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines) {
          const data = line.startsWith("data:") ? line.slice(5).trim() : "";
          if (!data || data === "[DONE]") continue;
          const chunk = JSON.parse(data) as ChatChunk;
          if (chunk.error) throw new Error(chunk.error.message ?? "The AI service reported an error");
          if (chunk.model) servedBy = chunk.model;
          const choice = chunk.choices?.[0];
          const piece = choice?.delta?.content;
          if (piece) {
            text += piece;
            yield piece;
          }
          for (const [i, d] of (choice?.delta?.tool_calls ?? []).entries()) {
            const slot = d.index ?? i;
            const call = calls.get(slot) ?? { id: "", name: "", args: "" };
            if (d.id) call.id = d.id;
            if (d.function?.name) call.name += d.function.name;
            if (d.function?.arguments) call.args += d.function.arguments;
            calls.set(slot, call);
          }
          if (choice?.finish_reason) finish = choice.finish_reason;
          if (chunk.usage) {
            const cached = chunk.usage.prompt_tokens_details?.cached_tokens ?? 0;
            usage.inputTokens += (chunk.usage.prompt_tokens ?? 0) - cached;
            usage.outputTokens += chunk.usage.completion_tokens ?? 0;
            usage.cacheReadTokens = (usage.cacheReadTokens ?? 0) + cached;
          }
        }
      }
      const toolCalls = [...calls.values()].filter((c) => c.name);
      // Some services end a tool round with finish_reason "stop"; the tool calls themselves decide.
      if (!input.tools || lastRound || toolCalls.length === 0) return { model: servedBy, usage, toolRounds: round };
      void finish;
      const withIds = toolCalls.map((c, i) => ({ ...c, id: c.id || `call_${round}_${i}` }));
      messages.push({
        role: "assistant",
        content: text || null,
        tool_calls: withIds.map((c) => ({ id: c.id, type: "function" as const, function: { name: c.name, arguments: c.args || "{}" } })),
      });
      for (const c of withIds) {
        let args: Record<string, unknown> = {};
        try {
          args = c.args ? (JSON.parse(c.args) as Record<string, unknown>) : {};
        } catch {
          messages.push({ role: "tool", tool_call_id: c.id, content: JSON.stringify({ error: "The tool input wasn't valid JSON. Try again." }) });
          continue;
        }
        const run = await input.tools.run(c.name, args);
        watch.touch();
        messages.push({ role: "tool", tool_call_id: c.id, content: run.result });
      }
      if (text) yield "\n\n";
    }
  } finally {
    watch.stop();
  }
}

/**
 * Other companies' models through an OpenAI-compatible service. The AI
 * Gateway tries its backups itself. For Gemini and OpenRouter, Aidra rotates:
 * each model in turn, skipping ones that failed in the last minute, until one
 * starts answering. A model that fails after it started answering hands over
 * to the next shift (which carries on from where it stopped).
 */
async function* runChatCompletions(brain: Brain, input: BrainInput): AsyncGenerator<string, BrainResult> {
  if (!rotatesModels(brain)) return yield* runChatModel(brain, brain.model, input);
  const models = [brain.model, ...brain.backups];
  const rested = shiftOrder(
    models.map((m) => ({ ...brain, id: `${brain.id}:${m}`, model: m })),
    health,
    Date.now(),
  );
  let lastError: unknown = new Error("No model answered.");
  for (const candidate of rested) {
    let started = false;
    // A model that already changed something (a tool that acted) must not be retried on the next model.
    let acted = false;
    const tools = input.tools
      ? {
          ...input.tools,
          run: async (name: string, args: Record<string, unknown>) => {
            const r = await input.tools!.run(name, args);
            if (r.acted) acted = true;
            return r;
          },
        }
      : undefined;
    try {
      const run = runChatModel(brain, candidate.model, { ...input, ...(tools ? { tools } : {}) });
      for (;;) {
        const step = await run.next();
        if (step.done) {
          delete health[candidate.id];
          return step.value;
        }
        started = true;
        yield step.value;
      }
    } catch (error) {
      health[candidate.id] = Date.now();
      if (started || acted) throw error;
      lastError = error;
      console.error(`${brain.label} model ${candidate.model} failed, trying the next:`, error instanceof Error ? error.message : error);
    }
  }
  throw lastError;
}

class BrainHttpError extends Error {
  constructor(
    readonly status: number,
    detail: string,
  ) {
    super(`HTTP ${status}${detail ? `: ${detail}` : ""}`);
  }
}

function runBrain(brain: Brain, input: BrainInput): AsyncGenerator<string, BrainResult> {
  return brain.kind === "anthropic" || brain.kind === "gateway-claude"
    ? runClaude(brain, input)
    : runChatCompletions(brain, input);
}

/** The conversation so far, oldest first, from the user's sync log. */
export async function conversationHistory(userId: string, conversationId: string): Promise<ChatMessageData[]> {
  const result = await db.execute(sql`
    select distinct on (entity_id) entity_id, seq, data
    from sync_events
    where user_id = ${userId} and entity = 'message' and op = 'upsert'
      and data->>'conversationId' = ${conversationId}
    order by entity_id, seq desc
  `);
  const rows = result.rows as { seq: number | string; data: ChatMessageData }[];
  return rows
    .sort((a, b) => Number(a.seq) - Number(b.seq))
    .map((r) => r.data)
    .slice(-MAX_HISTORY);
}

/** Turns stored messages into an alternating user/assistant list that starts with the user. */
function toApiMessages(history: ChatMessageData[], latestUserText: string, context: string): Anthropic.MessageParam[] {
  const turns: { role: "user" | "assistant"; text: string }[] = [];
  for (const m of history) {
    const text = m.text.slice(0, MAX_CHARS);
    const last = turns[turns.length - 1];
    if (last && last.role === m.role) last.text += `\n\n${text}`;
    else turns.push({ role: m.role, text });
  }
  while (turns.length > 0 && turns[0]!.role !== "user") turns.shift();
  // The newest user message carries the current date and time.
  const lastTurn = turns[turns.length - 1];
  if (lastTurn && lastTurn.role === "user") lastTurn.text = `${context}\n\n${latestUserText.slice(0, MAX_CHARS)}`;
  else turns.push({ role: "user", text: `${context}\n\n${latestUserText.slice(0, MAX_CHARS)}` });
  return turns.map((t) => ({ role: t.role, content: t.text }));
}

async function recordUsage(userId: string, model: string, usage: TokenUsage, job: AiJob = "conversation") {
  const cost = costOf(model, usage);
  await db.insert(schema.aiUsage).values({
    userId,
    job,
    model,
    inputTokens: usage.inputTokens,
    outputTokens: usage.outputTokens,
    cacheReadTokens: usage.cacheReadTokens ?? 0,
    costUsd: Number.isFinite(cost) ? cost.toFixed(6) : "0",
  });
}

export interface ReplyRequest {
  userId: string;
  userName: string;
  assistantName: string;
  timeZone: string;
  history: ChatMessageData[]; // includes the new user message as the last item
  userText: string;
}

/**
 * Streams Aidra's reply as text chunks. The brains work in shifts: the
 * strongest one that is up answers; if it fails, the next takes over, carrying
 * on from where the reply stopped. With no AI connected, or every brain down
 * before a word was said, Aidra gives the demo reply so the app keeps working.
 */
export async function* streamReply(req: ReplyRequest): AsyncGenerator<string> {
  const order = shiftOrder(shifts(), health, Date.now());
  if (order.length === 0) {
    yield* demoWords(req);
    return;
  }

  // Every brain gets the tools: reminders and tasks always; the calendar and mail when connected.
  const [calendar, mail] = await Promise.all([hasCalendar(req.userId).catch(() => false), gmailAccount(req.userId).then(Boolean).catch(() => false)]);
  const system = assistantSystemPrompt({
    assistantName: req.assistantName,
    userName: req.userName,
    timeZone: req.timeZone,
    calendar: calendar ? "tools" : "not_connected",
    organiser: true,
    mail: mail ? "tools" : "not_connected",
  });
  const messages = toApiMessages(req.history.slice(0, -1), req.userText, contextLine(new Date(), req.timeZone));
  /** Changes made (or sent to Needs you) during this reply. */
  const acted: string[] = [];
  const definitions = [...(calendar ? CALENDAR_TOOLS : []), ...REMINDER_TOOLS, ...TASK_TOOLS, ...(mail ? MAIL_TOOLS : [])] as readonly Anthropic.Tool[];
  const tools: BrainInput["tools"] = {
    definitions,
    async run(name, input) {
      const run = isAssistantTool(name)
        ? await runAssistantTool(req.userId, req.timeZone, name, input)
        : await runCalendarTool(req.userId, req.timeZone, name, input);
      if (run.acted) acted.push(run.acted);
      return run;
    },
  };

  let said = "";
  for (const brain of order) {
    const continuing = said.length > 0;
    const input: BrainInput = {
      system: continuing ? `${system}\n\n${continuationNote(said)}` : system,
      messages,
      maxTokens: MAX_TOKENS,
      tools,
    };
    // When carrying on, hold back the first words to drop any repeated opening.
    let held = continuing ? "" : null;
    try {
      const run = runBrain(brain, input);
      let result: BrainResult;
      for (;;) {
        const step = await run.next();
        if (step.done) {
          result = step.value;
          break;
        }
        if (held !== null) {
          held += step.value;
          if (held.length < 100) continue;
          const text = joinContinuation(said, held);
          held = null;
          said += text;
          yield text;
          continue;
        }
        said += step.value;
        yield step.value;
      }
      if (held) {
        const text = joinContinuation(said, held);
        said += text;
        yield text;
      }
      delete health[brain.id];
      await recordUsage(req.userId, result.model, result.usage).catch((e) => console.error("Could not record AI usage:", e));
      if (result.refused && acted.length > 0) yield `\n\nWhat I did: ${acted.join("; ")}.`;
      else if (result.refused) yield* afterRefusal(req, input, said);
      return;
    } catch (error) {
      health[brain.id] = Date.now();
      console.error(`AI shift "${brain.label}" failed, handing over:`, error instanceof Error ? error.message : error);
      // Never hand over after something was changed: the next brain might do it twice.
      if (acted.length > 0) {
        yield `\n\nI lost my connection there. What I did: ${acted.join("; ")}.`;
        return;
      }
    }
  }

  // Every brain failed.
  if (said.length === 0) yield* demoWords(req);
  else yield "\n\n(I lost my connection there. Please ask me again.)";
}

async function* demoWords(req: ReplyRequest): AsyncGenerator<string> {
  const words = demoReply(req.userText, req.assistantName).split(/(\s+)/);
  for (const w of words) {
    yield w;
    await new Promise((r) => setTimeout(r, 18));
  }
}

/**
 * Claude declined. Retry once on the previous Sonnet (thinking on, its
 * default), as the API guidance advises when thinking is off; otherwise say so.
 */
async function* afterRefusal(req: ReplyRequest, input: BrainInput, said: string): AsyncGenerator<string> {
  const gateway = !process.env.ANTHROPIC_API_KEY;
  const model = gateway ? gatewayModelId("claude-sonnet-5") : "claude-sonnet-5";
  if (said.trim().length === 0) {
    try {
      const client = gateway
        ? new Anthropic({ authToken: await gatewayToken(), baseURL: GATEWAY_URL })
        : (directClient ??= new Anthropic());
      const retry = await client.messages.create({
        model,
        max_tokens: input.maxTokens,
        system: input.system,
        messages: input.messages,
        output_config: { effort: "low" },
      });
      await recordUsage(req.userId, gateway ? "anthropic/claude-sonnet-5.5" : "claude-sonnet-5-5", {
        inputTokens: retry.usage.input_tokens,
        outputTokens: retry.usage.output_tokens,
      }).catch(() => {});
      if (retry.stop_reason !== "refusal") {
        for (const block of retry.content) if (block.type === "text") yield block.text;
        return;
      }
    } catch {
      // fall through to the polite message below
    }
  }
  yield "\n\nI can\u2019t help with that one. Is there something else I can do?";
}

export interface ShiftStatus {
  label: string;
  working: boolean;
  detail: string;
}

export interface BrainStatus {
  mode: BrainMode;
  working: boolean;
  detail: string;
  shifts: ShiftStatus[];
}

let lastCheck: { at: number; result: BrainStatus } | null = null;

/** A harmless tool for the status check. */
const STATUS_TOOLS: NonNullable<BrainInput["tools"]> = {
  definitions: [{ name: "ping", description: "Returns the word ready.", input_schema: { type: "object", properties: {} } }],
  run: async () => ({ result: "ready", isError: false }),
};

/**
 * A tiny real request to each brain on duty, to confirm it answers (cached for
 * 10 minutes, so it costs a fraction of a cent at most).
 */
export async function checkBrain(): Promise<BrainStatus> {
  const all = shifts();
  if (all.length === 0) return { mode: "demo", working: false, detail: "No AI connected; demo replies.", shifts: [] };
  if (lastCheck && Date.now() - lastCheck.at < 10 * 60_000) return lastCheck.result;
  const results = await Promise.all(
    all.map(async (brain): Promise<ShiftStatus> => {
      try {
        let text = "";
        // Every brain makes one tool call, so the check covers the tool round
        // trip as Aidra uses it (for Claude: its turn and thinking sent back).
        const run = runBrain(brain, {
          system: "You are a status check.",
          messages: [{ role: "user", content: "Call the ping tool once, then reply with the single word it returned." }],
          maxTokens: 200,
          tools: STATUS_TOOLS,
        });
        let step = await run.next();
        while (!step.done) {
          text += step.value;
          step = await run.next();
        }
        const rounds = step.value.toolRounds ?? 0;
        const toolNote = rounds > 0 ? " (tool call worked)" : " (no tool call made)";
        return { label: brain.label, working: true, detail: `${step.value.model} answered: ${text.trim().slice(0, 30)}${toolNote}` };
      } catch (error) {
        return { label: brain.label, working: false, detail: explain(error) };
      }
    }),
  );
  const up = results.filter((r) => r.working).length;
  const result: BrainStatus = {
    mode: "shifts",
    working: up > 0,
    detail: up > 0 ? `${up} of ${results.length} brains answering.` : "No brain answered; demo replies for now.",
    shifts: results,
  };
  lastCheck = { at: Date.now(), result };
  return result;
}

function explain(error: unknown): string {
  const status =
    error instanceof Anthropic.APIError ? error.status : error instanceof BrainHttpError ? error.status : undefined;
  // The service's own reason, shortened (it never contains the key).
  const reason = error instanceof Error ? ` (${error.message.replace(/\s+/g, " ").slice(0, 160)})` : "";
  if (status === 402) return `No credit on this account yet.${reason}`;
  if (status === 401 || status === 403) return `The service did not accept the key.${reason}`;
  if (status === 429) return "Busy (rate limited).";
  if (error instanceof QuietError || (error instanceof Error && error.name === "AbortError")) return "No answer in time.";
  return `Did not answer (${status ?? (error instanceof Error ? error.message.slice(0, 80) : "network error")}).`;
}

/** Thrown when no Claude brain could answer a one-off request. */
export class NoBrainAvailable extends Error {
  constructor() {
    super("No AI answered.");
  }
}

/**
 * A one-off Claude request for a background job (e.g. "triage": sorting mail),
 * on the model chosen for that job in packages/core/src/models.ts. Claude
 * first (direct, then the Gateway; no thinking, low effort), then the free
 * brains (Gemini, OpenRouter's free models). Records the cost under the job's
 * name. Throws NoBrainAvailable when nothing answers, so the caller can fall back.
 */
export async function askClaudeOnce(req: {
  userId: string;
  job: AiJob;
  system: string;
  user: string;
  maxTokens?: number;
}): Promise<string> {
  const model = modelForJob(req.job, process.env);
  const claude = shiftOrder(shifts(), health, Date.now()).filter((b) => b.kind === "anthropic" || b.kind === "gateway-claude");
  for (const brain of claude) {
    const wire = brain.kind === "anthropic" ? model : gatewayModelId(model);
    try {
      const client = await claudeClient(brain);
      const reply = await client.messages.create(
        {
          model: wire,
          max_tokens: req.maxTokens ?? 2000,
          system: [{ type: "text", text: req.system, cache_control: { type: "ephemeral" } }],
          messages: [{ role: "user", content: req.user }],
          thinking: { type: "disabled" },
          output_config: { effort: "low" },
        },
        { timeout: 60_000 },
      );
      delete health[brain.id];
      const cacheRead = reply.usage.cache_read_input_tokens ?? 0;
      const cacheWrite = reply.usage.cache_creation_input_tokens ?? 0;
      await recordUsage(
        req.userId,
        wire,
        { inputTokens: reply.usage.input_tokens + cacheWrite, outputTokens: reply.usage.output_tokens, cacheReadTokens: cacheRead },
        req.job,
      ).catch((e) => console.error("Could not record AI usage:", e));
      if (reply.stop_reason === "refusal") throw new NoBrainAvailable();
      return reply.content.map((b) => (b.type === "text" ? b.text : "")).join("");
    } catch (error) {
      if (error instanceof NoBrainAvailable) throw error;
      health[brain.id] = Date.now();
      console.error(`AI shift "${brain.label}" failed for ${req.job}:`, error instanceof Error ? error.message : error);
    }
  }
  // Without Claude, the free brains (Gemini, then OpenRouter's free models) do the job.
  const free = shiftOrder(shifts(), health, Date.now()).filter(rotatesModels);
  for (const brain of free) {
    try {
      const run = runChatCompletions(brain, {
        system: req.system,
        messages: [{ role: "user", content: req.user }],
        maxTokens: req.maxTokens ?? 2000,
      });
      let text = "";
      for (;;) {
        const step = await run.next();
        if (step.done) {
          await recordUsage(req.userId, step.value.model, step.value.usage, req.job).catch((e) => console.error("Could not record AI usage:", e));
          break;
        }
        text += step.value;
      }
      delete health[brain.id];
      if (text.trim()) return text;
    } catch (error) {
      health[brain.id] = Date.now();
      console.error(`AI shift "${brain.label}" failed for ${req.job}:`, error instanceof Error ? error.message : error);
    }
  }
  throw new NoBrainAvailable();
}
