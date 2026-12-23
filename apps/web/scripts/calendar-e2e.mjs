// End-to-end calendar test against a fake Google Calendar. See docs/TESTING.md.
// Needs: the app running with AIDRA_TEST_GOOGLE_API / AIDRA_TEST_GOOGLE_TOKEN,
// the fake calendar (scripts/fake-google-calendar.mjs), and the seeded test user.
// The test user's time zone is set to one where it is 08:00-14:59 now, so the
// clash test always has free time left before 19:00 (it runs at any hour).
const base = process.env.AIDRA_URL ?? "http://localhost:3124";
const fake = process.env.FAKE_GOOGLE ?? "http://localhost:4455";
const token = process.env.TOKEN_A ?? "cal-test-token";
const noCalendarToken = process.env.TOKEN_B ?? "no-cal-token";
const hourIn = (zone) => Number(new Intl.DateTimeFormat("en-GB", { timeZone: zone, hour: "numeric", hourCycle: "h23" }).format(new Date()));
const tz =
  ["Europe/London", "America/New_York", "America/Los_Angeles", "Pacific/Honolulu", "Pacific/Auckland", "Australia/Sydney", "Asia/Tokyo", "Asia/Kolkata", "Europe/Berlin"]
    .find((zone) => hourIn(zone) >= 8 && hourIn(zone) <= 14) ?? "Europe/London";

let failures = 0;
const check = (name, ok, extra = "") => {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${extra ? "  " + extra : ""}`);
  if (!ok) failures++;
};
const api = (t) => (path, init = {}) =>
  fetch(base + path, { ...init, headers: { "content-type": "application/json", authorization: `Bearer ${t}`, ...(init.headers ?? {}) } });
const me = api(token);
const google = (path, init = {}) =>
  fetch(fake + path, { ...init, headers: { authorization: "Bearer test-google-token", "content-type": "application/json" } });

// Today's date in London, and a time on it.
const date = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
// The zone's offset in minutes (some zones, like India's, are 30 or 45 minutes off the hour).
const noonThere = new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "numeric", minute: "numeric", hourCycle: "h23" })
  .format(new Date(`${date}T12:00:00Z`))
  .split(":")
  .map(Number);
const offsetMinutes = noonThere[0] * 60 + noonThere[1] - 12 * 60;
const at = (h, m) => new Date(Date.UTC(...date.split("-").map((v, i) => (i === 1 ? Number(v) - 1 : Number(v))), h, m - offsetMinutes)).toISOString();
const londonHourNow = Number(new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "numeric", hourCycle: "h23" }).format(new Date()));

for (let i = 0; i < 40; i++) {
  try { await fetch(base + "/api/brain"); break; } catch { await new Promise((r) => setTimeout(r, 500)); }
}
await me("/api/me", { method: "PATCH", body: JSON.stringify({ timeZone: tz }) });
console.log(`(test time zone: ${tz})`);

await google("/__seed", {
  method: "POST",
  body: JSON.stringify({
    events: [
      { id: "review", summary: "Product review", start: { dateTime: at(19, 0) }, end: { dateTime: at(20, 0) }, organizer: { self: true },
        attendees: [{ email: "me@example.com", self: true, responseStatus: "accepted" }, { email: "tunde@example.com", responseStatus: "accepted" }] },
      { id: "dentist", summary: "Dentist", start: { dateTime: at(19, 30) }, end: { dateTime: at(20, 15) }, organizer: { self: true } },
      // All-day events end on the following day in Google Calendar.
      { id: "holiday", summary: "Bank holiday", start: { date }, end: { date: new Date(Date.parse(`${date}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10) } },
    ],
  }),
});

// 1. Connection status
check("calendar shows as connected", (await (await me("/api/calendar/status")).json()).connected === true);
const notConnected = await api(noCalendarToken)("/api/calendar/today");
check("a user without a calendar gets a clear message", notConnected.status === 409 && (await notConnected.json()).code === "calendar_not_connected");

