# Handoff notes

Read this first. Update it at the end of every session (see "Handoff rule" in `CLAUDE.md`).

## Latest session

- **Date:** 22 December 2026 (Claude Duet session, in the cloud)
- **Branch:** `duet/aidra-calendar-actions-33dykk` (not merged; a pull request into `main` is open for review)
- **Live app:** https://aidra-one.vercel.app (deploys automatically on every push to `main`, so this branch is not live)
- **Checklist:** `docs/CHECKLIST.md` updated. The "Build checklist" tab of the plan doc
  (https://claude.ai/artifact/BAFgfCzG9YfKgZAsNHwZZV) was **not** updated this session: tick
  "Create, move and cancel events by voice or text with Aidra" there too.

### Check of the work up to 19 December (before building)

- `pnpm install`, `pnpm typecheck`, `pnpm test` (49 tests) and the web build all passed on `main` (`c321c25`).
- End-to-end tests run locally: `calendar-e2e.mjs` 22 of 22, `brain-e2e.mjs` 9 of 9, `api-e2e.mjs` all passed
  (on a fresh robot user; see the note in `docs/TESTING.md`).
- One thing off-plan, fixed on this branch: Aidra's instructions (`packages/core/src/assistant.ts`) still told
  it "you are not yet connected to the user's calendar", even for users whose Google Calendar is connected.

### What was done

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
- New end-to-end test `apps/web/scripts/assistant-calendar-e2e.mjs` (14 of 14), with the fake AI taught to ask
  for a tool (`scripts/fake-ai.mjs`). Steps in `docs/TESTING.md`.

### Where it stopped, and the exact next step

Part 1.1 (Calendar). Next: **back-to-back buffer card** (rule `backToBack` already in core; autonomy kind
`add_buffer` is "do"), then **protected focus blocks**, then the **Activity page with Undo** (`actions` table
already stores undo data for every change, including the ones Aidra now makes when asked).

### Broken, half-finished or untested

- **Not tried with the real Claude yet.** The tool path was tested with the fake AI only, because the live AI
  still runs in demo mode until the owner adds a card on the Vercel AI Gateway page. Once it's on, try on the
  live site: "Add gym tomorrow at 7am", "Move it to 6pm", "Cancel it", and one with a guest (should land in
  Needs you).
- Voice: the phone has no voice input yet, so "by voice" will use this same path once voice is built.
- If the person sends the same request twice, Aidra may add the event twice (no duplicate check yet).
- Still open from before: signed-in phone Today screen untested on a real phone; GitHub Actions CI run never
  confirmed; push notifications need an Expo access token; email verification and password reset need a domain.

### Commands

```bash
pnpm install
pnpm typecheck && pnpm test && pnpm --filter @aidra/web build   # before every push
pnpm dev:web      # web app on http://localhost:3000 (needs apps/web/.env.local; see .env.example)
pnpm dev:mobile   # phone app with Expo (EXPO_OFFLINE=1 if api.expo.dev is unreachable)
```

End-to-end tests (local PostgreSQL on port 5433, fake Google and fake AI services): see `docs/TESTING.md`
— `apps/web/scripts/api-e2e.mjs` (25 checks), `calendar-e2e.mjs` (22), `brain-e2e.mjs` (9),
`assistant-calendar-e2e.mjs` (14).
