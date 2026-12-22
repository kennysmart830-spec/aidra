// A small stand-in for Gmail's API, for local tests only.
// Usage: node scripts/fake-gmail.mjs 4477
// POST /__seed {profile?, rateLimit?, threads:[{id, messages:[{id, from, to, cc?, subject, snippet, minutesAgo, labelIds?, headers?, body?}]}]}
// profile: the mailbox's address (GET /users/me/profile). rateLimit: "403" or "429" makes every read
// answer the way Gmail does when asked to slow down.
// GET /__log lists every request (method and path), so a test can check nothing but reads happened.
import http from "node:http";

const port = Number(process.argv[2] ?? 4477);
let threads = new Map();
let profile = "me@example.com";
let rateLimit = null;
const log = [];

const send = (res, status, body) => {
  res.writeHead(status, { "content-type": "application/json" });
  res.end(JSON.stringify(body));
};

const toGmail = (t, m, format, wanted) => {
  const all = [
    ["From", m.from],
    ["To", m.to],
    ["Cc", m.cc],
    ["Subject", m.subject],
    ["Date", new Date(Date.now() - m.minutesAgo * 60_000).toUTCString()],
    ...Object.entries(m.headers ?? {}),
  ].filter(([, v]) => v !== undefined);
  const headers = all
    .filter(([name]) => format !== "metadata" || wanted.some((w) => w.toLowerCase() === name.toLowerCase()))
    .map(([name, value]) => ({ name, value }));
  const payload =
    format === "full"
      ? {
          mimeType: "multipart/alternative",
          headers,
          parts: [
            { mimeType: "text/plain", body: { data: Buffer.from(m.body ?? m.snippet).toString("base64url") } },
            { mimeType: "text/html", body: { data: Buffer.from(`<p>${m.body ?? m.snippet}</p>`).toString("base64url") } },
          ],
        }
      : { headers };
  return {
    id: m.id,
    threadId: t.id,
    labelIds: m.labelIds ?? ["INBOX"],
    snippet: m.snippet,
    internalDate: String(Date.now() - m.minutesAgo * 60_000),
    payload,
  };
};

http
  .createServer(async (req, res) => {
    const url = new URL(req.url, `http://localhost:${port}`);
    let body = "";
    for await (const chunk of req) body += chunk;
    if (url.pathname === "/__log") return send(res, 200, log);
    if (url.pathname === "/__seed" && req.method === "POST") {
      const seed = JSON.parse(body);
      threads = new Map(seed.threads.map((t) => [t.id, t]));
      profile = seed.profile ?? "me@example.com";
      rateLimit = seed.rateLimit ?? null;
      log.length = 0;
      return send(res, 200, { ok: true });
    }
    log.push(`${req.method} ${url.pathname}${url.search}`);
    if (req.headers.authorization !== "Bearer test-gmail-token") return send(res, 401, { error: { message: "bad token" } });
    if (req.method !== "GET") return send(res, 405, { error: { message: "read-only fake" } });
    if (rateLimit === "429") return send(res, 429, { error: { code: 429, message: "Too many requests", errors: [{ reason: "rateLimitExceeded" }] } });
    if (rateLimit === "403")
      return send(res, 403, { error: { code: 403, message: "User-rate limit exceeded", errors: [{ reason: "userRateLimitExceeded" }] } });
    if (url.pathname === "/users/me/profile") return send(res, 200, { emailAddress: profile, messagesTotal: 0, threadsTotal: threads.size });

    if (url.pathname === "/users/me/threads") {
      const q = url.searchParams.get("q") ?? "";
      const days = Number(/newer_than:(\d+)d/.exec(q)?.[1] ?? 3650);
      const inboxOnly = q.includes("in:inbox");
      const sentOnly = q.includes("in:sent");
      const max = Number(url.searchParams.get("maxResults") ?? 100);
      const latest = (t) => Math.min(...t.messages.map((m) => m.minutesAgo));
      const list = [...threads.values()]
        .filter((t) => latest(t) <= days * 1440)
        .filter((t) => !inboxOnly || t.messages.some((m) => (m.labelIds ?? ["INBOX"]).includes("INBOX")))
        .filter((t) => !sentOnly || t.messages.some((m) => (m.labelIds ?? []).includes("SENT")))
        .sort((a, b) => latest(a) - latest(b))
        .slice(0, max);
      return send(res, 200, { threads: list.map((t) => ({ id: t.id })), resultSizeEstimate: list.length });
    }
    const m = url.pathname.match(/^\/users\/me\/threads\/([^/]+)$/);
    if (m) {
      const t = threads.get(decodeURIComponent(m[1]));
      if (!t) return send(res, 404, { error: { message: "Requested entity was not found." } });
      const format = url.searchParams.get("format") ?? "full";
      const wanted = url.searchParams.getAll("metadataHeaders");
      return send(res, 200, { id: t.id, messages: t.messages.map((msg) => toGmail(t, msg, format, wanted)) });
    }
    send(res, 404, { error: { message: "not found" } });
  })
  .listen(port, () => console.log(`fake Gmail on ${port}`));
