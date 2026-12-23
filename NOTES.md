# Handoff notes

Read this first. Update it at the end of every session (see "Handoff rule" in `CLAUDE.md`).

## Latest: six reviewed pieces live (23 December 2026, morning; branch main)

- **Done:** Claude Duet reviewed every piece until clean; merged #9, #13, #8, #10, #11 and #12 into main (`0381182`,
  the same tree as the merge rehearsal that passed every test); applied migration 0008 (`reminders.from_private`,
  add-only) to the live Neon database, recorded in `drizzle.__drizzle_migrations`; deployed to Vercel.
- **Held:** #7 (Undo) is clean but waits for the owner's design OK (canvas board "For approval: Activity with Undo").
  Before merging it, rebase on main: it touches `activity-server.ts` and `assistant-tools-server.ts`, which #10 and
  #11 changed.
- **Next step:** AI budget enforcement (checklist 1.7), on a new branch, per PRICING.md "How we keep it true":
  reserve each request's ceiling, settle after, stop tool steps at the reservation minus one capped answer round;
  test with two requests at once and with a request that would run past its reservation.
- **Untested or open:** the live chatbot still gives demo replies until the owner adds keys (NOTES below, "Keys");
  working hours aren't in Settings yet (the time audit uses 09:00-18:00); activity rows logged before #10 carry no
  private mark.
- **Commands:** `pnpm typecheck && pnpm test && pnpm --filter @aidra/web build`; end-to-end suites in
  `docs/TESTING.md` (start the fakes and the app fresh for each).

## Earlier: ideas in pull requests (23 December 2026, morning)

- **Live:** main `7fc5814` (PR #6, "make Aidra usable"), merged after Duet's clean review with the owner's standing
  word; Vercel deploy READY, no runtime errors. Pricing reworked around a monthly AI budget (Duet checked the
  arithmetic).
- **Open PRs, each from main, waiting for Duet:** #7 undo for 24 hours (`idea-undo-24h`), #8 smart routing
  (`idea-smart-routing`), #9 pricing doc notes (`docs-budget-notes`), #10 brief and catch-up (`idea-briefs`), #11
  open loops, decision search, time audit (`idea-loops-decisions-audit`), and this summary (`docs-status`).
- **Rebase order:** #10 and #11 add to the same tool lists and the assistant-calendar test's tool list; #7 and #10
  both touch `activity-server.ts` and `assistant-tools-server.ts`. Rebase each on main after the one before merges.
  #7 also fixes `calendar-e2e` for half-hour time zones (it fails 5 checks between about 02:30 and 09:30 UTC
  without it).
- **Next step:** fix whatever Duet finds; merge and deploy each clean PR; then AI budget enforcement (1.7) per
  PR #9's design. Where things stand and what needs the owner: `docs/STATUS.md`.
- **Test set-up note:** the local Postgres doesn't survive a container restart; start it with
  `su postgres -c "/usr/lib/postgresql/16/bin/pg_ctl -D /var/lib/postgresql/aidra-test -l /var/lib/postgresql/aidra-test.log -o '-p 5433 -k /tmp' start"`.
  New e2e suites: `undo-e2e` (free mode), `briefs-e2e` and `insights-e2e` (Gateway and OpenRouter mode).

## Earlier: "make Aidra functional" (22 December 2026, night)

- **Branch:** `aidra-functional` (from main d869e16). Reviewed by Claude Duet in rounds; goes to main and live
  only once Duet's review comes back clean (owner's rule).
- **Built:** Gemini and OpenRouter free-model brains in rotation, with a tool loop (chat-completions function
  calling, Gemini 3 thought signatures); reminder, task and mail tools on every brain; privacy split (brains that
  may train never see Gmail or Calendar content, nor replies built on it); rests (a day for a missing model,
  OpenRouter until its daily cap resets); Inbox, Tasks, Activity screens; `AppShell` with the chat on every page;
  phone layout (tab bar, fixed chat box and mic); light/dark mode; 24-hour sessions; honest note when free AI is
  connected; plan (12 approved ideas, companies as Phase 2, 8 new ideas), `docs/PRICING.md` and
  `scripts/pricing.py`; checklist items tagged **Built** for the owner to tick; "Built screens" board on the canvas.
- **Duet round 2 fixes (done, in review):** replies written from private history are marked private and never
  handed to a training brain; a 400/403 rests a model for a day only if it says the model is missing; e2e reads
  the database from `DATABASE_URL`; prettier on brains.ts.
- **Next step:** after Duet says clean: merge to main, check the Vercel deploy and `/api/brain`, then start the
  approved ideas, beginning with Phase 2 "Aidra for companies" (design on the canvas first) and the MVP items
  that need no money (24-hour Undo, decision log, trust dial, allowances and usage meter, alarms offer).
- **Waiting on the owner:** keys (below); a decision between Gateway card / Gemini billing / free keys; prices;
  ideas 13–20; Gmail access on the consent screen; Expo token.
