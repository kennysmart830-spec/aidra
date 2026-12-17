import { requireSession } from "@/lib/session";
import { eventsAfter, parseAfter } from "@/lib/sync-server";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const POLL_MS = 1500; // new changes reach other devices within about 2 seconds
const OPEN_MS = 55_000; // the browser reconnects automatically after this

/**
 * GET /api/sync/stream?after=N — a live stream (server-sent events) of new
 * changes. Each message carries the events and the browser resumes from the
 * last seq it received when it reconnects.
 */
export async function GET(request: Request) {
  const { session, response } = await requireSession();
  if (response) return response;
  const userId = session.user.id;
  const url = new URL(request.url);
  const lastEventId = request.headers.get("last-event-id");
  let after = parseAfter(lastEventId ?? url.searchParams.get("after"));
  const encoder = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const started = Date.now();
      let closed = false;
      request.signal.addEventListener("abort", () => {
        closed = true;
      });
      controller.enqueue(encoder.encode("retry: 1000\n\n"));
      while (!closed && Date.now() - started < OPEN_MS) {
        try {
          const events = await eventsAfter(userId, after);
          if (events.length > 0) {
            after = events[events.length - 1]!.seq;
            controller.enqueue(encoder.encode(`id: ${after}\nevent: sync\ndata: ${JSON.stringify(events)}\n\n`));
          } else {
            controller.enqueue(encoder.encode(": still here\n\n"));
          }
        } catch {
          controller.enqueue(encoder.encode("event: error\ndata: {}\n\n"));
          break;
        }
        await new Promise((resolve) => setTimeout(resolve, POLL_MS));
      }
      controller.close();
    },
  });

  return new Response(stream, {
    headers: {
      "content-type": "text/event-stream; charset=utf-8",
      "cache-control": "no-cache, no-transform",
      connection: "keep-alive",
    },
  });
}
