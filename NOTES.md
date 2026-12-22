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
  (it needs the app in demo mode; see the note in `docs/TESTING.md`).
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

### Where it stopped, and the exact next step

Part 1.1 (Calendar). Next: the **Activity page with Undo** (`actions` table already stores undo data for every
change, including the ones Aidra makes when asked). It is a new screen, so per CLAUDE.md design it on the canvas
and get the owner's OK first. After that: a **focus hours setting** (Aidra keeps focus time each week by itself;
also needs a design), and declining invites that land on focus time (needs invite-reply tools).

### Broken, half-finished or untested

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

### Commands

```bash
pnpm install
pnpm typecheck && pnpm test && pnpm --filter @aidra/web build   # before every push
pnpm dev:web      # web app on http://localhost:3000 (needs apps/web/.env.local; see .env.example)
pnpm dev:mobile   # phone app with Expo (EXPO_OFFLINE=1 if api.expo.dev is unreachable)
```

End-to-end tests (local PostgreSQL on port 5433, fake Google and fake AI services): see `docs/TESTING.md`
— `apps/web/scripts/api-e2e.mjs` (25 checks, demo mode only), `calendar-e2e.mjs` (31), `brain-e2e.mjs` (9),
`assistant-calendar-e2e.mjs` (19).
