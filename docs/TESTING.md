# Testing

## Every change

```bash
pnpm typecheck && pnpm test && pnpm --filter @aidra/web build
```

GitHub runs the same checks on every push (Actions tab).

## End-to-end API test (local database)

Runs the real web app against a local PostgreSQL and acts as two devices of one
test user: devices, settings, sync (including 20 simultaneous changes and the
live stream), talking to Aidra (demo mode), export, remote sign-out and account
deletion. It never touches the live Neon database.

```bash
# 1. Start a throwaway PostgreSQL on port 5433 and create the tables
PG=/usr/lib/postgresql/16/bin; D=/var/lib/postgresql/aidra-test
su postgres -c "$PG/initdb -D $D -A trust -U postgres && $PG/pg_ctl -D $D -l $D.log -o '-p 5433 -k /tmp' start"
psql -h 127.0.0.1 -p 5433 -U postgres -c "create database aidra_test"
for f in packages/db/migrations/*.sql; do sed 's/--> statement-breakpoint//g' $f | psql -q -h 127.0.0.1 -p 5433 -U postgres -d aidra_test -v ON_ERROR_STOP=1; done

# 2. A test user with two sessions (two devices)
psql -h 127.0.0.1 -p 5433 -U postgres -d aidra_test -c "
  insert into users (id, email, name) values ('11111111-1111-4111-8111-111111111111','robot@example.com','Test Robot');
  insert into sessions (user_id, token, expires_at) values
    ('11111111-1111-4111-8111-111111111111','local-test-token', now() + interval '1 hour'),
    ('11111111-1111-4111-8111-111111111111','local-test-token-2', now() + interval '1 hour');"

# 3. Run the app against it, then the test
cd apps/web && pnpm build
DATABASE_URL=postgresql://postgres@127.0.0.1:5433/aidra_test BETTER_AUTH_SECRET=local-only-secret-1234567890 \
  BETTER_AUTH_URL=http://localhost:3124 PORT=3124 pnpm start &
node scripts/api-e2e.mjs
```

The last line prints `ALL PASSED` or the number of failures. The export checks expect every section listed in
`packages/db/src/export-plan.ts`; that file's own test (`pnpm test`) fails when a new table with a user_id isn't listed.

## Calendar end-to-end test (fake Google Calendar)

Uses the same local database. A fake Google Calendar stands in for Google, so no real calendar is touched.
The test switch (`AIDRA_TEST_GOOGLE_API`, `AIDRA_TEST_GOOGLE_TOKEN`) only works against a local database.

```bash
psql -h 127.0.0.1 -p 5433 -U postgres -d aidra_test -c "
  insert into users (id, email, name, time_zone) values
    ('33333333-3333-4333-8333-333333333333','me@example.com','Cal Tester','Europe/London'),
    ('44444444-4444-4444-8444-444444444444','nocal@example.com','No Calendar','Europe/London');
  insert into sessions (user_id, token, expires_at) values
    ('33333333-3333-4333-8333-333333333333','cal-test-token', now() + interval '1 hour'),
    ('44444444-4444-4444-8444-444444444444','no-cal-token', now() + interval '1 hour');
  insert into accounts (user_id, account_id, provider_id, scope) values
    ('33333333-3333-4333-8333-333333333333','g-123','google','https://www.googleapis.com/auth/calendar.events https://www.googleapis.com/auth/calendar.freebusy');"
cd apps/web
node scripts/fake-google-calendar.mjs 4455 &
DATABASE_URL=postgresql://postgres@127.0.0.1:5433/aidra_test BETTER_AUTH_SECRET=local-only-secret-1234567890 \
  BETTER_AUTH_URL=http://localhost:3124 AIDRA_TEST_GOOGLE_API=http://localhost:4455 AIDRA_TEST_GOOGLE_TOKEN=test-google-token \
  GOOGLE_CLIENT_ID=dummy GOOGLE_CLIENT_SECRET=dummy PORT=3124 pnpm start &
node scripts/calendar-e2e.mjs
```

## Asking Aidra to change the calendar (fake Google Calendar and fake AI)

Uses the calendar test users from above. The fake AI asks for whichever calendar tool the message names
(`TOOL <name> <json>`), so this runs the real path: tool call, the approval rule, Google, "Needs you" and the
answer back.

