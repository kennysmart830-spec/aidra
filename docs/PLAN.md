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

Clear monthly allowances, priced so every paid user leaves at least $5 profit even at full use (owner's rule,
22 December). Full table, costs and the Nigeria price: [PRICING.md](PRICING.md).

Each plan has a monthly AI budget, enforced from each request's recorded cost and shown as a usage meter with an
estimate in requests, so the AI cost can never pass it.

Prices keep at least $5 profit per user at full use after AI cost, VAT, the worst payment fee on each channel and
refunds, with a $0.50 buffer for exchange rates (web is cheaper than the phone apps). Prices the owner decided are
kept (US Personal $24.99). Every region and channel: [PRICING.md](PRICING.md).

| Plan | US (web / app) | UK (web / app, VAT incl.) | EU (web / app, VAT incl.) | Nigeria (web / app, VAT incl.) | Allowance |
| --- | --- | --- | --- | --- | --- |
| Free | $0 | £0 | €0 | ₦0 | about 10–20 AI requests a month, reminders, tasks, one calendar |
| Personal | $24.99 / $25.99 | £22.99 / £24.99 | €28.99 / €30.99 | ₦38,000 / ₦42,500 | about 700–1,400 requests a month, 60 voice minutes, mail and calendar, briefs |
| Executive | $55.99 / $60.99 | £53.99 / £57.99 | €68.99 / €72.99 | ₦90,000 / ₦100,500 | about 1,400–2,800 requests, your own voice, phone number, texts, WhatsApp, money guard, travel |
| Team member | $15.99 / $16.99 a seat | £15.99 / £16.99 | €19.99 / €20.99 | ₦25,000 / ₦28,000 | about 375–750 requests, team inbox, follow-ups |
| Team lead | $42.99 / $46.99 a seat | £41.99 / £44.99 | €52.99 / €55.99 | ₦69,000 / ₦77,000 | about 1,500–3,000 requests, delegation, end-of-day team report, company view |
| Nigeria Personal | — | — | — | ₦16,000 / ₦18,000 | about 125–250 requests, 30 voice minutes |
| Enterprise | per company, 50+ seats | | | | custom |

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
4. **Models.** Claude Sonnet 5.5 for conversation, planning and writing as the owner; Claude Haiku 5.5 for sorting, summaries and extraction; Claude Opus 5.5 later for the hardest planning on Executive. Estimated cost per user per month: typical $5–$9, heavy $15–$19 including voice and messaging. Usage limits: replaced on 22 December by clear monthly allowances with a usage meter (see PRICING.md). Personal price decided: $24.99, because app stores take 15%.

## What makes Aidra different (approved 22 December)

Pain points we answer. Human assistants: they forget context, need everything explained, don't follow up, and
you never know what they did. AI assistants (ChatGPT, Gemini, Claude): they wait to be asked, forget between
chats, can't act across your apps, and don't own the outcome. Team tools: someone still has to chase people.

Approved ideas, each placed in a phase below:

1. **Close-the-loop guarantee.** Every promise, request and "I'll get back to you" is tracked until done, both
   ways; if someone owes you, Aidra drafts the chase. (Phase 1.3)
2. **Pre-meeting brief, 10 minutes before**: who they are, last emails, what you promised, one suggested goal. (1.5)
3. **"While you were away" catch-up**: one 2-minute spoken summary after a flight, holiday or night. (1.5)
4. **Trust dial per person and per action**: "just do it" for one person, "always ask" for another; Aidra
   suggests raising it after 10 correct approvals. (1.6)
5. **Undo anything for 24 hours**: one-tap Undo on every action in Activity; after 24 hours the option ends. (1.6)
6. **Energy-aware calendar**: learns your best hours and guards them. (1.1)
7. **Relationship keeper**: birthdays, people you haven't spoken to in 90 days, a warm note in your voice. (3.1)
8. **Walk-and-talk voice mode**: hands-free conversation in the car or on a walk. (1.5)
9. **Decision log**: every yes and no with its reason, searchable later. (1.6)
10. **Delegation to real people, and Aidra for companies: "the brain behind the company".** (Phase 2, below)
11. **Money guard**: unusual charges, renewals and invoices due, always asking before anything is paid. (4.3)
12. **Africa-ready from day one**: WhatsApp and Telegram, Naira prices, local banks, low-data and offline
    queueing. (3.1 and 6.3)

