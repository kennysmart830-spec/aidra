// A small stand-in for Google Calendar's API, for local tests only.
// Usage: node scripts/fake-google-calendar.mjs 4455
import http from "node:http";

const port = Number(process.argv[2] ?? 4455);
const events = new Map();
let next = 1;
const log = [];

const send = (res, status, body) => {
  res.writeHead(status, { "content-type": "application/json" });
  res.end(body === undefined ? "" : JSON.stringify(body));
};

http
  .createServer(async (req, res) => {
    const url = new URL(req.url, `http://localhost:${port}`);
    let body = "";
    for await (const chunk of req) body += chunk;
    const json = body ? JSON.parse(body) : {};
    if (req.headers.authorization !== "Bearer test-google-token") return send(res, 401, { error: { message: "bad token" } });
    log.push(`${req.method} ${url.pathname}${url.search}`);

    if (url.pathname === "/__log") return send(res, 200, log);
    if (url.pathname === "/__seed" && req.method === "POST") {
      for (const e of json.events) events.set(e.id, e);
      return send(res, 200, { ok: true });
    }
    if (url.pathname === "/freeBusy") {
      const calendars = { primary: { busy: [...events.values()].filter((e) => e.start.dateTime).map((e) => ({ start: e.start.dateTime, end: e.end.dateTime })) } };
      for (const item of json.items.slice(1)) calendars[item.id] = { errors: [{ reason: "notFound" }] };
      return send(res, 200, { calendars });
    }
    const m = url.pathname.match(/^\/calendars\/primary\/events(?:\/([^/]+))?$/);
    if (!m) return send(res, 404, { error: { message: "not found" } });
    const id = m[1] && decodeURIComponent(m[1]);
    if (!id && req.method === "GET") {
      const min = new Date(url.searchParams.get("timeMin")), max = new Date(url.searchParams.get("timeMax"));
      const items = [...events.values()].filter((e) => new Date(e.start.dateTime ?? e.start.date) < max && new Date(e.end.dateTime ?? e.end.date) > min);
      items.sort((a, b) => new Date(a.start.dateTime ?? a.start.date) - new Date(b.start.dateTime ?? b.start.date));
      return send(res, 200, { items });
    }
    if (!id && req.method === "POST") {
      const e = { id: `new${next++}`, ...json, organizer: { self: true } };
      events.set(e.id, e);
      return send(res, 200, e);
    }
    const e = events.get(id);
    if (!e) return send(res, 404, { error: { message: "event not found" } });
    if (req.method === "GET") return send(res, 200, e);
    if (req.method === "PATCH") { Object.assign(e, json); return send(res, 200, e); }
    // Like Google: a cancelled event is kept with status "cancelled" (and can be restored by setting it back).
    if (req.method === "DELETE") { e.status = "cancelled"; return send(res, 204); }
    send(res, 405, { error: { message: "method" } });
  })
  .listen(port, () => console.log(`fake Google Calendar on ${port}`));