```bash
cd apps/web && pnpm build
node scripts/fake-google-calendar.mjs 4455 &
node scripts/fake-ai.mjs 4466 &
DATABASE_URL=postgresql://postgres@127.0.0.1:5433/aidra_test BETTER_AUTH_SECRET=local-only-secret-1234567890 \
  BETTER_AUTH_URL=http://localhost:3124 AIDRA_TEST_GOOGLE_API=http://localhost:4455 AIDRA_TEST_GOOGLE_TOKEN=test-google-token \
  GOOGLE_CLIENT_ID=dummy GOOGLE_CLIENT_SECRET=dummy AI_GATEWAY_API_KEY=fake AIDRA_TEST_AI_URL=http://localhost:4466 \
  PORT=3124 pnpm start &
node scripts/assistant-calendar-e2e.mjs
```

`api-e2e.mjs` expects demo mode: run it against the app started without any AI keys or the fake AI (with
them, its two reply checks fail). It deletes the robot user at the end, so seed it again before another run.

## Mail sorting (fake Gmail and fake AI)

Checks the Inbox groundwork: reading recent threads, the sorting rules, Claude Haiku for the rest, and the
safe fallback. Gmail is never changed (the fake refuses anything but reads and the test checks its log).
Uses the calendar test users from above plus a mail test user with Gmail read access:

```bash
psql -h 127.0.0.1 -p 5433 -U postgres -d aidra_test -c "
  insert into users (id, email, name, time_zone) values
    ('55555555-5555-4555-8555-555555555555','mail@example.com','Mail Tester','Europe/London');
  insert into sessions (user_id, token, expires_at) values
    ('55555555-5555-4555-8555-555555555555','mail-test-token', now() + interval '1 hour');
  insert into accounts (user_id, account_id, provider_id, scope) values
    ('55555555-5555-4555-8555-555555555555','g-555','google','https://www.googleapis.com/auth/gmail.readonly');"
cd apps/web && pnpm build
node scripts/fake-gmail.mjs 4477 &
node scripts/fake-ai.mjs 4466 &
DATABASE_URL=postgresql://postgres@127.0.0.1:5433/aidra_test BETTER_AUTH_SECRET=local-only-secret-1234567890 \
  BETTER_AUTH_URL=http://localhost:3124 AIDRA_TEST_GMAIL_API=http://localhost:4477 AIDRA_TEST_GMAIL_TOKEN=test-gmail-token \
  AI_GATEWAY_API_KEY=fake AIDRA_TEST_AI_URL=http://localhost:4466 PORT=3124 pnpm start &
node scripts/gmail-e2e.mjs
```

The test switch (`AIDRA_TEST_GMAIL_API`, `AIDRA_TEST_GMAIL_TOKEN`) only works against a local database. The cost
of each sorting request is recorded in `ai_usage` with job `triage`:
`select job, model, input_tokens, output_tokens, cost_usd from ai_usage where job = 'triage';`

## Promises in sent mail

Uses the same set-up as "Mail sorting" above (fake Gmail on 4477, fake AI on 4466, the mail test user and the
calendar test user), and migration 0006:

```bash
node scripts/promises-e2e.mjs
```