Also from the owner (22 December):

- **Alarms**: after a reminder is set, "Shall I set an alarm too?" (phone alarm, on the main device). (1.3)
- **Reply on every channel you connect**: Gmail, WhatsApp, Telegram, texts, with your approval rules. (3.1)
- **Writing check before sending**: "This email has a mistake; here's a corrected version. Send it, or send
  your original?" (1.2)
- **Learning you and your company**: language, routines, people, how the company works, to make each user and
  company more productive. Always visible and editable ("What I know about you / your company"). (1.6, 2.4)

### Aidra for companies (idea 10, the owner's priority)

Aidra works as the company's system. A company takes a Team plan; each employee joins the company's Aidra
(invite link, or an account made under the company plan).

1. **The boss delegates by voice or text, from anywhere**: "Tell Tunde and Ella to prepare the Q1 report by
   8pm, then send it to Ada to finish. Don't include anyone else." Aidra turns it into tasks with owners,
   deadlines, order (Tunde and Ella, then Ada) and who may see it.
2. **Staff get it in their own Aidra app**, labelled "From your boss", with clear steps, the deadline and how
   to send the result.
3. **Aidra follows up so the boss doesn't**: friendly reminders on a schedule ("Your boss needs this by the end
   of the day"), escalating politely, then flagging the boss if it's late.
4. **Proof of done**: staff attach the file, link or photo; Aidra checks it matches what was asked before
   marking it done, and hands the next step to the next person (Ada).
5. **End-of-day report for the boss**, to read or listen to: who finished what, what is late, who couldn't be
   reached, what is flagged, with the work attached. No chasing calls, no searching messages.
6. **Company view**: work in progress, what's late, reports staff sent, and (later) revenue and reports from
   connected tools.
7. **Private by design**: staff see only their own tasks; the boss sees delegated work, not employees' personal
   Aidra. Each company's Aidra learns that company only.

### New ideas from Claude, for approval

13. **Aidra-to-Aidra scheduling**: when two people both use Aidra, their assistants agree a meeting time
    between themselves, with no back-and-forth emails.
14. **Meeting to tasks**: after a meeting (from its notes or recording), Aidra proposes who does what by when,
    and sends the tasks once you approve.
15. **Company playbook**: Aidra learns how your company does things (from the boss's past answers and
    documents) and answers staff questions ("How do we approve a refund?") so the boss isn't interrupted.
16. **Voice notes in, tasks out**: send a voice note (in the app or on WhatsApp); Aidra turns it into
    delegated tasks.
17. **Fair performance insights**: on-time rate and workload per person, shown to the lead as support ("Ella
    has 9 open tasks; give this one to Tunde?"), never as surveillance; staff see their own.
18. **Weekly time audit**: where your week went (meetings, email, focus) and one change to win back time.
19. **Local languages**: Pidgin, Yoruba, Igbo, Hausa, Swahili, French and more, for voice and text.
20. **Low-data mode**: works on weak networks; actions queue and send when the connection returns.

## Phases

The order changed on 22 December: companies come straight after the MVP, because delegation is what makes
Aidra the brain behind a company, and most of it runs on free plans.

0. Foundations: accounts, brand, screens, code, sign-in, talk to Aidra
1. MVP "your day, handled": calendar, inbox, reminders and alarms, calls, briefs, trust and undo, beta, launch
2. Aidra for companies: team accounts, delegation, follow-ups, proof of done, end-of-day report, company view
3. "Talk to people for me": WhatsApp, Telegram, texts, Outlook, relationship keeper
4. Money: bank data, money guard, cash flow (with legal and security checks)
5. "Book it": travel and reservations
6. New markets: English-speaking, Europe and Asia, Africa including Nigeria

Details: [CHECKLIST.md](CHECKLIST.md).