// 2. Today, with a clash proposal
const todayRes = await (await me("/api/calendar/today")).json();
check("today lists the events in the user\u2019s time zone", todayRes.events?.length === 3 && todayRes.events.some((e) => e.time === "19:00"), JSON.stringify(todayRes.events?.map((e) => e.time)));
check("the clash is found", todayRes.clashCount === 1);
check("ready-made timeline lines for the phone", todayRes.rows?.length === 3 && todayRes.rows.every((r) => r.id && r.time && r.title && typeof r.detail === "string") && todayRes.rows.filter((r) => r.highlight).length <= 1, JSON.stringify(todayRes.rows?.[0]));
let needs = (await (await me("/api/needs-you")).json()).items;
const clashCard = needs.find((n) => n.title.startsWith("Move Dentist"));
if (londonHourNow < 20) {
  check("Aidra proposes moving the dentist, in Needs you", Boolean(clashCard), clashCard?.title);
  await me("/api/calendar/today");
  check("the proposal is made only once", (await (await me("/api/needs-you")).json()).items.filter((n) => n.title.startsWith("Move Dentist")).length === 1);
  const approved = await (await me(`/api/needs-you/${clashCard.id}`, { method: "POST", body: JSON.stringify({ decision: "approve" }) })).json();
  check("approving moves it", approved.handled === true && approved.summary?.startsWith("Moved Dentist"), approved.summary);
  check("it suggests the free time closest to the plan, not the morning", /Move Dentist to (1[5-9]|20):/.test(clashCard.title), clashCard.title);
} else {
  console.log("SKIP  clash proposal (after 20:00 in London, no free slot left today)");
}

// 3. Add an event only you are in: done at once
const solo = await me("/api/calendar/events", { method: "POST", body: JSON.stringify({ title: "Focus time", start: at(16, 0), end: at(17, 0) }) });
const soloBody = await solo.json();
check("a private event is added at once", solo.status === 201 && soloBody.done === true, soloBody.summary);

// 4. Add an event with guests: waits for approval, then invites
const shared = await me("/api/calendar/events", { method: "POST", body: JSON.stringify({ title: "Launch sync", start: at(15, 0), end: at(15, 30), attendees: ["ada@example.com", "femi@example.com"] }) });
const sharedBody = await shared.json();
check("an event with guests waits in Needs you", shared.status === 202 && sharedBody.done === false, sharedBody.title);
let log = await (await google("/__log")).json();
check("no invitations sent before approval", !log.some((l) => l.startsWith("POST /calendars/primary/events?sendUpdates=all")));
await me(`/api/needs-you/${sharedBody.needsYouId}`, { method: "POST", body: JSON.stringify({ decision: "approve" }) });
log = await (await google("/__log")).json();
check("after approval, invitations go out", log.some((l) => l.startsWith("POST /calendars/primary/events?sendUpdates=all")));
check("approving twice is refused", (await me(`/api/needs-you/${sharedBody.needsYouId}`, { method: "POST", body: JSON.stringify({ decision: "approve" }) })).status === 404);

// 5. Moving a meeting with others: declining leaves it alone
const move = await (await me("/api/calendar/events/review", { method: "PATCH", body: JSON.stringify({ start: at(21, 0), end: at(22, 0) }) })).json();
check("moving a shared meeting asks first", move.done === false);
await me(`/api/needs-you/${move.needsYouId}`, { method: "POST", body: JSON.stringify({ decision: "decline" }) });
log = await (await google("/__log")).json();
check("declining leaves the meeting untouched", !log.some((l) => l.startsWith("PATCH /calendars/primary/events/review")));
const again = await (await me("/api/calendar/events/review", { method: "PATCH", body: JSON.stringify({ start: at(21, 0), end: at(22, 0) }) })).json();
const twice = await (await me("/api/calendar/events/review", { method: "PATCH", body: JSON.stringify({ start: at(21, 0), end: at(22, 0) }) })).json();
check("after a decline, asking again makes a new card, but only one", again.done === false && again.needsYouId !== move.needsYouId && twice.needsYouId === again.needsYouId && twice.alreadyWaiting === true);
await me(`/api/needs-you/${again.needsYouId}`, { method: "POST", body: JSON.stringify({ decision: "decline" }) });

// 6. Cancel your own event: done at once, nobody emailed
const cancel = await (await me(`/api/calendar/events/${soloBody.event.id}`, { method: "DELETE" })).json();
log = await (await google("/__log")).json();
check("cancelling your own event happens at once", cancel.done === true && log.some((l) => l.startsWith(`DELETE /calendars/primary/events/${soloBody.event.id}?sendUpdates=none`)));