- **Commands:** `pnpm typecheck && pnpm test && pnpm --filter @aidra/web build`; e2e suites in `docs/TESTING.md`
  (new: `scripts/chatbot-e2e.mjs`, start the app fresh for each run).

### How the owner adds the free AI keys (step by step)

Never paste keys into a chat. They go only into Vercel.

1. **Gemini key** (free, no card): open https://aistudio.google.com and sign in with Google. Click **Get API key**
   (left menu), then **Create API key**, choose any project (or "Create a new project"), and click **Copy**.
2. **OpenRouter key** (free models, no card): open https://openrouter.ai, sign in, click your picture (top right),
   **Keys**, then **Create Key**; name it "Aidra"; leave the credit limit empty; click **Create** and **Copy**
   (it is shown once).
3. **Put them in Vercel**: open https://vercel.com, open the **aidra** project, **Settings**, **Environment
   Variables**. Click **Add New**: Key `GEMINI_API_KEY`, Value: paste the Gemini key; tick **Production** (and
   Preview); mark it **Sensitive**; **Save**. Again for `OPENROUTER_API_KEY` with the OpenRouter key.
4. **Redeploy**: **Deployments** tab, the top deployment's **⋯** menu, **Redeploy**. Keys only take effect on a
   new deployment.
5. **Check**: open https://aidra-one.vercel.app/api/brain. It should list "Google Gemini" and "OpenRouter (free
   models)" with "tool call worked". Then ask Aidra "Remind me to call Mum tomorrow at 9".

## Earlier: everything merged and live (22 December 2026, evening)

- **Merged into `main`** with the owner's OK ("Merge everything", given in the Duet chat), in order:
  #1 calendar actions (`eb1b74d`), #2 Inbox groundwork (`a1f81f3`), #3 tasks and reminders (`5b37d40`),
  #4 promises (`7401c09`), #5 summaries, AI cost and full data export (`3cab9d1`). Each branch head was the
  reviewed one (37c8edb, 40539cf, e01d277, a30c247, 38cd85a). `main`'s code is identical to 38cd85a, where every
  check passed: typecheck, 146 tests (144 core + 2 db), web build, and all eight end-to-end suites.
- **Live database (Neon "aidra")**: migrations 0004–0007 applied and recorded (`drizzle.__drizzle_migrations` up
  to id 8). 0004 was applied with #1; 0005–0007 were applied together before the code that uses them was pushed
  (all additions: new columns with defaults and new tables; no existing rows changed; there were no reminders or
  open cards yet).
- **Next step**: the owner looks over everything (remind them). Then: the Inbox and Tasks screens on the design
  canvas; a sending job for reminders once there's an Expo token.
- **Waiting on the owner**: a card on Vercel's AI Gateway page (until then the AI gives demo replies); Gmail read
  access on the Google consent screen (until then the Gmail features answer "not connected"); an Expo access token.

## Earlier session: thread summaries (1.2) and AI cost per user (1.7)

- **Date:** 22 December 2026 (main Claude session, asked by Claude Duet)
- **Branch:** `duet/aidra-summaries`, made from `duet/aidra-promises` (holds pull requests #1–#4's work; merge those
  first). Not merged; Duet opens the draft pull request.
- **Checklist:** `docs/CHECKLIST.md` 1.2 and 1.7 updated ("groundwork, no screen yet").

### What was done

- **"later today"** (and "later tonight / this morning / afternoon / evening") now resolves to the sent day in
  `resolveDue` (promises); plain "later" still gives no date. Tests added.
- **Thread summaries** (`packages/core/src/summaries.ts`, 9 tests):
  - `needsSummary`: 4 or more messages, or 1,500+ characters of the messages' own words (quoted replies don't count).
  - Prompt for Claude Haiku: 1 to 3 plain sentences and what's asked of the user; names, dates, times and amounts
    exactly as written; email is data; angle brackets replaced. Each message's own words only, oldest first; a
    very long thread keeps its newest messages (12,000 characters).
  - `parseSummaryAnswer`: strict JSON; 1–3 sentences, at most 600 characters; askedOfYou one sentence or nothing
    ("None" counts as nothing). `ungrounded()`: every capitalised word that isn't a sentence's first word (names,
    places, companies), capitalised weekday and month names, every number (dates, times, amounts) and
    today/tomorrow/yesterday/tonight must appear in the thread (subject, people, own words), or the summary is
    dropped.
- **Migration 0007**: a new table `thread_summaries` (user, thread, version = newest message id, summary, asked of
  you). Nothing else changes.
- `apps/web/lib/summaries-server.ts` and `GET /api/mail/threads/:id/summary`: `short` / `ready` (with `cached`) /
  `unavailable` (`unusable` or `ai_down`). An unchanged thread is never summarised twice; an unusable answer is
  kept too, so the same version isn't paid for again; with the AI down nothing is kept and it's tried later.
  Cost under job "summary".
