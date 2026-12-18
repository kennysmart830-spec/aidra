# Aidra: guide for Claude sessions

## Working rules

- **Cloud first.** The owner works from laptop and phone, often with one of them off. Commit and push to GitHub at the end of every piece of work, so any device can continue. Nothing important may live only in one session's container.
- **One part at a time.** Follow `docs/CHECKLIST.md` in order. Finish a part, check its "Done when" test, tick it, then start the next. No sloppy or half-finished work.
- **Keep building.** When a part is done, move straight to the next part the owner can use without paying, and keep going phase by phase.
- **Keep the checklist current.** Tick items in `docs/CHECKLIST.md` as they are done, and in the "Build checklist" tab of the live plan doc (link in README).
- **Design before build.** Every new screen is designed on the design canvas first and approved by the owner. Copy the canvas source into `design/` when it changes.
- **Plain language** in the app and in messages to the owner.

## Product decisions (fixed)

- Name: Aidra. Users can rename the assistant and pick its voice.
- Web app for desktop; native iPhone and Android apps for phones.
- Markets: US and UK first, then English-speaking, then Europe and Asia, then Africa including Nigeria.
- Pricing: Free; Personal $24.99/month (decided 17 Dec); Executive $40–$60/month; Team per seat.
- Autonomy levels: "Just do it", "Draft and ask", "Always ask". Payments and bookings always ask.

## Stack

- Web: Next.js on Vercel. Phone: Expo (React Native). One repo, shared TypeScript code.
- Database: Neon Postgres. Scheduled jobs: a job queue (Inngest or Trigger.dev).
- AI: Claude API with tool use. Model per job lives in `packages/core/src/models.ts`: Claude Sonnet 5.5 for conversation, planning and drafts; Claude Haiku 5.5 for triage, summaries and extraction (owner's decision, to fit the subscription price). Track AI cost per user in `ai_usage`. No visible usage limits for users. Brains work in shifts (`packages/core/src/brains.ts`): Claude first, then cheaper-or-equal backups from other companies, then OpenRouter; the next takes over and finishes a cut-off reply.
- Integrations: Google Calendar and Gmail first; Microsoft Graph (Outlook) in Phase 2.
- Secrets only in environment settings, never in code. Encrypt stored OAuth tokens.

## Added requirements

- Every signed-in device stays in sync (see `packages/core/src/sync.ts`); notifications reach every device; handling on one clears it everywhere.
- Aidra writes like the owner (style profile, learns from edits) and can speak in the owner's own voice, only to the owner.
- Catch-up for mail and calls that arrived while asleep or away; call-back reminders 5 minutes before.

## Money

The owner has no funding yet. Build only what free plans allow. Anything that costs money (Apple/Google developer accounts, Anthropic API usage, voice and phone providers, security reviews) waits until the owner says funding has arrived. Until the API is connected, Aidra runs in clearly labelled demo mode.

## Layout and commands

- `packages/core`: shared rules and design tokens (tests: `pnpm test`).
- `packages/db`: Drizzle schema and migrations (`pnpm --filter @aidra/db db:generate`).
- `apps/web`: Next.js desktop app (`pnpm dev:web`).
- `apps/mobile`: Expo phone app with Expo Router (`pnpm dev:mobile`). Install Expo packages with `npx expo install`; set `EXPO_OFFLINE=1` where api.expo.dev is unreachable.
- Before every push: `pnpm typecheck && pnpm test && pnpm --filter @aidra/web build`.

## Design

"Calm executive". Tokens and rules are in `design/README.md`. Fonts: Inter (UI) and Fraunces (greetings, headlines). Four phone tabs (Today, Inbox, Tasks, You) with the mic in the centre. Touch targets at least 44 pt. WCAG AA contrast.
