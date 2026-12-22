import { extractPlan, type ChatMessageData } from "@aidra/core";
import Anthropic from "@anthropic-ai/sdk";
import { randomUUID } from "node:crypto";
import { conversationHistory, streamReply } from "@/lib/assistant-server";
import { getProfile } from "@/lib/profile";
import { requireSession } from "@/lib/session";
import { appendSyncEvent } from "@/lib/sync-server";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const ID = /^[0-9a-f-]{36}$/i;

/**
 * POST /api/assistant — send Aidra a message.
 * Body: { conversationId, text, messageId? }.
 * The user's message and Aidra's reply are saved as sync changes, so every
 * device shows the conversation. Response: a stream of JSON lines
 * ({type:"start"|"delta"|"done"|"error"}), or one JSON object with ?stream=0
 * for clients that cannot read streams.
 */
export async function POST(request: Request) {
  const { session, response } = await requireSession();
  if (response) return response;
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const text = typeof body?.text === "string" ? body.text.trim() : "";
  const conversationId = typeof body?.conversationId === "string" && ID.test(body.conversationId) ? body.conversationId : null;
  if (!text || text.length > 4000) return Response.json({ error: "Message must be 1 to 4000 characters." }, { status: 400 });
  if (!conversationId) return Response.json({ error: "conversationId must be a UUID." }, { status: 400 });

  const userId = session.user.id;
  const deviceId = request.headers.get("x-aidra-device");
  const origin = deviceId && ID.test(deviceId) ? deviceId : null;
  const profile = await getProfile(userId);
  const userMessageId = typeof body?.messageId === "string" && ID.test(body.messageId) ? body.messageId : randomUUID();
  const assistantMessageId = randomUUID();

  const userMessage: ChatMessageData = { conversationId, role: "user", text, at: new Date().toISOString() };
  await appendSyncEvent(userId, { entity: "message", entityId: userMessageId, op: "upsert", data: { ...userMessage } }, origin);
  const history = await conversationHistory(userId, conversationId);

  const replyRequest = {
    userId,
    userName: profile?.name ?? session.user.name ?? "",
    assistantName: profile?.assistantName ?? "Aidra",
    timeZone: profile?.timeZone ?? "UTC",
    history,
    userText: text,
    outcome: { usedPrivateData: false },
  };

  const finish = async (full: string) => {
    const { text: replyText, plan } = extractPlan(full);
    const reply: ChatMessageData = {
      conversationId,
      role: "assistant",
      text: replyText,
      ...(plan ? { plan } : {}),
      at: new Date().toISOString(),
      // Read the user's mail or calendar: never shown to an AI service that may train on data.
      ...(replyRequest.outcome.usedPrivateData ? { private: true } : {}),
    };
    await appendSyncEvent(userId, { entity: "message", entityId: assistantMessageId, op: "upsert", data: { ...reply } }, null);
    return reply;
  };

  const friendlyError = (error: unknown) =>
    error instanceof Anthropic.RateLimitError
      ? "I\u2019m very busy right now. Please try again in a minute."
      : error instanceof Anthropic.APIError
        ? "I couldn\u2019t reach my AI brain just now. Please try again."
        : "Something went wrong. Please try again.";

  if (new URL(request.url).searchParams.get("stream") === "0") {
    try {
      let full = "";
      for await (const chunk of streamReply(replyRequest)) full += chunk;
      const reply = await finish(full);
      return Response.json({ userMessageId, assistantMessageId, message: reply });
    } catch (error) {
      return Response.json({ error: friendlyError(error) }, { status: 502 });
    }
  }

  const encoder = new TextEncoder();
  const line = (obj: unknown) => encoder.encode(`${JSON.stringify(obj)}\n`);
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      controller.enqueue(line({ type: "start", userMessageId, assistantMessageId }));
      let full = "";
      try {
        for await (const chunk of streamReply(replyRequest)) {
          full += chunk;
          controller.enqueue(line({ type: "delta", text: chunk }));
        }
        const reply = await finish(full);
        controller.enqueue(line({ type: "done", message: reply }));
      } catch (error) {
        controller.enqueue(line({ type: "error", error: friendlyError(error) }));
      }
      controller.close();
    },
  });
  return new Response(stream, {
    headers: { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-cache, no-transform" },
  });
}
