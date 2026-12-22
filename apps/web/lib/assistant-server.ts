import "server-only";
import {
  CALENDAR_TOOLS,
  assistantSystemPrompt,
  brainShifts,
  contextLine,
  continuationNote,
  costOf,
  demoReply,
  gatewayModelId,
  joinContinuation,
  modelForJob,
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
import { hasCalendar, runCalendarTool, type ToolRun } from "./calendar-tools-server";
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
  /** Tools this reply may use (Claude brains only), and how to run them. */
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

interface ChatChunk {
  model?: string;
  choices?: { delta?: { content?: string | null } }[];
  usage?: { prompt_tokens?: number; completion_tokens?: number; prompt_tokens_details?: { cached_tokens?: number } };
  error?: { message?: string };
}

/**
 * Other companies' models through an OpenAI-compatible service (the AI
 * Gateway or OpenRouter). The service itself tries `brain.backups` in order
 * if the first model is down.
 */
async function* runChatCompletions(brain: Brain, input: BrainInput): AsyncGenerator<string, BrainResult> {
  const isGateway = brain.kind === "gateway-backup";
  const url = `${isGateway ? GATEWAY_URL + "/v1" : OPENROUTER_URL}/chat/completions`;
  const key = isGateway ? await gatewayToken() : (process.env.OPENROUTER_API_KEY as string);
  const controller = new AbortController();
  const watch = quietWatch(() => controller.abort(new QuietError("No answer in time")));
  try {
    const response = await fetch(url, {
      method: "POST",
      signal: controller.signal,
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
        ...(isGateway ? {} : { "X-Title": "Aidra" }),
      },
      body: JSON.stringify({
        model: brain.model,
        models: brain.backups,
        messages: [
          { role: "system", content: input.system },
          ...input.messages.map((m) => ({ role: m.role, content: typeof m.content === "string" ? m.content : "" })),
        ],
        max_tokens: input.maxTokens,
        stream: true,
        stream_options: { include_usage: true },
        reasoning: { effort: "low" },
      }),
    });
    if (!response.ok || !response.body) {
      const detail = await response.text().catch(() => "");
      throw new BrainHttpError(response.status, detail.slice(0, 200));
    }
    let model = brain.model;
    const usage: TokenUsage = { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0 };
    const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
    let buffer = "";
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
        if (chunk.model) model = chunk.model;
        const text = chunk.choices?.[0]?.delta?.content;
        if (text) yield text;
        if (chunk.usage) {
          const cached = chunk.usage.prompt_tokens_details?.cached_tokens ?? 0;
          usage.inputTokens = (chunk.usage.prompt_tokens ?? 0) - cached;
          usage.outputTokens = chunk.usage.completion_tokens ?? 0;
          usage.cacheReadTokens = cached;
        }
      }
    }
    return { model, usage };
  } finally {
    watch.stop();
  }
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

  // With Google Calendar connected, Claude brains get the calendar tools.
  // The backups have none, so their instructions say the calendar can't be reached just now.
  const calendar = await hasCalendar(req.userId).catch(() => false);
  const profile = { assistantName: req.assistantName, userName: req.userName, timeZone: req.timeZone };
  const withTools = assistantSystemPrompt({ ...profile, calendar: "tools" });
  const plain = assistantSystemPrompt({ ...profile, calendar: calendar ? "unavailable" : "not_connected" });
  const messages = toApiMessages(req.history.slice(0, -1), req.userText, contextLine(new Date(), req.timeZone));
  /** Calendar changes made (or sent to Needs you) during this reply. */
  const acted: string[] = [];
  const tools: BrainInput["tools"] = {
    definitions: CALENDAR_TOOLS as readonly Anthropic.Tool[],
    async run(name, input) {
      const run = await runCalendarTool(req.userId, req.timeZone, name, input);
      if (run.acted) acted.push(run.acted);
      return run;
    },
  };

  let said = "";
  for (const brain of order) {
    const continuing = said.length > 0;
    const canUseTools = calendar && (brain.kind === "anthropic" || brain.kind === "gateway-claude");
    const system = canUseTools ? withTools : plain;
    const input: BrainInput = {
      system: continuing ? `${system}\n\n${continuationNote(said)}` : system,
      messages,
      maxTokens: MAX_TOKENS,
      ...(canUseTools ? { tools } : {}),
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
      // Never hand over after the calendar was changed: the next brain might do it twice.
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
        // Claude shifts also make one tool call, so the check covers the tool
        // round trip (Claude's turn and thinking sent back) as Aidra uses it.
        const claude = brain.kind === "anthropic" || brain.kind === "gateway-claude";
        const run = runBrain(brain, {
          system: "You are a status check.",
          messages: [
            {
              role: "user",
              content: claude ? "Call the ping tool once, then reply with the single word it returned." : "Reply with the single word: ready",
            },
          ],
          maxTokens: 200,
          ...(claude ? { tools: STATUS_TOOLS } : {}),
        });
        let step = await run.next();
        while (!step.done) {
          text += step.value;
          step = await run.next();
        }
        const rounds = step.value.toolRounds ?? 0;
        const toolNote = claude ? (rounds > 0 ? " (tool call worked)" : " (no tool call made)") : "";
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
 * on the model chosen for that job in packages/core/src/models.ts. Uses the
 * Claude shifts only (direct, then the Gateway), with no thinking and low effort, and
 * records the cost under the job's name. Throws NoBrainAvailable when no
 * Claude brain answers (or none is connected), so the caller can fall back.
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
  throw new NoBrainAvailable();
}
