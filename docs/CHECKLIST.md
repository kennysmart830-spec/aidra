# Aidra build checklist

We work through one part at a time, in order, and tick each item only when it works on web and phone. Each part ends with a "Done when" test; we don't start the next part until it passes.

**Needs money:** items marked with a price, plus the Anthropic API (pay as you use; Aidra runs in demo mode until it is connected), voice and phone-number providers, and the security reviews. Everything else is built now on free plans.

This file mirrors the "Build checklist" tab of the [live plan](https://claude.ai/artifact/BAFgfCzG9YfKgZAsNHwZZV). Keep both up to date.

**Status, 22 December 2026:** everything built so far is merged and live on https://aidra-one.vercel.app (pull requests #1 to #5, live database up to migration 0007). The AI still gives demo replies until a card is added on Vercel's AI Gateway page; Gmail features wait for Gmail access on the Google consent screen; phone notifications wait for an Expo access token.

## Planning

- [x] Product idea, name (Aidra) and other name options
- [x] Research on how top executive assistants work, turned into features
- [x] A day with the app, features by module, autonomy levels
- [x] Phone limits and the integrations we need
- [x] Architecture, tech stack and build phases
- [x] Pricing and markets (US, UK and English-speaking markets first)
- [x] Risks and decisions
- [x] Similar apps and their pain points
- [x] Design direction ("calm executive")
- [x] Budget to launch and what to outsource
- [x] Design canvas started: style guide and first screens
- [x] GitHub repository created

**Done when:** the repository exists and this session can push to it.

## Phase 0: Foundations

The ground everything else stands on: accounts, brand, screens, code, sign-in, and a first conversation with Aidra.

### 0.1 Accounts and legal basics

- [x] GitHub repository created and connected to the cloud session
- [ ] Trademark search for "Aidra" (US and UK); domain checked and bought
- [ ] Decide where to register the company (US via Stripe Atlas, or UK Ltd)
- [ ] Apple Developer account ($99 a year) and Google Play Console ($25 once)
- [ ] Anthropic API account for Claude
- [ ] Google Cloud project with sign-in, Calendar and Gmail access, in testing mode
- [ ] Microsoft app registration for Outlook (ready for Phase 2)

**Done when:** every account exists and every key is stored in the hosting settings, never in the code.

### 0.2 Brand

- [x] Logo designed: a single-storey a with a brass dot that reads "ai" (Aidra and AI); wordmark with the brass dot over the i; see /brand
- [x] Site icon, phone app icon, Android icon layers and splash screen made from the logo
- [x] Sign-in page redesigned around the logo (web and phone)
- [ ] Professional brand designer polish before launch (optional, outsourced)
- [x] Colour and font choices confirmed by you ("the design is already okay")
- [ ] Aidra's default voice picked from 3 samples; 4–6 voices for users to choose from

**Done when:** the icon looks right on a real iPhone and Android home screen.

### 0.3 Screens on the design canvas

- [x] Style guide: colours, fonts, buttons, cards
- [x] Welcome and sign-in
- [ ] Set-up: connect Google or Microsoft, five quick questions, pick Aidra's voice
- [x] Today (home), with the "Needs you" stack
- [x] Talk to Aidra: listening, transcript, plan card
- [ ] Inbox, Tasks, You (settings and memory), Activity log
- [ ] Desktop web layout for each screen (Today done)
- [ ] You review and approve every screen before we build it

**Done when:** you can look at each screen on the canvas and say "yes, build that".

### 0.4 Code foundation

- [x] One repository holding the web app (Next.js), the phone app (Expo) and shared code
- [x] Shared rules in `@aidra/core`: autonomy levels, model routing and cost, device sync, catch-up (14 tests)
- [x] Web app: Today page built from the canvas design (sample data, clearly labelled)
- [x] Phone app: Today, Talk to Aidra, tab bar with the centre mic (sample data)
- [ ] Automatic checks on every push: type errors, tests, builds (added; confirm the first run passes on GitHub)
- [x] Web app deploys to Vercel on every push (free plan): https://aidra-one.vercel.app
- [x] Expo account created (username MR_MORNINGSTAR); the app gets linked to it with an access token when cloud builds and push notifications start
- [ ] Phone app builds for iPhone (TestFlight) and Android (internal testing) — needs the Apple ($99) and Google ($25) accounts; until then, test on your own phone with the free Expo Go app
- [x] Database schema and first migration: users, devices, connected accounts, sync events, tasks, reminders, approvals, activity log, memory, writing style, AI usage
- [x] Neon database "aidra" created (free plan, US East) and the first migration applied: all 11 tables live
- [ ] Stored sign-in tokens encrypted (built with sign-in, 0.5)

**Done when:** a change pushed from your phone or laptop appears on the web preview within minutes, and the phone app installs on both platforms.

### 0.5 Sign-in and account

- [x] Sign-in built on our own server and database (Better Auth); Google tokens encrypted at rest
- [x] Google sign-in switched on (Google Cloud client created, keys in Vercel, live sign-in page shows "Continue with Google"); first real sign-in to be tested by you
- [x] Web: sign-in page; Today shows your name when signed in
- [x] Phone: sign in with Google built (opens the browser, returns to the app; session kept in the phone's secure storage); to test once Google sign-in is switched on
- [x] Live sync on the web: each device catches up, then listens; changes reach other devices within about 2 seconds
- [x] Approvals sync: handle a "Needs you" card on one device and it disappears on the others
- [x] Phone joins sync: registers itself, catches up, then checks every 2 seconds while open; approvals handled on the phone disappear everywhere
- [x] Phone You tab: profile, devices with quiet switch and remote sign-out, sign out, delete account
- [x] Devices list on the You page: this device marked; make a device quiet; sign out a lost device remotely
- [ ] Notifications reach every signed-in device (phone push through Expo, free; web push)
- [x] Download my data (JSON) and delete my account
- [x] Settings on the You page (web): time zone, sleep hours, the assistant's name; the first device sets the time zone automatically
- [x] Unused `connected_accounts` table and the test account removed (with your OK)
- [x] Main device ("headquarters"): you choose it on the You page (web or phone); until then Aidra picks your phone automatically. Phone-only actions (calls, alarms, texts from your number) will run there; every other device stays in sync
- [x] Create an account with email: full name, email, optional phone, password (typed twice); sign in with email on any device
- [x] Shorter Google sign-in: Aidra asks Google only to "choose an account" (Google's Allow screen appears the first time only), and calendar access is asked for in the same trip, so a new user is connected in one go
- [ ] Email verification and "forgot password" (needs an email sender with Aidra's own domain; domain costs about $10–$15 a year)

**Done when:** you sign in on your laptop and phone, and both show the same account.

### 0.6 Talk to Aidra

- [x] Type to Aidra on the web, with the reply appearing as it is written
- [x] Speak to Aidra on the web (Chrome, Edge, Safari), with a live transcript; sends when you stop speaking
- [x] "Read aloud": Aidra speaks its replies (browser voice for now)
- [x] Plan card: Aidra lists the steps and marks each done, needs you, or waiting for a connection
- [x] A conversation started on one device continues on the others (saved as sync changes)
- [x] AI brain wired in: Claude Sonnet 5.5, low effort, cached instructions, cost recorded per reply
- [x] Until an Anthropic key is added, the brain runs through Vercel's AI Gateway with its own key (created 18 Dec, expires mid-March 2027; renew before then). Check it at /api/brain
- [ ] Add a card in the Vercel dashboard (AI Gateway page) so Vercel's free Gateway credit switches on; the Gateway refuses until then ("To use free AI Gateway credit, add a credit card"), so Aidra gives demo replies (you)
- [x] Brains in shifts: Claude Sonnet 5.5 first, then backups from other companies (OpenAI GPT-5.6 Terra, Google Gemini 3.5 Flash, DeepSeek V4 Pro, Claude Haiku 5.5), then OpenRouter if its key is added. If one fails, the next takes over and finishes a cut-off reply; a failed brain rests 60 seconds, then the stronger one takes over again. No backup costs more than Sonnet 5.5. If all fail, demo reply
- [ ] OpenRouter key added in Vercel as `OPENROUTER_API_KEY` (optional extra shift; you create the key at openrouter.ai)
- [x] Settings: the assistant's name is used in replies
- [x] Phone: type to Aidra, plan cards, replies read aloud with the phone's voice; same conversation as your other devices
- [ ] Phone: speak to Aidra (needs a development build of the app)
- [ ] Aidra's own voices (4–6 to choose from) and your cloned voice (needs a voice provider; funding)
- [ ] Voice recognition so Aidra answers only your voice (needs a provider; funding)

**Done when:** you can ask Aidra something by voice and by text, on web and phone, and get a clear spoken answer.

**Tested:** brain shifts test against a fake AI service, 10 of 10 checks (Claude answers; Claude cut off halfway and the backup finished the same sentence; failed brain rests; all down gives a demo reply; OpenRouter covers the Gateway; status lists every shift and checks Claude's tool round trip). End-to-end API test, 25 of 25 checks passed (see `docs/TESTING.md`), including 20 simultaneous changes and a change reaching another device in 1.5 seconds; browser test: a card approved on one device disappeared on the other.

## Phase 1: MVP, "your day, handled"

The first version people use every day: calendar, inbox, reminders, calls and a daily brief, with trust built in. It ends with the first 10 users, then public launch.

### 1.1 Calendar

- [x] Connect Google Calendar: a "Connect Google Calendar" card on Today asks Google for calendar access (works for email accounts too)
- [x] Today timeline with your real events, in your time zone: next event highlighted, past events faded, Join button for video calls, all-day events
- [x] Spot clashes; Aidra proposes moving the event you organise to the free time closest to its planned time (once, as a "Needs you" card)
- [x] Add an event (web "Add to calendar"); private events are added at once, events with guests wait for your approval before invitations go out
- [x] Move and cancel events through the API with the same rule: anything that notifies other people waits for your OK
- [x] Find a time that suits several people (free/busy; says whose calendar Google won't show)
- [x] Every change is logged (with what's needed to undo it) and reaches your other devices, which refresh their timeline
- [x] Create, move and cancel events by text with Aidra: Aidra looks events up, then adds, moves or cancels them through the same rule (private changes happen, anything that notifies other people waits in "Needs you"). Voice uses the same path once phone voice input is built
- [x] Back-to-back meetings: Aidra suggests a short break (5 minutes, or 10 after a meeting of an hour or more) by ending a meeting you organise a little early, or starting the next one later; once, as a "Needs you" card
- [x] Protected focus blocks (first version): ask Aidra for focus time and it adds a private block marked "Protected by Aidra" on Today; when something clashes with it, Aidra proposes moving the other event
- [ ] Focus hours setting: Aidra keeps a set number of focus hours each week by itself (needs a design on the canvas first)
- [x] Phone: real calendar on the Today tab when signed in (same lines as the web, Join button for video calls, pull down to refresh, updates when another device changes the calendar); real "Needs you" cards you can approve; "Connect Google Calendar" card if not connected. Signed out, it shows the sample day
- [ ] Undo button in an Activity page

**Done when:** you run a full week of your real calendar through Aidra without opening Google Calendar.

**Tested:** 17 calendar-rule tests and 14 calendar-tool tests; calendar end-to-end test against a fake Google Calendar, 31 of 31 checks, including breaks, focus blocks and repeat requests (runs at any hour) (`apps/web/scripts/calendar-e2e.mjs`); asking Aidra to add, move and cancel events and add focus time, without doing the same change twice, 21 of 21 checks, against a fake AI that makes the real API's checks on tool rounds (`apps/web/scripts/assistant-calendar-e2e.mjs`); browser test of Today on web (signed in, 22 Dec): break and clash cards shown once each, focus block shown as protected and never trimmed, break approved; the phone Today tab signed in, in a phone-sized browser (web preview of the app), with the same cards, approval and focus block.

### 1.2 Inbox

- [ ] Connect Gmail (needs your step: add Gmail read access to the Google Cloud consent screen; then Aidra asks for it)
- [x] Groundwork, no screen yet (live since 22 December): read-only Gmail reader (recent inbox threads, one thread); nothing in the mailbox can be changed
- [x] Groundwork, no screen yet (live since 22 December): sorting rules: newsletters and no-reply mail go to Read later (unless its subject or preview looks urgent: security, payments, deadlines, travel changes), threads you wrote last to someone else go to Waiting on, due a chase after 3 days; Claude Haiku sorts the rest, with a safe fallback when its answer is unusable (urgent-looking machine mail to Act now, mail written to you to Reply); both your sign-in email and your Gmail address count as you; cost recorded per user
- [ ] Sort mail into Act now, Reply, Waiting on, Read later, on the Inbox screen (design on the canvas first)
- [x] Groundwork, no screen yet (live since 22 December): short summaries of long threads (4 or more messages, or a long read): 1 to 3 plain sentences and what's asked of you; every name, date and amount must be in the thread, or there's no summary; kept per thread, so an unchanged thread is never summarised twice; Claude Haiku, cost recorded. Needs Gmail access to run
- [ ] Thread summaries on the Inbox screen (design on the canvas first)
- [ ] Learn your writing style from your sent mail: greetings, sign-offs, favourite phrases, formality per person
- [ ] Learn from every edit you make to a draft
- [ ] "How I write as you" page you can read and correct
- [ ] Drafted replies; send now or schedule
- [ ] Catch-up: "This arrived last night while you were asleep. Reply, schedule a reply, or ignore?"
- [ ] Chase people who haven't replied

**Done when:** most drafts need only small edits before you send them.

**Tested:** 23 mail-rule tests; mail sorting end-to-end against a fake Gmail and a fake AI, 25 of 25 checks (`apps/web/scripts/gmail-e2e.mjs`), including a Gmail address different from the sign-in email, urgent mail in Gmail's Updates tab, bad and missing model answers, the AI being down, Gmail rate limits, and Gmail only ever being read. 9 summary tests; thread summaries end-to-end, 14 of 14 checks (`apps/web/scripts/summaries-e2e.mjs`), including invented names, bad answers, the AI being down, and never summarising an unchanged thread twice.

### 1.3 Tasks and reminders

- [x] Groundwork, no screen yet (live since 22 December): repeat rules (daily, every N days, weekdays, weekly on chosen days, every N weeks, monthly on a day or "the last Friday", yearly), with an end date or a number of times, in plain words ("every Monday at 9:00"); the time stays put across clock changes, and the 31st falls on the last day of shorter months
- [x] Groundwork, no screen yet (live since 22 December): reminder timing: quiet hours from your sleep and wake hours (a non-urgent reminder waits until you wake; an urgent one goes at once), snooze for 10 minutes, an hour or until morning (the coming wake-up), done (a repeating reminder moves to its next time; one missed for days catches up to its latest time); reminders API and the reminders table (migration 0005, new columns only)
- [ ] Reminders for you, as phone notifications (needs your Expo access token)
- [ ] Recurring tasks (every Monday, monthly), on the Tasks screen (design on the canvas first)
- [x] Groundwork, no screen yet (live since 22 December): promises you made in your sent mail (last 7 days) become suggested tasks, one "Needs you" card each ("Add a task: Send the deck to Ada by Friday 25 December?"), quoting your own words; due days worked out from when you sent it ("Friday" = the Friday after); no date when unclear; others' promises and quoted replies ignored; each email read by Claude Haiku once; approving adds the task. Needs Gmail access to run
- [ ] Promises found in your email become tasks, on the Tasks screen (design on the canvas first)
- [ ] Reminders to chosen people by email ("remind Ada and Femi, not the whole team")

**Done when:** nothing you promised slips through for two weeks of real use.

**Tested:** 21 task and reminder rule tests, including clock changes in London and New York, the 31st in February and 29 February; reminders end-to-end, 24 of 24 checks (`apps/web/scripts/reminders-e2e.mjs`), including quiet hours, urgent reminders, snooze, repeating reminders and other users' reminders. 16 promise rule tests; promises end-to-end against a fake Gmail and fake AI, 17 of 17 checks (`apps/web/scripts/promises-e2e.mjs`), including others' promises, quoted replies, invented quotes, bad AI answers and the AI being down.

### 1.4 Calls

- [ ] Call reminder notification; one tap opens the dialer with the number ready
- [ ] Context card on the call: last emails, notes, agenda
- [ ] Android option: dial straight away after the tap
- [ ] Call back later: pick a time; reminder 5 minutes before; one tap to call

**Done when:** a scheduled call reaches your dialer in one tap on both phones.

### 1.5 Morning brief and evening wrap-up

- [ ] Wake-up alarm that starts the morning brief
- [ ] Spoken and written brief: meetings, prep, urgent mail, money due
- [ ] Evening wrap-up: done, waiting on others, moved to tomorrow

**Done when:** the brief tells you everything you need in under two minutes.

### 1.6 Trust and control

- [ ] Autonomy levels for each kind of action, changeable in settings
- [ ] "Needs you" stack for approvals on Today
- [ ] Activity log with Undo where possible
- [ ] Face ID or PIN for sensitive actions
- [ ] "What I know about you" page you can read and edit

**Done when:** Aidra never sends or changes anything that its autonomy level says to ask about first.

### 1.7 Cost, speed and reliability

- [x] Route tasks by model: Claude Sonnet 5.5 for conversation, Claude Haiku 5.5 for sorting mail, finding promises and summaries (`packages/core/src/models.ts`)
- [x] Groundwork, no screen yet (live since 22 December): AI cost per user per day and per job, in each user's time zone, and a check for users whose last 30 days passed about $8 (the Personal plan target); internal, for your monitoring only; users see no limits
- [ ] Error alerts and uptime monitoring
- [ ] Replies start in under 2 seconds

**Done when:** AI costs for a typical user stay under about $8 a month, so the Personal plan makes a profit.

**Tested:** 5 cost tests (days in the user's time zone, the 30-day window's edges); the internal report checked against the local database (30 days at $0.15 = $4.50, under the target; a user at $9.75 flagged).

### 1.8 Beta with the first 10 users

- [ ] Privacy policy and terms live (outsourced lawyer review)
- [ ] Recruit 10 busy professionals, mostly US and UK; send the invite
- [ ] Install through TestFlight (iPhone) and Google Play testing (Android)
- [ ] 3–4 weeks of daily use, with a short feedback call each week
- [ ] Fix the top problems; confirm prices and plan limits
- [ ] Collect quotes for testimonials

**Done when:** at least 7 of the 10 still use Aidra daily in week 4.

### 1.9 Public launch

- [ ] Google security assessment passed (needed above 100 Gmail users)
- [ ] Penetration test done and its findings fixed
- [ ] Subscriptions: Stripe on web; App Store and Google Play billing in the apps
- [ ] App Store and Play listings, screenshots and launch video
- [ ] Landing website with sign-up
- [ ] Launch in the US and UK

**Done when:** anyone in the US or UK can find Aidra, subscribe and be set up in 3 minutes.

## Phase 2: "Talk to people for me"

Aidra starts messaging people for you, works with Outlook, and helps with money.

### 2.1 Messages

- [ ] Scheduled texts from an Aidra business number (Twilio), with US and UK sender registration
- [ ] WhatsApp Business messages with approved templates
- [ ] Choose exactly who gets each message: one person, chosen people or a group
- [ ] Pre-filled message that sends from your own number in one tap
- [ ] Replies come back into Aidra's inbox

**Done when:** "Text Ada and Femi at 9am Monday about the launch" arrives on time, only to them.

### 2.2 Outlook

- [ ] Connect Outlook mail and calendar (Microsoft)
- [ ] Every Phase 1 feature works the same on Outlook as on Gmail

**Done when:** an Outlook user can't tell the difference from a Gmail user.

### 2.3 Money

- [ ] Connect bank accounts read-only (Plaid in the US, TrueLayer in the UK and EU)
- [ ] Bills and due dates found automatically
- [ ] Cash-flow view: what comes in and goes out until next payday
- [ ] "Can I afford this?" check against bills and plans
- [ ] Transfer reminders that open your bank's app

**Done when:** Aidra correctly warns you before a plan would leave you short.

### 2.5 Missed calls and your own voice

- [ ] Personal Aidra phone number; unanswered calls forward to it
- [ ] Aidra takes the message, transcribes it and asks: "Call back now or later?"
- [ ] Your own voice: record about 2 minutes with consent checks; Aidra speaks to you in your voice
- [ ] Your cloned voice speaks only to you, never to other people

**Done when:** a call you miss at night is waiting in your morning brief with one-tap call-back.

### 2.4 Money safety

- [ ] Legal check of money features in the US and UK
- [ ] Security review of bank data handling
- [ ] Face ID or PIN on every money screen

**Done when:** the lawyer and the security reviewer both sign off.

## Phase 3: "Book it"

Aidra books travel and reservations within your rules, and always asks before paying.

### 3.1 Travel profile

- [ ] Saved preferences: seat, airlines, hotel chains, budget limits, loyalty numbers, passport details (encrypted)
- [ ] Aidra learns from past bookings found in your email

**Done when:** Aidra fills a booking form with no questions you've already answered.

### 3.2 Flights

- [ ] Search and compare flights (Duffel)
- [ ] Three best options shown with prices; you tap to approve
- [ ] Booking, ticket email and calendar entry made automatically

**Done when:** "Book me a morning flight to London on the 20th, aisle seat" ends in a real ticket after one tap.

### 3.3 Hotels, trains and restaurants

- [ ] Choose and sign up with a hotel partner
- [ ] Trains (UK and Europe partner)
- [ ] Restaurant reservations

**Done when:** a full trip (flight, hotel, train, dinner) books from one request.

### 3.4 Itinerary and changes

- [ ] One itinerary per trip, on phone and desktop
- [ ] Alerts for delays, gate changes and cancellations
- [ ] Rebooking options offered when plans change

**Done when:** a delayed flight triggers an alert and new options within minutes.

### 3.5 Paying safely

- [ ] Saved cards through a payment partner; we never store card numbers
- [ ] Every payment needs face ID or PIN
- [ ] Receipts filed automatically

**Done when:** no booking is ever paid without your confirmation.

## Phase 4: Teams

One business shares Aidra across its people.

### 4.1 Team accounts

- [ ] Team plan with per-seat billing
- [ ] Admin: invite and remove people, set what Aidra may do for each

### 4.2 Delegation

- [ ] Give tasks to team members through Aidra; Aidra chases them
- [ ] Team view: who is doing what, what is late
- [ ] Shared calendars and meeting scheduling across the team

**Done when:** a 10-person team runs its weekly work through Aidra.

## Phase 5: New markets

After the US and UK work well, Aidra goes global.

### 5.1 Canada, Australia, Ireland and the rest of the English-speaking world

- [ ] Local prices and time zones; local phone numbers for texts

### 5.2 Europe and Asia

- [ ] More languages for Aidra's voice and text
- [ ] EU data hosting and GDPR checks
- [ ] Local bank and travel partners

### 5.3 Africa, including Nigeria

- [ ] Naira pricing (₦5,000–₦8,000 Personal, ₦15,000–₦25,000 Executive)
- [ ] Payments through Paystack or Flutterwave
- [ ] Bank data through Mono
- [ ] Nigeria data protection (NDPA) compliance
- [ ] WhatsApp-first messaging, since most people there message on WhatsApp

**Done when:** a user in each new market can subscribe in local currency and use every feature that their local partners support.