// 7. Find a time
const found = await (await me("/api/calendar/find-time", { method: "POST", body: JSON.stringify({ minutes: 30, attendees: ["sarah@example.com"] }) })).json();
check("find a time returns free slots", found.slots?.length > 0, found.slots?.[0]?.label);
check("it says whose calendar it could not see", found.couldNotSee?.includes("sarah@example.com"));
check("bad input refused", (await me("/api/calendar/find-time", { method: "POST", body: JSON.stringify({ minutes: 1 }) })).status === 400);
check("bad event refused", (await me("/api/calendar/events", { method: "POST", body: JSON.stringify({ title: "x", start: at(10, 0), end: at(9, 0) }) })).status === 400);

// 8. Every device hears about it
const events = (await (await me("/api/sync?after=0")).json()).events;
check("changes reach other devices through sync", events.some((e) => e.entity === "needs_you" && e.op === "delete") && events.some((e) => e.entity === "event"));

// 9. Back-to-back meetings: Aidra suggests a short break, once
await google("/__seed", {
  method: "POST",
  body: JSON.stringify({
    events: [
      { id: "planning", summary: "Planning", start: { dateTime: at(22, 0) }, end: { dateTime: at(23, 0) }, organizer: { self: true } },
      { id: "femi", summary: "Call with Femi", start: { dateTime: at(23, 0) }, end: { dateTime: at(23, 30) }, organizer: { email: "femi@example.com" },
        attendees: [{ email: "me@example.com", self: true, responseStatus: "accepted" }, { email: "femi@example.com", responseStatus: "accepted" }] },
    ],
  }),
});
const tight = await (await me("/api/calendar/today")).json();
check("back-to-back meetings are spotted", tight.backToBackCount >= 1, String(tight.backToBackCount));
const bufferCards = async () => (await (await me("/api/needs-you")).json()).items.filter((i) => i.title === "End Planning at 22:50?");
let cards = await bufferCards();
check("a break is suggested by ending the meeting you organise early", cards.length === 1 && cards[0].detail.includes("10 minutes"), JSON.stringify(cards[0]));
await me("/api/calendar/today");
check("the suggestion is made only once", (await bufferCards()).length === 1);
await me(`/api/needs-you/${cards[0]?.id}`, { method: "POST", body: JSON.stringify({ decision: "approve" }) });
const planning = await (await google("/calendars/primary/events/planning")).json();
check("approving it ends the meeting 10 minutes early", planning.end?.dateTime === at(22, 50) && planning.start?.dateTime === at(22, 0), JSON.stringify(planning.end));
const activityLog = (await (await me("/api/sync?after=0")).json()).events.filter((e) => e.data?.kind === "activity").map((e) => e.data.summary);
check("the activity log says the meeting now ends earlier", activityLog.some((a) => a.startsWith("Ended Planning at 22:50")), JSON.stringify(activityLog));
const femi = await (await google("/calendars/primary/events/femi")).json();
check("the other person's meeting is left alone", femi.start?.dateTime === at(23, 0));

// 10. A protected focus block: shown as protected, and a clash moves the other event
await google("/__seed", {
  method: "POST",
  body: JSON.stringify({
    events: [
      { id: "focus", summary: "Deep work", start: { dateTime: at(17, 15) }, end: { dateTime: at(18, 15) }, organizer: { self: true },
        extendedProperties: { private: { aidra: "focus" } } },
      // The focus block starts later, so before this rule Aidra would have proposed moving it.
      { id: "sync", summary: "Team sync", start: { dateTime: at(17, 0) }, end: { dateTime: at(17, 45) }, organizer: { self: true } },
    ],
  }),
});
const withFocus = await (await me("/api/calendar/today")).json();
check("a focus block shows as protected by Aidra", withFocus.rows?.find((r) => r.id === "focus")?.detail === "Protected by Aidra", JSON.stringify(withFocus.rows?.find((r) => r.id === "focus")));
const focusCards = (await (await me("/api/needs-you")).json()).items.map((i) => i.title);
check("a clash with focus time moves the other event", focusCards.some((t) => t.startsWith("Move Team sync")) && !focusCards.some((t) => t.startsWith("Move Deep work")), JSON.stringify(focusCards));

console.log(failures === 0 ? "\nALL PASSED" : `\n${failures} FAILED`);
process.exit(failures === 0 ? 0 : 1);
