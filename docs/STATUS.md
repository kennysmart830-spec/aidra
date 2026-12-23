# Aidra: where things stand (23 December 2026)

Live: https://aidra-one.vercel.app (main at `7fc5814`, pull request #6). Everything below marked "built" passed its
tests and Claude Duet's review rounds; the checklist (`docs/CHECKLIST.md`) tags each item **Built** for the owner
to tick after looking at it.

## Live now (merged into main)

- Sign-in and sign-up with Google or email; sign in again after 24 hours away; every device in sync; main device.
- Today: real Google Calendar, clashes, breaks, focus blocks, Needs you approvals, quick add.
- Talk to Aidra on every page (typed or spoken), with the chat box and mic fixed at the bottom on phones.
- AI brains in shifts: Claude (Anthropic or the Vercel AI Gateway), Google Gemini (6 models) and OpenRouter's free
  models (6) in rotation. AI services that may train on data never see email or calendar content.
- The chatbot really acts: calendar (with approval rules), reminders (once or repeating), tasks, sorted inbox,
  thread summaries, promises from sent mail.
- Inbox (Connect Gmail, four groups, Sum up, Find promises), Tasks and reminders, Activity.
- Light and dark mode; the You page (settings, devices, download or delete your data).

## Built, waiting for Claude Duet's review (pull requests, not merged)

| PR | What | Idea |
| --- | --- | --- |
| [#7](https://github.com/kennysmart830-spec/aidra/pull/7) | Undo anything for 24 hours, from Activity | 5 |
| [#8](https://github.com/kennysmart830-spec/aidra/pull/8) | Smart routing: the fast model for simple requests | (1.7) |
| [#9](https://github.com/kennysmart830-spec/aidra/pull/9) | Pricing doc: how the AI budget must be enforced | (1.7) |
| [#13](https://github.com/kennysmart830-spec/aidra/pull/13) | Prices that keep at least $5 per user at full use, per region and payment channel | (pricing) |
| [#10](https://github.com/kennysmart830-spec/aidra/pull/10) | Pre-meeting brief and "while you were away" catch-up, on request | 2, 3 |
| [#11](https://github.com/kennysmart830-spec/aidra/pull/11) | Open loops, decision search, weekly time audit, on request | 1, 9, 18 |

Each goes live once Duet says it's clean (the owner's standing instruction).

## Next, buildable without the owner

- **AI budget enforcement (1.7)**: reserve each request's ceiling before it starts, settle after, stop tool steps at
  the reservation; tested with requests at once (Duet's design notes in PR #9). The budget amounts follow the
  owner's price decision; until then the mechanism can run with the proposed Personal budget.
- **Writing style from sent mail (1.2)**: learn greetings, sign-offs and phrases, used by drafts in chat (the "How I
  write as you" page waits for a design).
- **Smaller pieces**: chase drafts in the user's style (builds on open loops); decision reasons asked in chat.

## Needs the owner, and why

| What | Why it needs you |
| --- | --- |
| Gemini and OpenRouter keys in Vercel (steps in NOTES.md) | Keys are yours; never pasted into a chat. Until then the chatbot gives demo replies. |
| Choose: card on the Vercel AI Gateway (recommended), Gemini with billing, or free keys only | It costs money or changes the privacy promise. Vercel's billing help lists Visa, Mastercard, American Express, Discover, JCB and UnionPay, not Verve (checked 23 Dec 2026 on vercel.com/docs, billing); use a dollar Visa or Mastercard. Prepaid and some virtual cards are refused. |
| The sign-up promise "Aidra never trains AI on your data" | With only free keys, chat text may train those services. The app now says so plainly when they're connected; the wording decision is yours. |
| Gmail read access on the Google Cloud consent screen | Only the Google Cloud project owner can add it. Inbox, promises and catch-up mail wait for it. |
| Expo access token | Phone notifications: reminders, the brief 10 minutes before meetings, catch-up when you return. |
| The new per-region prices (docs/PRICING.md, #13): US Personal stays $24.99 (or as low as $22.99); Executive in the apps at $60.99, just above your $40–$60 range; the ₦6,500 Starter plan | Business decisions; the ₦6,500 plan can't make $5 profit. |
| The Undo button, its "until" time and the "Undo it / Keep it" card on the Activity screen (#7) | It changes a screen, so it needs your design OK first: see the "For approval: Activity with Undo" board on the canvas. Undo stays out of the live app until then. |
| Ideas 13–20 | Your approval. |
| New screens: Phase 2 "Aidra for companies", the You/memory page, set-up, trust dial and autonomy settings, the usage meter | The rule is "design on the canvas first, you approve, then build". The built screens are on the canvas ("Built screens" board) for your look. |
| Apple ($99/yr) and Google Play ($25) accounts, domain, email sender, voice and phone providers | They cost money. |
| Merging into main | Your standing word: merge and deploy once Duet's review is clean. |
