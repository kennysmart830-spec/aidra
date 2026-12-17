# Aidra: guide for Claude sessions

## Working rules

- **Cloud first.** The owner works from laptop and phone, often with one of them off. Commit and push to GitHub at the end of every piece of work, so any device can continue. Nothing important may live only in one session's container.
- **One part at a time.** Follow `docs/CHECKLIST.md` in order. Finish a part, check its "Done when" test, tick it, then start the next. No sloppy or half-finished work.
- **Keep the checklist current.** Tick items in `docs/CHECKLIST.md` as they are done, and in the "Build checklist" tab of the live plan doc (link in README).
- **Design before build.** Every new screen is designed on the design canvas first and approved by the owner. Copy the canvas source into `design/` when it changes.
- **Plain language** in the app and in messages to the owner.

## Product decisions (fixed)

- Name: Aidra. Users can rename the assistant and pick its voice.
- Web app for desktop; native iPhone and Android apps for phones.
- Markets: US and UK first, then English-speaking, then Europe and Asia, then Africa including Nigeria.
- Pricing: Free; Personal $15–$20/month; Executive $40–$60/month; Team per seat.
- Autonomy levels: "Just do it", "Draft and ask", "Always ask". Payments and bookings always ask.

## Stack

- Web: Next.js on Vercel. Phone: Expo (React Native). One repo, shared TypeScript code.
- Database: Neon Postgres. Scheduled jobs: a job queue (Inngest or Trigger.dev).
- AI: Claude API with tool use. Route by task: the top model plans and writes; the fast, cheap model sorts email and does routine checks. Track AI cost per user (target under about $8/month for a typical user).
- Integrations: Google Calendar and Gmail first; Microsoft Graph (Outlook) in Phase 2.
- Secrets only in environment settings, never in code. Encrypt stored OAuth tokens.

## Design

"Calm executive". Tokens and rules are in `design/README.md`. Fonts: Inter (UI) and Fraunces (greetings, headlines). Four phone tabs (Today, Inbox, Tasks, You) with the mic in the centre. Touch targets at least 44 pt. WCAG AA contrast.