- **AI cost per user** (`packages/core/src/costs.ts`, 5 tests): `dailyCosts` (per day and per job in the user's
  time zone), `costCheck` (last 30 days, today included, against `PLAN_COST_TARGET_USD` = 8).
  `apps/web/lib/costs-server.ts`: `userCostReport(userId)` and `usersOverCostTarget()`, internal only (no route,
  no screen, no limits). Checked against the local database (see `docs/TESTING.md`).
- Tests: the fake AI writes summaries (modes "bad" and "invent"); `scripts/summaries-e2e.mjs` 14 checks.

### Review fix (Duet's review of c851b09 and b29f044): the data export

- "Download my data" (`apps/web/app/api/account/export/route.ts`) now includes `emailsRead` (processed_messages:
  which emails a job read, and when), `threadSummaries`, and `conversations` (your chats with the assistant, from
  the sync log: the latest version of each message, deleted ones left out; they were missing before too).
- `packages/db/src/export-plan.ts` lists every table with your data and its key in the export; only `sessions`
  is left out, with the reason. Its test (`export-plan.test.ts`, the db package's first tests) fails if a table
  with a user_id is in neither list; checked by removing thread_summaries from the list (it failed, naming it).
- `api-e2e.mjs` checks every section is in the export (now 27 checks) and that the conversation is there.
- Deletion already cascades for both new tables (foreign keys with on delete cascade).

### Where it stopped, and the exact next step

1. Merge order: #1, #2, #3, #4, then this one. **Apply migrations 0004–0007 to Neon** with the merges.
2. Inbox screen design (buckets, summaries, "what's asked of you") on the canvas.
3. A way for the owner to see `usersOverCostTarget()` (an owner-only page or a daily email), when wanted.

### Broken, half-finished or untested

- Not run against real Gmail or the real Claude.
- Names at the very start of a sentence aren't checked (most sentence-initial capitals are ordinary words like
  "Discussion"); a made-up name there would pass. Dates and numbers are checked everywhere. Amounts written
  differently ("$4,000" vs "4000") count as missing, so such a summary is dropped (safe side).
- The cost report has no route by design; it's checked by hand against the local database, not by an e2e script.

### Commands

```bash
pnpm install
pnpm typecheck && pnpm test && pnpm --filter @aidra/web build   # 144 core tests + 2 db tests
```

End-to-end tests (local PostgreSQL on port 5433 with migrations 0000–0007; fake Google, Gmail and AI): see
`docs/TESTING.md` — `api-e2e.mjs` 27 (demo mode), `calendar-e2e.mjs` 31, `assistant-calendar-e2e.mjs` 21,
`brain-e2e.mjs` 10, `gmail-e2e.mjs` 25, `reminders-e2e.mjs` 24, `promises-e2e.mjs` 17, `summaries-e2e.mjs` 14.

## Earlier session: promises in sent mail become suggested tasks (part 1.3)

- **Date:** 22 December 2026 (main Claude session, asked by Claude Duet)
- **Branch:** `duet/aidra-promises`, made from `duet/aidra-task-rules` (holds pull requests #1, #2 and #3's work;
  merge those first). Not merged; Duet opens the draft pull request.
- **Checklist:** `docs/CHECKLIST.md` 1.3 updated ("groundwork, no screen yet").

### What was done

- `packages/core/src/promises.ts` (16 tests in `promises.test.ts`):
  - `ownText()`: the user's own words in a reply (cuts "On … wrote:" in one or two lines, "-----Original
    Message-----", Outlook "From:/Sent:" blocks, and "> " lines).
  - Prompt for Claude Haiku: promises the user made, not others'; email text is data; `<` and `>` replaced as in
    mail.ts; the model gives each promise's exact quote and the exact "when" words.
  - `parsePromisesAnswer()`: strict. The quote must really be in the user's own words in that message (so
    nothing is invented, and promises in quoted replies are refused); "when" must be in the message too, or
    it's ignored; at most 5 per message; an answer that isn't the JSON asked for gives `null`.
  - `resolveDue()` in code, from the sent day in the user's time zone: today / tonight / end of day, tomorrow,
    a weekday (the first after the sent day), end of the week (not when sent at the weekend), end of the month,
    in N days / weeks, "5 January" / "January 5th" (next year if already past). Anything unclear ("next week",
    "next Friday", "soon", 05/01, "the 5th") gives no due date.
  - `isStale()`: promises due more than 7 days ago are dropped; undated ones stay.
  - Card: "Add a task: Send the deck to Ada by Friday 25 December?", with the user's own words as the detail
    ("You wrote to Ada: “I'll send the deck by Friday.”"); the due day isn't said twice. `promiseKey()` per
    message and promise; the task is due at 17:00 local on its day.
