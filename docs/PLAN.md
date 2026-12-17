# Aidra product plan (summary)

The full, live plan with sources is the [product plan doc](https://claude.ai/artifact/BAFgfCzG9YfKgZAsNHwZZV). This file is a summary for building.

## The idea

An AI executive assistant on phone and desktop that does what a top human executive assistant does: runs your calendar, inbox, calls, messages, reminders, money and travel. You say it once; Aidra plans, does the safe parts, asks before anything risky, and reports back. A human EA costs about $30–$80 an hour for executive support; Aidra costs a subscription.

## What Aidra copies from top executive assistants

| Habit | Feature |
| --- | --- |
| Morning brief | Spoken and written brief; evening wrap-up |
| Guards the calendar | Clash fixes, buffers, focus blocks, reschedules |
| Inbox triage | Sorting, drafts in your style, only what needs you |
| Closes loops | Promises found in mail become tasks; chases replies |
| Prepares meetings | Prep card before, action items after |
| Knows preferences | Memory of preferences and VIPs |
| Runs travel | Search and book within rules; itinerary; rebooking |
| Watches money | Bills, cash flow, "can I afford this?" warnings |
| Protects relationships | Birthdays, thank-you notes, check-ins |
| Judgement and discretion | Autonomy levels, approvals, privacy |

## Modules

Command centre, Calendar, Inbox, Tasks and reminders (MVP); Calls and messages, Money (Phase 2); Travel and bookings (Phase 3); Contacts and memory (throughout).

## Autonomy levels

| Level | Default for |
| --- | --- |
| Just do it | Reminders to yourself, sorting mail, adding buffers, reading data |
| Draft and ask | Emails and messages to others; calendar changes affecting others |
| Always ask | Payments, bookings, anything that spends money or can't be undone |

Every action is logged, with Undo where possible. Money moves need face ID or PIN.

## What phones allow

- iPhone: apps can't place calls or send SMS on their own; they open the dialer or a pre-filled message, and the user taps. Android can dial directly; Google Play restricts SMS to default SMS apps.
- So: tap-to-call notifications; scheduled texts from a business number (Twilio); WhatsApp Business API; email sent as the user through Gmail and Outlook APIs; alarms through AlarmKit (iOS) and the clock app (Android).
- Bank transfers: read balances, remind, open the bank app; real payments later via licensed partners.

## Integrations shortlist

Google Workspace APIs and Microsoft Graph; Plaid, TrueLayer, Mono (bank data); Stripe, Paystack, Flutterwave (payments); Twilio, WhatsApp Business Platform, Resend (messages); Duffel (flights) plus hotel and train partners; speech-to-text, text-to-speech, speaker recognition; Claude API with tool use.

## Similar apps and pain points

Fyxer (email), Lindy (workflow builder), Motion (AI calendar), Howie (scheduling), Martin (texts and calls), Siri/Gemini/ChatGPT (broad, shallow). None offers one trusted EA-grade assistant on phone and desktop at a flat price.

| Pain point | Our answer |
| --- | --- |
| Surprise charges, hard cancelling, confusing credits | Flat price, no credits, cancel in two taps, renewal reminder |
| Drafts that don't sound like you | Learns style from sent mail; improves from ratings |
| Acting without asking | Autonomy levels, approvals, activity log with Undo |
| One tool per job | One assistant for everything |
| Hard to set up | Ready in 3 minutes |
| Privacy fears | Never train on user data; delete everything in one tap |
| Creepy or forgetful memory | Editable "What I know about you" page |
| Outlook second class | Gmail and Outlook built together |

## Pricing

| Plan | Price (US / Nigeria later) |
| --- | --- |
| Free | $0 |
| Personal | $15–$20 / ₦5,000–₦8,000 a month |
| Executive | $40–$60 / ₦15,000–₦25,000 a month |
| Team | Per seat |

## Budget (approximate)

- Lean route (owner + Claude build; specialists for legal, brand, security): $8k–$20k to launch, including 3 months of running costs. Assisted: $25k–$60k. Agency: $150k–$400k.
- One-off: company setup, trademarks, brand, legal docs, Google security assessment ($600–$4,500/yr), penetration test ($3k–$15k), Apple $99/yr + Google Play $25, domain, launch marketing.
- AI cost risk: top model for everything could cost ~$45 per busy user per month; routing routine work to the cheap model brings it to ~$8–$15. Measure in beta.
- Outsource: brand, legal, company setup, Google security assessment, penetration test, device QA, store assets, later support and growth.

## Risks

Gmail access needs Google verification and a yearly security assessment (start in testing mode, up to 100 users); a wrong message sent to a real person; privacy law (GDPR, US privacy, NDPA); money regulation; big-tech competition.

## First 10 users

About 10 busy professionals (mostly US and UK) use the beta free for 3–4 weeks and give weekly feedback. They find problems early, prove daily use, give testimonials, and fit Google's 100-user testing limit.

## Added requirements (17 December)

1. **Every device, in sync.** The server is the source of truth; each device applies numbered sync events in order. Changes show on all devices within about 2 seconds. Notifications go to every signed-in device (quiet devices silently); handling one clears it everywhere. Conversations continue across devices. Devices list with remote sign-out.
2. **Aidra sounds like the owner.** Writing style learned from sent mail and messages (greetings, sign-offs, phrases, sentence length, formality per person), improved by every edit; an editable "How I write as you" page. Voice: stock voices, or the owner's own cloned voice (with consent), which speaks only to the owner.
3. **Catch-up.** Mail that arrived while asleep or away, with Reply / Schedule a reply / Ignore. Call back later with a reminder 5 minutes before. Missed calls: phones don't let apps read call history, so unanswered calls forward to a personal Aidra number (Phase 2, needs a phone-number provider).
4. **Models.** Claude Sonnet 5.5 for conversation, planning and writing as the owner; Claude Haiku 5.5 for sorting, summaries and extraction; Claude Opus 5.5 later for the hardest planning on Executive. Estimated cost per user per month: typical $5–$9, heavy $15–$19 including voice and messaging. No visible usage limits; only an invisible safeguard against automated abuse. Recommended Personal price: $24.99 (owner to decide), because app stores take 15%.

## Phases

0. Foundations: accounts, brand, screens, code, sign-in, talk to Aidra
1. MVP "your day, handled": calendar, inbox, reminders, calls, brief, trust, beta, launch
2. "Talk to people for me": messages, Outlook, money
3. "Book it": travel and reservations
4. Teams
5. New markets: English-speaking, Europe and Asia, Africa including Nigeria

Details: [CHECKLIST.md](CHECKLIST.md).
