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
import { sql } from "drizzle-orm";
import { db, schema } from "./db";

const MAX_HISTORY = 20;
const MAX_CHARS = 4000;

/** True once ANTHROPIC_API_KEY is set; until then Aidra replies in demo mode. */
export const aiConfigured = Boolean(process.env.ANTHROPIC_API_KEY);

let client: Anthropic | null = null;
const anthropic = () => (client ??= new Anthropic());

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

  const stream = anthropic().messages.stream({
    model,
    max_tokens: 4000,
    system,
    messages,
    thinking: { type: "between_tools" },
    output_config: { effort: "low" },
    cache_control: { type: "ephemeral" },
  });

  for await (const event of stream) {
    if (event.type === "content_block_delta" && event.delta.type === "text_delta") yield event.delta.text;
  }
  const final = await stream.finalMessage();
  await recordUsage(req.userId, model, final.usage);

  if (final.stop_reason === "refusal") {
    // Retry once on the previous Sonnet (thinking on, the default there), as the
    // API guidance advises when thinking is switched off with between_tools.
    const fallbackModel = "claude-sonnet-5";
    try {
      const retry = await anthropic().messages.create({
        model: fallbackModel,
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