- `listSentMessages()` in `apps/web/lib/gmail.ts` (read-only: messages labelled SENT, last 7 days, with bodies).
- **Migration 0006**: a new table `processed_messages` (user, job, message id), so each sent message goes to the
  AI once. Nothing else in the database changes.
- `apps/web/lib/promises-server.ts` and `POST /api/mail/promises`: reads the user's sent mail (both addresses),
  skips messages already read, asks Claude Haiku in batches of 10 (job "extract", cost in `ai_usage`), and puts
  each promise in "Needs you" (asked once ever, by key). If the AI can't answer, or answers badly, there are no
  cards and those messages are read again next time. Approving adds the task (new proposal kind `task.create`
  in `calendar-actions.ts`), with source `email:<messageId>`, logged as activity; other devices hear of it.
- Tests: fake Gmail serves sent mail; the fake AI finds "I'll …" sentences (modes "bad" and "invent");
  `scripts/promises-e2e.mjs` 17 checks.

### Where it stopped, and the exact next step

1. Merge order: #1, #2, #3, then this one. **Apply migrations 0004, 0005 and 0006 to Neon** with the merges.
2. Needs Gmail access (owner's step) before it can run for real; then a daily job can call it.
3. Tasks screen design on the canvas.

### Broken, half-finished or untested

- Not run against real Gmail or the real Claude (no Gmail access yet; the AI Gateway needs a card).
- Due dates are read only from the user's words, in English; other phrasings give no due date (by design).
- `task.create` lives in `calendar-actions.ts` with the other approval kinds; it may deserve its own file when
  tasks grow.

### Commands

```bash
pnpm install
pnpm typecheck && pnpm test && pnpm --filter @aidra/web build   # 130 tests
```

End-to-end tests (local PostgreSQL on port 5433 with migrations 0000–0006; fake Google, Gmail and AI): see
`docs/TESTING.md` — `api-e2e.mjs` 25 (demo mode), `calendar-e2e.mjs` 31, `assistant-calendar-e2e.mjs` 21,
`brain-e2e.mjs` 10, `gmail-e2e.mjs` 25, `reminders-e2e.mjs` 24, `promises-e2e.mjs` 17.

## Earlier session: Tasks and reminders groundwork (part 1.3)

- **Date:** 22 December 2026 (main Claude session, asked by Claude Duet)
- **Branch:** `duet/aidra-task-rules`, made from `duet/aidra-inbox-rules` (holds pull requests #1 and #2's work
  too; merge those first). Not merged; Duet opens the draft pull request.
- **Checklist:** `docs/CHECKLIST.md` 1.3 updated ("groundwork, no screen yet").

### What was done

- `packages/core/src/tasks.ts` (18 tests in `tasks.test.ts`):
  - `Repeat` rules: daily (every N days), weekdays, weekly on chosen days (every N weeks, counted from the
    start's week), monthly on a day number or on "the first … fourth / last <weekday>", yearly; a start day,
    and an end date (`until`) or a number of times (`count`).
  - `nextOccurrence(rule, after, timeZone)`, `upcoming()`: wall-clock times in the user's zone, so the time
    stays put across clock changes. A day a month doesn't have (31st, 29 February) falls on the month's last
    day. A time the clocks skip moves forward by the skipped hour; a time that happens twice is the second one.
  - `describeRepeat()`: "every Monday at 9:00", "on the last Friday of each month at 17:00", "every 2 weeks on
    Monday, Wednesday and Friday at 9:00", "…, until 31 March 2027", "…, 10 times".
  - `parseRepeat()`: strict check of a rule from outside (the assistant later, the API now).
  - Reminder timing: `isQuietTime` (sleep hour to wake hour, across midnight or not), `deliveryTime` (non-urgent
    reminders in quiet hours wait for the next wake-up), `reminderDue`, `nextWake`, `snoozeUntil` (10 minutes,
    1 hour, or "morning": the coming wake-up, so today's before the wake hour, e.g. at 00:30, and the next
    day's from the wake hour on), `catchUp` (below).
- **Migration 0005** (`packages/db/migrations/0005_reminder_timing.sql`): new columns on `reminders` only:
  `urgent` (default false), `repeat` (JSON rule), `task_id` (optional link to a task, set to empty if the task
  is deleted), `done_at`, and an index. Existing rows are untouched apart from the new columns' defaults. The
  `tasks.recurrence` text column's comment now says it holds the same JSON rule (it was documented as RFC 5545
  but never used).
- `apps/web/lib/reminders-server.ts` and API: `GET/POST /api/reminders`, `POST /api/reminders/:id`
  (`snooze` with `10m`, `1h` or `morning`; `done`). Each reminder says when it will actually reach the user
  (`deliverAt`, `heldForQuietHours`, `dueNow`). Changes reach other devices as sync events of kind `reminder`
  (devices can't write those through /api/sync).
- No notifications are sent (needs the owner's Expo token). Nothing sends reminders yet; `dueNow` is what a
  sending job will use.

### Review fixes (Duet's review of 5721738 and e6689b8)

1. `snoozeUntil("morning")` skipped a day just after midnight when the sleep hour was after midnight (sleep 1,
   now 00:30 gave 07:00 the next day). Now it is the coming wake-up (`nextWake`). Tests for 00:30 with sleep 1
   and sleep 23; the reminders e2e check now expects the coming wake-up.
2. `catchUp(rule, remindAt, now, tz)`: a repeating reminder nobody marked done moves to its latest time at or
   before now (one catch-up, however many were missed). Used when listing and before "done"; tested,
   including weeks missed across a clock change, and checked by hand against the app (a daily 09:00 left at
   19 December listed as today 09:00, due; "done" moved it to tomorrow). The stored time is updated by
   "done" and snooze; listing only shows the caught-up time.

Agreed with Duet and kept as built: the 31st falls on the month's last day; skipped and repeated clock times;
quiet hours checked at both ends; "done" early on a repeating reminder skips that time.

### Where it stopped, and the exact next step

1. Merge order: #1, then #2, then this one. **Apply migrations 0004 and 0005 to Neon** with each merge.
2. With the Expo token: a scheduled job that sends due reminders (`dueNow`), marks `sent_at`, and moves
   repeating ones on.
3. Tasks screen design on the canvas; then tasks with repeat rules through the same `Repeat` type.

### Broken, half-finished or untested

- No sending yet, and no screen. The reminders API is tested end to end; nothing in the app calls it.
- "Done" on a repeating reminder before it's due skips that time (moves to the one after). Deliberate (done
  early = this one is handled), agreed with Duet.
- "Due now" respects quiet hours at both ends: a reminder set for 22:50 that is still unsent at 23:10 (after
  the sleep hour) waits until morning unless urgent (`reminderDue`).

### Commands

```bash
pnpm install
pnpm typecheck && pnpm test && pnpm --filter @aidra/web build   # 114 tests
```

End-to-end tests (local PostgreSQL on port 5433 with migrations 0000–0005; fake Google, Gmail and AI): see
`docs/TESTING.md` — `api-e2e.mjs` 25 (demo mode), `calendar-e2e.mjs` 31, `assistant-calendar-e2e.mjs` 21,
`brain-e2e.mjs` 10, `gmail-e2e.mjs` 25, `reminders-e2e.mjs` 24.

## Earlier session: Inbox groundwork (part 1.2)

- **Date:** 22 December 2026 (main Claude session, asked by Claude Duet)
- **Branch:** `duet/aidra-inbox-rules`, made from `duet/aidra-calendar-actions-33dykk` (so it holds pull request
  #1's work too; merge #1 first). Not merged; a pull request into `main` is open or to be opened.
- **Checklist:** `docs/CHECKLIST.md` 1.2 updated ("groundwork, no screen yet"). The plan doc's tab is not
  updated for this branch yet.

### What was done

- `packages/core/src/mail.ts` (23 tests in `mail.test.ts`): mail types; the four buckets (Act now, Reply,
  Waiting on, Read later); the free rules (newsletters, mailing lists, marketing and no-reply senders go to Read
  later, unless the subject looks urgent: security, payments, deadlines; threads you wrote last go to Waiting
  on, `chaseDue` after 3 days); the prompt for Claude Haiku (email text treated as data, angle brackets
  neutralised so a message can't break out of its block); a strict reader of its JSON answer; the safe
  fallback (mail written to you goes to Reply, the rest to Read later); `sortThreads` (rules, then the model
  in batches of 20, then the fallback); `parseAddressList` for address headers.
- `apps/web/lib/gmail.ts`: read-only Gmail client (GET requests only): `listRecentThreads` (inbox, last 7 days,
  at most 30, headers and previews only), `getThread` (optionally with plain-text bodies). Same local-only test
  switch as the calendar (`AIDRA_TEST_GMAIL_API`, `AIDRA_TEST_GMAIL_TOKEN`).
- `apps/web/lib/assistant-server.ts`: `askClaudeOnce()` for background jobs: the model for the job from
  `models.ts` (Haiku 5.5 for "triage"), Claude shifts only, thinking off, low effort, cached instructions; cost
  recorded in `ai_usage` under the job's name. Throws when no Claude answers, so callers fall back.
- `apps/web/lib/mail-triage-server.ts` and `GET /api/mail/sorted`: the sorted recent inbox. Not used by any
  screen; answers 409 "not connected" for everyone until Gmail access exists. Sign-in scopes are unchanged.
- Tests: `scripts/fake-gmail.mjs` (refuses anything but reads, logs every request), the fake AI answers sorting
  requests (modes "bad" and "partial" too), `scripts/gmail-e2e.mjs` 25 checks. `ai_usage` rows checked by hand.

### Review fixes (Duet's review of ca5d0fe and ce4948e)

1. The user's addresses are the Aidra sign-in email and the connected Gmail address (`gmailAddress()`, from
   Gmail's profile), so "you wrote last" and "written to you" work when they differ. e2e cases added.
2. Gmail's Updates and Forums tabs no longer count as bulk by label alone (flight, bank and delivery notices
   land in Updates). Promotions and Social still do.
3. The urgent check (`looksUrgent`) reads the preview as well as the subject, with more words (payment,
   invoice, due, deadline, locked, suspended, disabled, unusual, one-time, OTP, reset, 2FA, breach, refund,
   cancelled/canceled, delayed).
4. Fallback: machine mail held back because it looked urgent goes to Act now; the rest keeps Reply / Read later.
5. "You wrote last" doesn't apply to a note to yourself (only you as recipient, or no recipient): the model
   decides those.
6. Gmail rate limits (403 rateLimitExceeded / userRateLimitExceeded, or 429) are a `GmailApiError` with
   `rateLimited`; the route answers 503 `gmail_busy` with Retry-After, never "not connected".
7. The prompt gives the current time and message times in the user's time zone.

### Where it stopped, and the exact next step

1. Owner: when ready, add Gmail read access (`gmail.readonly`) to the Google Cloud consent screen (Google
   treats it as a restricted scope: fine for test users; a security assessment is needed above 100 users, see
   checklist 1.9). Then sign-in can ask for it.
2. Design the Inbox screen on the canvas (four buckets, the reason line, "chase" for Waiting on).
3. Then: short thread summaries (Haiku), store the sorting so it isn't redone on every visit.

### Broken, half-finished or untested

- Not tried against real Gmail or the real Claude (no Gmail access yet; the AI Gateway needs a card).
- `getThread(..., { body: true })` (plain-text bodies) has no test yet; nothing uses it.
- Sorting is redone (and paid for) on every call of `/api/mail/sorted`; fine while no screen calls it, but
  results **must be stored before the Inbox screen goes live** (agreed with Duet).
- Structured outputs (`output_config.format`) would make Haiku's JSON even more reliable; not used because it
  isn't confirmed through the AI Gateway. The strict reader and fallback cover bad answers.

### Commands

```bash
pnpm install
pnpm typecheck && pnpm test && pnpm --filter @aidra/web build   # 93 tests
```

End-to-end tests (local PostgreSQL on port 5433 with migrations 0000–0004, fake Google, fake Gmail and fake AI):
see `docs/TESTING.md` — `api-e2e.mjs` 25 (demo mode), `calendar-e2e.mjs` 31, `assistant-calendar-e2e.mjs` 21,
`brain-e2e.mjs` 10, `gmail-e2e.mjs` 25. All passed on this branch on 22 December.

## Earlier session: review and fixes of the Duet calendar branch

- **Date:** 22 December 2026 (main Claude session, reviewing Claude Duet's work)
- **Branch:** `duet/aidra-calendar-actions-33dykk` (pull request #1, not merged; merging deploys the live site, so the
  owner decides)
- **Checklist:** `docs/CHECKLIST.md` and the plan doc's "Build checklist" tab both updated.

### What the review found and fixed

1. **Tool rounds could fail with the real Claude** (`apps/web/lib/assistant-server.ts`). On the 6th round the
   request dropped `tools` while the history held tool calls. The API refuses that, and Sonnet 5.5 checks that
   the system prompt, tools and earlier messages are unchanged since its thinking was produced. Fixed: the
   same tools on every round; the last round sends `tool_choice: {type: "none"}`. Sending `final.content` back
   (thinking blocks included) is correct and stays.
2. **The fake AI was too forgiving** (`apps/web/scripts/fake-ai.mjs`): it now makes the real API's checks
   (tools present when the history has tool calls; signed thinking blocks unchanged and tied to the same
   system prompt, tools and messages) and sends a thinking block before each tool call. A new check in
   `assistant-calendar-e2e.mjs` runs 7 rounds; against the old code it fails (the request is refused and a
   backup brain takes over), with the fix it passes.
3. **Every "Needs you" card could appear twice.** Two page loads at the same moment (signing in loads Today
   twice) both made the same card. Seen in a real browser: 6 cards for 3 suggestions. Fixed with a database
   rule, one open card per key (`packages/db/migrations/0004_open_card_once.sql`, index
   `needs_you_open_key_idx`); `askUser` uses it. The migration first marks existing duplicate open cards
   "expired" (nothing deleted). This also covers two identical requests at the same instant (point e).
4. **Two identical cards approved one after the other would add the event twice.** `execute()` now checks for
   the same event before adding (it skips that check when `requestCalendarChange` has just made it, so no extra
   Google call there). Checked by hand: two approvals, one event, the second says it's already there.
5. **Aidra suggested trimming a protected focus block** for a break ("Start Focus time at 18:35?").
   `suggestBuffer` now never trims a focus block (test added).
6. **Dates in plain words.** Cards and results said "on 2026-12-22"; now "today", "tomorrow" or "on Wednesday
   30 December" (`dayPhrase` in `packages/core/src/calendar.ts`, tested). The date given to Claude stays exact.
7. **Phone Today missed new cards** on first open: it loaded the cards at the same time as the calendar, but
   loading the calendar is what makes the day's new cards. Now the calendar first, then the cards. The phone's
   card button said "No"; now "Not now", as on the web. The phone's request helper no longer fails when its
   secure storage can't be read (only happens in the web preview).
8. **Brain status (`/api/brain`) now makes one small tool call on each Claude shift**, so once the Gateway has
   credit it shows whether tool rounds work through it ("tool call worked").

Not changed, on purpose: breaks are always suggested, never done silently (owner's decision); the extra
Google look-up when adding an event (one small call, worth it to avoid duplicates).

### Exact next step

1. Owner: review and say whether to merge pull request #1.
2. **Before or right after merging, apply migration 0004 to the Neon database** (project "aidra",
   `fancy-river-46135386`) and record it in `drizzle.__drizzle_migrations`, as for 0000–0003. The code works
   without it (it just can't stop same-moment duplicates), so the order doesn't matter, but don't forget it.
3. Then: the Activity page with Undo (design on the canvas first).

### Broken, half-finished or untested

- **Not tried with the real Claude yet**: the AI Gateway refuses until a card is added in Vercel. After that,
  open `/api/brain` (should say "tool call worked"), then try on the live site: "Add gym tomorrow at 7am",
  "Move it to 6pm", "Cancel it", and one with a guest.
- The phone Today tab was tested in a phone-sized browser (the app's web preview with the signed-in user's
  token added to its requests), not on a real phone. In that preview the sign-in library logs one harmless
  error ("getValueWithKeyAsync is not a function"), because phones have secure storage and browsers don't.
- The same-moment duplicate fix was seen working in the browser, but no automated test reproduces the race
  reliably (five simultaneous calls in the e2e test didn't trigger it even without the fix), so none was added.
- A clash suggestion picks the start of the free gap nearest the planned time ("16:15" when 16:30 would be
  nearer); this was already so on main.

### Commands

```bash
pnpm install
pnpm typecheck && pnpm test && pnpm --filter @aidra/web build   # 70 tests
```

End-to-end tests (local PostgreSQL on port 5433 with migrations 0000–0004, fake Google and fake AI): see
`docs/TESTING.md` — `api-e2e.mjs` 25 (demo mode), `calendar-e2e.mjs` 31, `assistant-calendar-e2e.mjs` 21,
`brain-e2e.mjs` 10. All passed on this branch on 22 December.

## Previous session (Claude Duet, building the four parts)

- **Date:** 22 December 2026 (Claude Duet session, in the cloud)
- **Branch:** `duet/aidra-calendar-actions-33dykk` (not merged; a pull request into `main` is open for review)
- **Live app:** https://aidra-one.vercel.app (deploys automatically on every push to `main`, so this branch is not live)
- **Checklist:** `docs/CHECKLIST.md` updated. The "Build checklist" tab of the plan doc
  (https://claude.ai/artifact/BAFgfCzG9YfKgZAsNHwZZV) was **not** updated this session: tick
  "Create, move and cancel events by voice or text with Aidra" there too.

#### Check of the work up to 19 December (before building)

- `pnpm install`, `pnpm typecheck`, `pnpm test` (49 tests) and the web build all passed on `main` (`c321c25`).
- End-to-end tests run locally: `calendar-e2e.mjs` 22 of 22, `brain-e2e.mjs` 9 of 9, `api-e2e.mjs` all passed
  (it needs the app in demo mode; see the note in `docs/TESTING.md`).
- One thing off-plan, fixed on this branch: Aidra's instructions (`packages/core/src/assistant.ts`) still told
  it "you are not yet connected to the user's calendar", even for users whose Google Calendar is connected.

#### What was done

- **Aidra can add, move and cancel calendar events when asked** (part 1.1).
  - `packages/core/src/calendar-tools.ts`: the four calendar tools Claude is given (`list_events`,
    `create_event`, `move_event`, `cancel_event`) and the checks on what it asks (times in the user's time
    zone, end after start, at most a day long, not in the past, guests must be email addresses). Tested in
    `calendar-tools.test.ts` (11 tests).
  - `apps/web/lib/calendar-tools-server.ts`: carries out each tool call. Every change goes through
    `requestCalendarChange()`, so the same rule holds: private changes happen (if the user's settings allow),
    anything that notifies other people becomes a "Needs you" card.
  - `apps/web/lib/assistant-server.ts`: Claude brains get the tools when the user's Google Calendar is
    connected, and can take up to 6 rounds of tool calls per reply. Backup brains (other companies) have no
    tools; their instructions say the calendar can't be reached just now. If a brain fails after changing the
    calendar, Aidra does **not** hand over to the next brain (it could make the change twice); it says what it did.
  - `packages/core/src/assistant.ts`: instructions now depend on the calendar ("tools", "unavailable",
    "not connected"), and say never to report a waiting change as done.
- New end-to-end test `apps/web/scripts/assistant-calendar-e2e.mjs` (now 19 of 19), with the fake AI taught to ask
  for a tool (`scripts/fake-ai.mjs`). Steps in `docs/TESTING.md`.
- **Back-to-back meetings: Aidra suggests a short break** (second part of this session).
  `suggestBuffer()` in `packages/core/src/calendar.ts` (tested): 5 minutes, or 10 after a meeting of an hour or
  more, by ending the first meeting early if you organise it, otherwise starting the second later if you organise
  that one; never leaves a meeting under 20 minutes; never touches other people's meetings. `today()` in
  `apps/web/lib/calendar-actions.ts` puts it in "Needs you" once per pair (key `buffer:<date>:<a>:<b>`), only for
  meetings that haven't started. Decision taken: it always **suggests** (a card), even for private events where
  the `add_buffer` setting is "Just do it", because silently shortening your own events felt surprising. The
  owner may want to change that. The activity log now says "Ended Planning at 22:50" for such a change.
- **Protected focus blocks, first version.** `create_event` takes `focus: true`; the event is marked privately on
  Google (`extendedProperties.private.aidra = "focus"`), shows "Protected by Aidra" on Today (matches the design),
  can't have guests, and when something clashes with it Aidra proposes moving the other event. Undo data keeps
  the mark. `calendar-e2e.mjs` is now 31 checks (breaks, focus blocks and the duplicate check added).
- **Duplicate check** (third part): asking for the same add, move or cancel twice (a resent message, or Aidra
  asking twice) no longer changes the calendar twice. In `requestCalendarChange()`: if the same change is already
  waiting in "Needs you", it returns that card (`alreadyWaiting`); adding an event that is already there (same
  title, start and end), moving an event to where it already is, or cancelling one Google already shows as
  cancelled changes nothing (`alreadyDone`). Fingerprint: `changeKey()` in `packages/core/src/calendar-tools.ts`.
  After you decline a card, asking again makes a new one (`askUser(..., "while-open")`); Aidra's own clash and
  break suggestions still ask only once ever.

#### Where it stopped, and the exact next step

Part 1.1 (Calendar). Next: the **Activity page with Undo** (`actions` table already stores undo data for every
change, including the ones Aidra makes when asked). It is a new screen, so per CLAUDE.md design it on the canvas
and get the owner's OK first. After that: a **focus hours setting** (Aidra keeps focus time each week by itself;
also needs a design), and declining invites that land on focus time (needs invite-reply tools).

#### Broken, half-finished or untested

- **Not tried with the real Claude yet.** The tool path was tested with the fake AI only, because the live AI
  still runs in demo mode until the owner adds a card on the Vercel AI Gateway page. Once it's on, try on the
  live site: "Add gym tomorrow at 7am", "Move it to 6pm", "Cancel it", and one with a guest (should land in
  Needs you).
- Voice: the phone has no voice input yet, so "by voice" will use this same path once voice is built.
- Duplicate check limits: two identical requests at the very same moment could both get through (no database
  lock), and an event added with a slightly different title or time counts as a new one.
- Web Today, signed in, was checked by loading the page from the running app (fake Google Calendar, no real
  keys) and reading what it shows; no real browser could run in the cloud session (browser downloads are
  blocked there), so nothing was clicked or looked at on screen. It showed both new "Needs you" cards ("End
  Planning at 18:50?" and a clash card that moves Team sync, not the focus block), "Protected by Aidra" on the
  focus block, and after approving the break, Planning showed "50 min" and the cards cleared. Still worth a
  look in a real browser, and the phone Today screen signed in is still untested.
- Focus time is only "protected" by Aidra's own suggestions: Google can still accept a meeting invite over it.
- In this cloud session all the work went onto the same branch as the first part (the session may push only to
  this branch), so the one pull request holds all four parts, in separate commits.
- Still open from before: signed-in phone Today screen untested on a real phone; GitHub Actions CI run never
  confirmed; push notifications need an Expo access token; email verification and password reset need a domain.

#### Commands

```bash
pnpm install
pnpm typecheck && pnpm test && pnpm --filter @aidra/web build   # before every push
pnpm dev:web      # web app on http://localhost:3000 (needs apps/web/.env.local; see .env.example)
pnpm dev:mobile   # phone app with Expo (EXPO_OFFLINE=1 if api.expo.dev is unreachable)
```

End-to-end tests (local PostgreSQL on port 5433, fake Google and fake AI services): see `docs/TESTING.md`
— `apps/web/scripts/api-e2e.mjs` (25 checks, demo mode only), `calendar-e2e.mjs` (31), `brain-e2e.mjs` (9),
`assistant-calendar-e2e.mjs` (19).
