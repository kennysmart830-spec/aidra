// End-to-end test of reminders (part 1.3 groundwork). See docs/TESTING.md.
// Needs the app running against the local test database and the seeded calendar test users
// (cal-test-token and no-cal-token). Quiet hours are set around the current hour, so it runs at any time.
const base = process.env.AIDRA_URL ?? "http://localhost:3124";
const token = process.env.TOKEN_A ?? "cal-test-token";
const otherToken = process.env.TOKEN_B ?? "no-cal-token";
const tz = "Europe/London";

let failures = 0;
const check = (name, ok, extra = "") => {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${extra ? "  " + extra : ""}`);
  if (!ok) failures++;
};
const api = (t) => (path, init = {}) =>
  fetch(base + path, { ...init, headers: { "content-type": "application/json", authorization: `Bearer ${t}`, ...(init.headers ?? {}) } });
const me = api(token);
const post = async (path, body, t = token) => {
  const res = await api(t)(path, { method: "POST", body: JSON.stringify(body) });
  return { status: res.status, body: await res.json() };
};
const list = async () => (await (await me("/api/reminders")).json()).reminders;
const localHour = (d) => Number(new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "numeric", hourCycle: "h23" }).format(d));
const localMinute = (d) => Number(new Intl.DateTimeFormat("en-GB", { timeZone: tz, minute: "numeric" }).format(d));
const localDay = (d) => new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
const minutes = (n) => new Date(Date.now() + n * 60_000).toISOString();
const near = (iso, target, slackMs = 90_000) => Math.abs(new Date(iso).getTime() - target) <= slackMs;

for (let i = 0; i < 40; i++) {
  try { await fetch(base + "/api/brain"); break; } catch { await new Promise((r) => setTimeout(r, 500)); }
}
const hour = localHour(new Date());
const setQuiet = (sleepHour, wakeHour) => me("/api/me", { method: "PATCH", body: JSON.stringify({ timeZone: tz, sleepHour, wakeHour }) });
// Awake now: quiet hours start in 3 hours.
await setQuiet((hour + 3) % 24, (hour + 5) % 24);

// 1. Checks on what is asked
check("signed out is refused", (await fetch(base + "/api/reminders")).status === 401);
const bad = [
  [{ remindAt: minutes(60) }, "title"],
  [{ title: "Late", remindAt: minutes(-60) }, "already passed"],
  [{ title: "X", repeat: { freq: "hourly", time: "09:00", start: "2027-01-01" } }, "freq must be"],
  [{ title: "X", remindAt: minutes(60), repeat: { freq: "daily", time: "09:00", start: "2027-01-01" } }, "not both"],
  [{ title: "X", remindAt: minutes(60), urgent: "yes" }, "urgent"],
];
for (const [body, words] of bad) {
  const r = await post("/api/reminders", body);
  check(`refused with a reason: ${words}`, r.status === 400 && r.body.error.includes(words), JSON.stringify(r.body));
}

// 2. One-off reminders, awake
let r = await post("/api/reminders", { title: "Call the bank", remindAt: minutes(60) });
const bank = r.body.reminder;
check("a reminder in an hour is set for then, not held, not due yet", r.status === 201 && !bank.heldForQuietHours && !bank.dueNow && near(bank.deliverAt, Date.now() + 3_600_000), JSON.stringify(bank));
r = await post("/api/reminders", { title: "Water the plants", remindAt: minutes(-1) });
const plants = r.body.reminder;
check("a reminder for a minute ago is due now", plants?.dueNow === true, JSON.stringify(plants));

// 3. Quiet hours: it is quiet now (sleep this hour, wake in 2 hours)
await setQuiet(hour, (hour + 2) % 24);
r = await post("/api/reminders", { title: "Send the report", remindAt: minutes(1) });
const report = r.body.reminder;
const wake = new Date(report.deliverAt);
check("a non-urgent reminder in quiet hours waits until the user wakes", report.heldForQuietHours && localHour(wake) === (hour + 2) % 24 && localMinute(wake) === 0 && !report.dueNow, JSON.stringify(report));
r = await post("/api/reminders", { title: "Flight check-in closes", remindAt: minutes(-1), urgent: true });
check("an urgent reminder goes at once, even in quiet hours", r.body.reminder?.dueNow === true && !r.body.reminder.heldForQuietHours, JSON.stringify(r.body.reminder));
const listed = await list();
check("the list shows the report as held now, the plants as due too late to send at night", listed.find((x) => x.title === "Water the plants")?.heldForQuietHours === true && listed.find((x) => x.title === "Water the plants")?.dueNow === false);
await setQuiet((hour + 3) % 24, (hour + 5) % 24);

// 4. Snooze
r = await post(`/api/reminders/${plants.id}`, { action: "snooze", option: "10m" });
check("snooze 10 minutes", near(r.body.reminder?.remindAt, Date.now() + 600_000), r.body.reminder?.remindAt);
r = await post(`/api/reminders/${plants.id}`, { action: "snooze", option: "1h" });
check("snooze 1 hour", near(r.body.reminder?.remindAt, Date.now() + 3_600_000), r.body.reminder?.remindAt);
r = await post(`/api/reminders/${plants.id}`, { action: "snooze", option: "morning" });
const morning = new Date(r.body.reminder?.remindAt);
check(
  "snooze until morning: the coming wake-up (today's if before the wake hour, else tomorrow's)",
  localHour(morning) === (hour + 5) % 24 && localMinute(morning) === 0 && morning > new Date() && morning.getTime() - Date.now() <= 24 * 3_600_000,
  r.body.reminder?.remindAt,
);
r = await post(`/api/reminders/${plants.id}`, { action: "snooze", option: "2h" });
check("an unknown snooze is refused", r.status === 400);

// 5. Repeating reminders
r = await post("/api/reminders", { title: "Morning review", repeat: { freq: "daily", time: "09:00", start: localDay(new Date()) } });
const daily = r.body.reminder;
check("a repeating reminder starts at its next time, in plain words", r.status === 201 && localHour(new Date(daily.remindAt)) === 9 && daily.repeatText === "every day at 9:00", JSON.stringify(daily));
r = await post(`/api/reminders/${daily.id}`, { action: "done" });
check("done on a repeating reminder moves it to the next time", r.body.done === false && localHour(new Date(r.body.next.remindAt)) === 9 && new Date(r.body.next.remindAt) > new Date(daily.remindAt), JSON.stringify(r.body));
r = await post("/api/reminders", { title: "Once more", repeat: { freq: "daily", time: "09:00", start: localDay(new Date(Date.now() + 2 * 86_400_000)), count: 1 } });
const once = r.body.reminder;
r = await post(`/api/reminders/${once.id}`, { action: "done" });
check("a repeating reminder with no times left is finished", r.body.done === true, JSON.stringify(r.body));
r = await post("/api/reminders", { title: "Gone", repeat: { freq: "daily", time: "09:00", start: "2020-01-01", until: "2020-01-31" } });
check("a repeat rule that already ended is refused", r.status === 400 && r.body.error.includes("no times left"), JSON.stringify(r.body));

// 6. Done, and other people's reminders
r = await post(`/api/reminders/${bank.id}`, { action: "done" });
check("done on a one-off reminder", r.body.done === true && !(await list()).some((x) => x.id === bank.id));
check("done twice says it's already done", (await post(`/api/reminders/${bank.id}`, { action: "done" })).status === 404);
check("another user can't touch it", (await post(`/api/reminders/${report.id}`, { action: "done" }, otherToken)).status === 404);
check("…or see it", !(await (await api(otherToken)("/api/reminders")).json()).reminders.some((x) => x.id === report.id));

// 7. Other devices hear about changes
const sync = await (await me("/api/sync?after=0")).json();
const reminderEvents = (sync.events ?? sync.changes ?? []).filter((e) => e.entity === "reminder");
check("changes reach the user's other devices", reminderEvents.some((e) => e.entityId === bank.id && e.op === "delete") && reminderEvents.some((e) => e.entityId === plants.id), String(reminderEvents.length));

console.log(failures === 0 ? "ALL PASSED" : `${failures} FAILED`);
process.exit(failures === 0 ? 0 : 1);