It checks which sent messages are read (last 7 days, both of the user's addresses), that each goes to the AI once,
the cards and their due days, approving one, and the safe paths (bad answer, invented quote, AI down). Gmail is
only read. The cost of each request is in `ai_usage` with job `extract`.

## Thread summaries

Same set-up as "Mail sorting" (fake Gmail, fake AI, the mail and calendar test users), with migration 0007:

```bash
node scripts/summaries-e2e.mjs
```

## AI cost per user (internal)

There is no route for this. To check `userCostReport` and `usersOverCostTarget` against the local database, from
`apps/web`, call them with Node in server mode (the `server-only` guard allows it):

```bash
cat > /tmp/costcheck.mts <<'TS'
import { userCostReport, usersOverCostTarget } from "./lib/costs-server.ts";
console.log(await userCostReport("33333333-3333-4333-8333-333333333333"));
console.log(await usersOverCostTarget());
process.exit(0);
TS
cp /tmp/costcheck.mts ./costcheck.mts && DATABASE_URL=postgresql://postgres@127.0.0.1:5433/aidra_test \
  node --conditions=react-server --import tsx ./costcheck.mts; rm ./costcheck.mts
```

## Reminders

Checks the reminders groundwork: quiet hours, urgent reminders, snooze, repeating reminders and privacy.
Uses the calendar test users from above (it sets the test user's sleep and wake hours around the current
hour, so it runs at any time):

```bash
cd apps/web && pnpm build
DATABASE_URL=postgresql://postgres@127.0.0.1:5433/aidra_test BETTER_AUTH_SECRET=local-only-secret-1234567890 \
  BETTER_AUTH_URL=http://localhost:3124 PORT=3124 pnpm start &
node scripts/reminders-e2e.mjs
```

The local database needs every migration, 0005 included.

## Brain shifts (AI failover)

Checks that the brains take over from each other, using a fake AI service.
With the test database and user from above:

```bash
cd apps/web && pnpm build
node scripts/fake-ai.mjs 4466 &
DATABASE_URL=postgresql://postgres@127.0.0.1:5433/aidra_test BETTER_AUTH_SECRET=local-only-secret-1234567890 \
  BETTER_AUTH_URL=http://localhost:3124 PORT=3124 AI_GATEWAY_API_KEY=fake OPENROUTER_API_KEY=fake \
  AIDRA_TEST_AI_URL=http://localhost:4466 pnpm start &
node scripts/brain-e2e.mjs
```

The test switch (`AIDRA_TEST_AI_URL`) only works against a local database. The fake AI makes the real API's checks on
a tool conversation: it refuses a request whose history has tool calls but no tools, and one whose signed
thinking blocks came back changed or after the system prompt, tools or earlier messages changed. Wait a minute between runs:
a brain that failed rests for 60 seconds. The test also checks smart routing: a simple request goes to Claude Haiku 5.5 with thinking off, writing to Claude Sonnet 5.5, and each reply's cost is recorded under the model that answered (it reads the database from `DATABASE_URL`).

## Chatbot on the free brains (Gemini and OpenRouter), with tools

Checks that Gemini answers, that models the account can't use are skipped (and rest a minute), that OpenRouter's
free models take over when Gemini is down, and that the chatbot really sets reminders and adds tasks through tools
on these brains. Also the Tasks and Activity APIs. Needs the seeded users from the Gmail section (no-cal-token,
mail-test-token) and the fake Gmail.

```bash
cd apps/web && pnpm build
node scripts/fake-ai.mjs 4466 &
node scripts/fake-gmail.mjs 4477 &
DATABASE_URL=postgresql://postgres@127.0.0.1:5433/aidra_test BETTER_AUTH_SECRET=local-only-secret-1234567890 \
  BETTER_AUTH_URL=http://localhost:3124 PORT=3124 GEMINI_API_KEY=fake OPENROUTER_API_KEY=fake \
  AIDRA_TEST_AI_URL=http://localhost:4466 AIDRA_TEST_GMAIL_API=http://localhost:4477 AIDRA_TEST_GMAIL_TOKEN=test-gmail-token \
  pnpm start &
node scripts/chatbot-e2e.mjs
```

Start the app fresh for each run: a model that failed rests for a minute, so a second run straight after starts on
the next one. The fake AI only calls a tool it was offered, as a real model does, and answers the background jobs
(mail sorting, summaries, promises) on every endpoint, so these tests also cover Gemini and OpenRouter doing them.

## Pre-meeting brief and catch-up

Checks the meeting brief (the next meeting or a named one, the other people, recent emails with each of them only,
open tasks that mention them) and the catch-up (window, new mail by group, reminders that went off, overdue tasks),
plain refusals for bad input, and that a brain that may train on data gets no brief and a catch-up without mail,
calendar changes or card titles. Needs the "brain shifts" set-up (`AI_GATEWAY_API_KEY` and `OPENROUTER_API_KEY` set
to any value), the fake Google Calendar and fake Gmail, and the calendar test user (cal-test-token). Start the app
fresh for each run (a brain that failed rests a minute).

```bash
node scripts/briefs-e2e.mjs
```

## Open loops, decision search and time audit

Checks open loops (promises from email, not the user's own tasks; threads waiting on someone, naming them and saying
when to chase), decision search (best match first, plain answers when nothing matches or the query is bad) and the
weekly time audit from last week's calendar, and that a brain that may train on data is offered none of the three.
Same set-up as the pre-meeting brief test; start the app fresh for each run.

```bash
node scripts/insights-e2e.mjs
```
