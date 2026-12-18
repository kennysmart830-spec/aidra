import "server-only";
import {
  assistantSystemPrompt,
  contextLine,
  costOf,
  demoReply,
  modelForJob,
  type ChatMessageData,
} from "@aidra/core";
import Anthropic from "@anthropic-ai/sdk";
import { getVercelOidcToken } from "@vercel/oidc";
import { sql } from "drizzle-orm";
import { db, schema } from "./db";

const MAX_HISTORY = 20;
const MAX_CHARS = 4000;

/**
 * Which brain answers:
 * - "anthropic": ANTHROPIC_API_KEY is set (the long-term setup).
 * - "gateway": Vercel AI Gateway, which serves the same Claude models through
 *   the same Messages API. On Vercel it authenticates with the deployment's
 *   own OIDC token, so no key is needed; AI_GATEWAY_API_KEY also works.
 * - "demo": neither is available; Aidra gives demo replies.
 */
export type BrainMode = "anthropic" | "gateway" | "demo";

export function brainMode(): BrainMode {
  if (process.env.ANTHROPIC_API_KEY) return "anthropic";
  // On Vercel (VERCEL=1) the deployment's own OIDC token signs in to the Gateway.
  if (process.env.AI_GATEWAY_API_KEY || process.env.VERCEL) return "gateway";
  return "demo";
}

export const aiConfigured = brainMode() !== "demo";

const GATEWAY_URL = "https://ai-gateway.vercel.sh";

/** Gateway model names are "anthropic/claude-sonnet-5.5" for "claude-sonnet-5-5". */
export function gatewayModelId(model: string): string {
  return `anthropic/${model.replace(/-(\d)-(\d)$/, "-$1.$2")}`;
}

let directClient: Anthropic | null = null;

/** A client for the brain in use. Gateway clients are made per request: the OIDC token is short-lived. */
async function anthropic(): Promise<Anthropic> {
  if (brainMode() !== "gateway") return (directClient ??= new Anthropic());
  const token = process.env.AI_GATEWAY_API_KEY ?? (await getVercelOidcToken());
  return new Anthropic({ authToken: token, baseURL: GATEWAY_URL });
}

/** The model name to send, for the brain in use. */
function wireModel(model: string): string {
  return brainMode() === "gateway" ? gatewayModelId(model) : model;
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

async function recordUsage(userId: string, model: string, usage: Anthropic.Usage) {
  const cacheRead = usage.cache_read_input_tokens ?? 0;
  const cacheWrite = usage.cache_creation_input_tokens ?? 0;
  const inputTokens = usage.input_tokens + cacheWrite;
  const cost = costOf(model, { inputTokens, outputTokens: usage.output_tokens, cacheReadTokens: cacheRead });
  await db.insert(schema.aiUsage).values({
    userId,
    job: "conversation",
    model,
    inputTokens,
    outputTokens: usage.output_tokens,
    cacheReadTokens: cacheRead,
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
 * Streams Aidra's reply as text chunks. Uses Claude when configured, the demo
 * otherwise. Chat runs with thinking off and low effort: quick and inexpensive.
 */
export async function* streamReply(req: ReplyRequest): AsyncGenerator<string> {
  if (!aiConfigured) {
    const words = demoReply(req.userText, req.assistantName).split(/(\s+)/);
    for (const w of words) {
      yield w;
      await new Promise((r) => setTimeout(r, 18));
    }
    return;
  }

  const model = modelForJob("conversation", process.env);
  const system = assistantSystemPrompt({
    assistantName: req.assistantName,
    userName: req.userName,
    timeZone: req.timeZone,
  });
  const messages = toApiMessages(req.history.slice(0, -1), req.userText, contextLine(new Date(), req.timeZone));

  const stream = (await anthropic()).messages.stream({
    model: wireModel(model),
    max_tokens: 4000,
    system,
    messages,
    thinking: { type: "between_tools" },
    output_config: { effort: "low" },
    cache_control: { type: "ephemeral" },
  });

  let said = false;
  let final: Anthropic.Message;
  try {
    for await (const event of stream) {
      if (event.type === "content_block_delta" && event.delta.type === "text_delta") {
        said = true;
        yield event.delta.text;
      }
    }
    final = await stream.finalMessage();
  } catch (error) {
    // If the AI fails before saying anything (no credit, outage), answer with
    // the demo reply so the app keeps working; otherwise report the error.
    if (said) throw error;
    console.error("AI brain unavailable, using demo reply:", error instanceof Error ? error.message : error);
    yield demoReply(req.userText, req.assistantName);
    return;
  }
  await recordUsage(req.userId, model, final.usage);

  if (final.stop_reason === "refusal") {
    // Retry once on the previous Sonnet (thinking on, the default there), as the
    // API guidance advises when thinking is switched off with between_tools.
    const fallbackModel = "claude-sonnet-5";
    try {
      const retry = await (await anthropic()).messages.create({
        model: wireModel(fallbackModel),
        max_tokens: 4000,
        system,
        messages,
        output_config: { effort: "low" },
      });
      await recordUsage(req.userId, fallbackModel, retry.usage);
      if (retry.stop_reason !== "refusal") {
        for (const block of retry.content) if (block.type === "text") yield block.text;
        return;
      }
    } catch {
      // fall through to the polite message below
    }
    yield "\n\nI can\u2019t help with that one. Is there something else I can do?";
  }
}

let lastCheck: { at: number; result: { mode: BrainMode; working: boolean; detail: string } } | null = null;

/**
 * A tiny real request to confirm the brain answers (cached for 10 minutes,
 * so it costs a fraction of a cent at most).
 */
export async function checkBrain(): Promise<{ mode: BrainMode; working: boolean; detail: string }> {
  const mode = brainMode();
  if (mode === "demo") return { mode, working: false, detail: "No AI connected; demo replies." };
  if (lastCheck && Date.now() - lastCheck.at < 10 * 60_000) return lastCheck.result;
  let result: { mode: BrainMode; working: boolean; detail: string };
  try {
    const reply = await (await anthropic()).messages.create({
      model: wireModel(modelForJob("conversation", process.env)),
      max_tokens: 16,
      messages: [{ role: "user", content: "Reply with the single word: ready" }],
      thinking: { type: "between_tools" },
      output_config: { effort: "low" },
    });
    const text = reply.content.map((b) => (b.type === "text" ? b.text : "")).join("").trim();
    result = { mode, working: true, detail: `Answered: ${text.slice(0, 40)}` };
  } catch (error) {
    const status = error instanceof Anthropic.APIError ? error.status : undefined;
    result = {
      mode,
      working: false,
      detail:
        status === 402
          ? "The AI Gateway has no credit on this Vercel account yet."
          : status === 401 || status === 403
            ? "The AI Gateway did not accept this deployment's credentials."
            : `The AI did not answer (${status ?? "network error"}).`,
    };
  }
  lastCheck = { at: Date.now(), result };
  return result;
}
