# Handoff notes

Read this first. Update it at the end of every session (see "Handoff rule" in `CLAUDE.md`).

## Latest session

- **Date:** 19 December 2026
- **Branch:** `main` (last work commit `c57d441`; this notes commit follows it)
- **Live app:** https://aidra-one.vercel.app (deploys automatically on every push to `main`)
- **Checklist:** `docs/CHECKLIST.md` and the "Build checklist" tab of the plan doc
  (https://claude.ai/artifact/BAFgfCzG9YfKgZAsNHwZZV). Keep both in step.

### What was done

- **AI brains in shifts** (`packages/core/src/brains.ts`, `apps/web/lib/assistant-server.ts`): Claude Sonnet 5.5
  first, then backups through the Vercel AI Gateway (GPT-5.6 Terra → Gemini 3.5 Flash → DeepSeek V4 Pro →
  Claude Haiku 5.5), then OpenRouter if `OPENROUTER_API_KEY` is set, then the demo reply. A cut-off reply
  is finished by the next brain; a failed brain rests 60 s. `/api/brain` reports each shift with the
  service's own reason when it refuses.
- **AI Gateway key** "Aidra production" created (expires about 17 March 2027) and saved in Vercel as
  `AI_GATEWAY_API_KEY` (production and preview).
- **Shorter Google sign-in** (`apps/web/lib/auth.ts`): `prompt: "select_account"` only; calendar scopes
  asked for in the same trip. "Connect Google Calendar" still sends `prompt: "consent"` per call.
- **Phone Today tab shows the real calendar** (`apps/mobile/src/app/(tabs)/index.tsx`), using the shared
  `timelineRows()` in `packages/core/src/calendar.ts`; `/api/calendar/today` now also returns `rows`.
- Calendar e2e test now picks a time zone where it is daytime, so it passes at any hour.

### Where it stopped, and the exact next step

Phase 1.1 (Calendar). Next: **create, move and cancel events by voice or text with Aidra** — give the
assistant tools that call `requestCalendarChange()` in `apps/web/lib/calendar-actions.ts` (same autonomy
door: private changes happen, changes that notify others become "Needs you" cards). After that: back-to-back
buffer card and focus blocks (rule `backToBack` already in core), then the Activity page with Undo
(`actions` table already stores undo data).

### Broken, half-finished or untested

- **The AI answers only in demo mode on the live site.** The Gateway refuses with "To use free AI Gateway
  credit, add a credit card" — the owner must add a card on the Vercel AI Gateway page. Check `/api/brain`.
- The signed-in phone Today screen was not tested on a real phone or in a browser (only the signed-out
  sample view in a browser; the data it uses passed the calendar e2e test).
- Phone voice input, push notifications (needs an Expo access token; Expo username MR_MORNINGSTAR), email
  verification and password reset (needs a domain) are not built.
- The GitHub Actions CI run has never been confirmed (this session's `gh` cannot reach GitHub's API).
- First real Google sign-in with the new one-trip calendar request still to be tried by the owner.

### Commands

```bash
pnpm install
pnpm typecheck && pnpm test && pnpm --filter @aidra/web build   # before every push
pnpm dev:web      # web app on http://localhost:3000 (needs apps/web/.env.local; see .env.example)
pnpm dev:mobile   # phone app with Expo (EXPO_OFFLINE=1 if api.expo.dev is unreachable)
```

End-to-end tests (local PostgreSQL on port 5433, fake Google and fake AI services): see `docs/TESTING.md`
— `apps/web/scripts/api-e2e.mjs` (25 checks), `calendar-e2e.mjs` (22), `brain-e2e.mjs` (9).
