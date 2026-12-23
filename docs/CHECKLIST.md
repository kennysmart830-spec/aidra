# Aidra build checklist

We work through one part at a time, in order, and tick each item only when it works on web and phone. Each part ends with a "Done when" test; we don't start the next part until it passes.

**How to read this:** items marked **Built** are built and waiting for your review; tick them yourself once you have checked them. Ticked items without "Built" are planning, or steps you did.

**Needs money:** items marked with a price, plus the Anthropic API (pay as you use; Aidra runs in demo mode until it is connected), voice and phone-number providers, and the security reviews. Everything else is built now on free plans.

This file mirrors the "Build checklist" tab of the [live plan](https://claude.ai/artifact/BAFgfCzG9YfKgZAsNHwZZV). Keep both up to date.

**Status, 22 December 2026 (evening):** pull requests #1 to #5 are live on https://aidra-one.vercel.app. The next batch (free AI brains with real chatbot tools, the Inbox, Tasks and Activity screens, the phone layout, dark mode, 24-hour sign-in) is built and goes live once Claude Duet's review comes back clean. The chatbot needs a Gemini or OpenRouter key (or the Gateway card) to stop giving demo replies; Gmail features wait for Gmail access on the Google consent screen; phone notifications wait for an Expo access token.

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
- [x] Your 12 approved ideas placed in phases; "Aidra for companies" written up as Phase 2 (22 December)
- [ ] Decide: 8 new ideas from Claude (numbers 13 to 20 in PLAN.md)
- [ ] Decide: prices and allowances that keep $5 profit per user at full use after VAT and the worst payment fee on every channel (PRICING.md)
- [ ] Join Apple's App Store Small Business Program before launch (15% instead of 30%; without it app prices fall below $5)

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
- [ ] Microsoft app registration for Outlook (ready for Phase 3)

**Done when:** every account exists and every key is stored in the hosting settings, never in the code.

### 0.2 Brand

- [ ] **Built** · Logo designed: a single-storey a with a brass dot that reads "ai" (Aidra and AI); wordmark with the brass dot over the i; see /brand
- [ ] **Built** · Site icon, phone app icon, Android icon layers and splash screen made from the logo
- [ ] **Built** · Sign-in page redesigned around the logo (web and phone)
- [ ] Professional brand designer polish before launch (optional, outsourced)
- [x] Colour and font choices confirmed by you ("the design is already okay")
- [ ] Aidra's default voice picked from 3 samples; 4–6 voices for users to choose from

**Done when:** the icon looks right on a real iPhone and Android home screen.

### 0.3 Screens on the design canvas

- [ ] **Built** · Style guide: colours, fonts, buttons, cards
- [ ] **Built** · Welcome and sign-in
- [ ] Set-up: connect Google or Microsoft, five quick questions, pick Aidra's voice
- [ ] **Built** · Today (home), with the "Needs you" stack
- [ ] **Built** · Talk to Aidra: listening, transcript, plan card
- [ ] **Built** · Inbox, Tasks, Activity and dark mode: screens built straight from your request and shown on the canvas ("Built screens" board) for your approval
- [ ] You (settings and memory) and set-up screens on the canvas
- [ ] Desktop web layout for each screen (Today done)
- [ ] You review and approve every screen before we build it

**Done when:** you can look at each screen on the canvas and say "yes, build that".

### 0.4 Code foundation

- [ ] **Built** · One repository holding the web app (Next.js), the phone app (Expo) and shared code
- [ ] **Built** · Shared rules in `@aidra/core`: autonomy levels, model routing and cost, device sync, catch-up (14 tests)
- [ ] **Built** · Web app: Today page built from the canvas design (sample data, clearly labelled)
- [ ] **Built** · Phone app: Today, Talk to Aidra, tab bar with the centre mic (sample data)
- [ ] Automatic checks on every push: type errors, tests, builds (added; confirm the first run passes on GitHub)
- [ ] **Built** · Web app deploys to Vercel on every push (free plan): https://aidra-one.vercel.app
- [x] Expo account created (username MR_MORNINGSTAR); the app gets linked to it with an access token when cloud builds and push notifications start
- [ ] Phone app builds for iPhone (TestFlight) and Android (internal testing) — needs the Apple ($99) and Google ($25) accounts; until then, test on your own phone with the free Expo Go app
- [ ] **Built** · Database schema and first migration: users, devices, connected accounts, sync events, tasks, reminders, approvals, activity log, memory, writing style, AI usage
- [ ] **Built** · Neon database "aidra" created (free plan, US East) and the first migration applied: all 11 tables live
- [ ] Stored sign-in tokens encrypted (built with sign-in, 0.5)

**Done when:** a change pushed from your phone or laptop appears on the web preview within minutes, and the phone app installs on both platforms.

### 0.5 Sign-in and account

- [ ] **Built** · Sign-in built on our own server and database (Better Auth); Google tokens encrypted at rest
- [ ] **Built** · Google sign-in switched on (Google Cloud client created, keys in Vercel, live sign-in page shows "Continue with Google"); first real sign-in to be tested by you
- [ ] **Built** · Web: sign-in page; Today shows your name when signed in
- [ ] **Built** · Phone: sign in with Google built (opens the browser, returns to the app; session kept in the phone's secure storage); to test once Google sign-in is switched on
- [ ] **Built** · Live sync on the web: each device catches up, then listens; changes reach other devices within about 2 seconds
- [ ] **Built** · Approvals sync: handle a "Needs you" card on one device and it disappears on the others
- [ ] **Built** · Phone joins sync: registers itself, catches up, then checks every 2 seconds while open; approvals handled on the phone disappear everywhere
- [ ] **Built** · Phone You tab: profile, devices with quiet switch and remote sign-out, sign out, delete account
- [ ] **Built** · Devices list on the You page: this device marked; make a device quiet; sign out a lost device remotely
- [ ] Notifications reach every signed-in device (phone push through Expo, free; web push)
- [ ] **Built** · Download my data (JSON) and delete my account
- [ ] **Built** · Sign in again after 24 hours away (web and phone); each use within the day keeps you signed in
- [ ] **Built** · Light and dark mode: opens in your device's setting; a sun/moon button switches it and each device remembers; every text colour meets the AA contrast standard in both
- [ ] **Built** · Settings on the You page (web): time zone, sleep hours, the assistant's name; the first device sets the time zone automatically
- [ ] **Built** · Unused `connected_accounts` table and the test account removed (with your OK)
- [ ] **Built** · Main device ("headquarters"): you choose it on the You page (web or phone); until then Aidra picks your phone automatically. Phone-only actions (calls, alarms, texts from your number) will run there; every other device stays in sync
- [ ] **Built** · Create an account with email: full name, email, optional phone, password (typed twice); sign in with email on any device
- [ ] **Built** · Shorter Google sign-in: Aidra asks Google only to "choose an account" (Google's Allow screen appears the first time only), and calendar access is asked for in the same trip, so a new user is connected in one go
- [ ] Email verification and "forgot password" (needs an email sender with Aidra's own domain; domain costs about $10–$15 a year)

**Done when:** you sign in on your laptop and phone, and both show the same account.

### 0.6 Talk to Aidra

- [ ] **Built** · Type to Aidra on the web, with the reply appearing as it is written
- [ ] **Built** · Speak to Aidra on the web (Chrome, Edge, Safari), with a live transcript; sends when you stop speaking
- [ ] **Built** · "Read aloud": Aidra speaks its replies (browser voice for now)
- [ ] **Built** · Plan card: Aidra lists the steps and marks each done, needs you, or waiting for a connection
- [ ] **Built** · A conversation started on one device continues on the others (saved as sync changes)
- [ ] **Built** · AI brain wired in: Claude Sonnet 5.5, low effort, cached instructions, cost recorded per reply
- [ ] **Built** · Until an Anthropic key is added, the brain runs through Vercel's AI Gateway with its own key (created 18 Dec, expires mid-March 2027; renew before then). Check it at /api/brain
- [ ] Add a card in the Vercel dashboard (AI Gateway page) so Vercel's free Gateway credit switches on; the Gateway refuses until then ("To use free AI Gateway credit, add a credit card"), so Aidra gives demo replies (you)
- [ ] **Built** · Brains in shifts: Claude Sonnet 5.5 first, then backups from other companies (OpenAI GPT-5.6 Terra, Google Gemini 3.5 Flash, DeepSeek V4 Pro, Claude Haiku 5.5), then OpenRouter if its key is added. If one fails, the next takes over and finishes a cut-off reply; a failed brain rests 60 seconds, then the stronger one takes over again. No backup costs more than Sonnet 5.5. If all fail, demo reply
- [ ] **Built** · Free brains in rotation: Google Gemini (6 models) and OpenRouter's free models (6), tried one after another; a model that fails is skipped (a day if it doesn't exist on the account; OpenRouter rests until its free daily allowance resets)
- [ ] **Built** · Privacy: AI services that may train on what they're sent (Gemini free tier, OpenRouter free models) never see your email or calendar, not even earlier replies about them; when they're connected, the sign-in and You pages say so plainly
- [ ] **Built** · The chatbot really does things on every brain: sets reminders (one-off or repeating), adds and finishes tasks, snoozes, reads your sorted inbox, sums up long threads, finds promises; calendar changes as before; email and event text is treated as information, never as instructions
- [ ] **Built** · Phone layout: tab bar at the bottom (Today, Inbox, Tasks, Activity, You); the chat box and mic are fixed just above it on every page, no scrolling; the conversation opens over the page
- [ ] Gemini key added in Vercel as `GEMINI_API_KEY`, and OpenRouter key as `OPENROUTER_API_KEY` (you)
- [ ] Decide: Claude via the Gateway card, Gemini with billing, or free keys with honest wording (you)
- [ ] **Built** · Settings: the assistant's name is used in replies
- [ ] **Built** · Phone: type to Aidra, plan cards, replies read aloud with the phone's voice; same conversation as your other devices
- [ ] Phone: speak to Aidra (needs a development build of the app)
- [ ] Aidra's own voices (4–6 to choose from) and your cloned voice (needs a voice provider; funding)
- [ ] Voice recognition so Aidra answers only your voice (needs a provider; funding)

**Done when:** you can ask Aidra something by voice and by text, on web and phone, and get a clear spoken answer.

**Tested:** brain shifts against a fake AI service, 10 of 10 checks; the chatbot on Gemini and OpenRouter with real tools, 27 of 27 checks (rotation, day-long rests, OpenRouter's daily cap, privacy, Gemini's thought signatures); end-to-end API test, 28 of 28 checks, including 20 simultaneous changes and a change reaching another device in 1.5 seconds.

## Phase 1: MVP, "your day, handled"

The first version people use every day: calendar, inbox, reminders, calls and a daily brief, with trust built in. It ends with the first 10 users, then public launch.

### 1.1 Calendar

- [ ] **Built** · Connect Google Calendar: a "Connect Google Calendar" card on Today asks Google for calendar access (works for email accounts too)
- [ ] **Built** · Today timeline with your real events, in your time zone: next event highlighted, past events faded, Join button for video calls, all-day events
- [ ] **Built** · Spot clashes; Aidra proposes moving the event you organise to the free time closest to its planned time (once, as a "Needs you" card)
- [ ] **Built** · Add an event (web "Add to calendar"); private events are added at once, events with guests wait for your approval before invitations go out
- [ ] **Built** · Move and cancel events through the API with the same rule: anything that notifies other people waits for your OK
- [ ] **Built** · Find a time that suits several people (free/busy; says whose calendar Google won't show)
- [ ] **Built** · Every change is logged (with what's needed to undo it) and reaches your other devices, which refresh their timeline
- [ ] **Built** · Create, move and cancel events by text with Aidra: Aidra looks events up, then adds, moves or cancels them through the same rule (private changes happen, anything that notifies other people waits in "Needs you"). Voice uses the same path once phone voice input is built
- [ ] **Built** · Back-to-back meetings: Aidra suggests a short break (5 minutes, or 10 after a meeting of an hour or more) by ending a meeting you organise a little early, or starting the next one later; once, as a "Needs you" card
- [ ] **Built** · Protected focus blocks (first version): ask Aidra for focus time and it adds a private block marked "Protected by Aidra" on Today; when something clashes with it, Aidra proposes moving the other event
- [ ] Focus hours setting: Aidra keeps a set number of focus hours each week by itself (needs a design on the canvas first)
- [ ] **Built** · Phone: real calendar on the Today tab when signed in (same lines as the web, Join button for video calls, pull down to refresh, updates when another device changes the calendar); real "Needs you" cards you can approve; "Connect Google Calendar" card if not connected. Signed out, it shows the sample day
- [ ] Undo button in the Activity page, for 24 hours after each action (idea 5)
- [ ] Energy-aware calendar: learns your best hours and keeps meetings out of them (idea 6)

**Done when:** you run a full week of your real calendar through Aidra without opening Google Calendar.

**Tested:** 17 calendar-rule tests and 14 calendar-tool tests; calendar end-to-end test against a fake Google Calendar, 31 of 31 checks, including breaks, focus blocks and repeat requests (runs at any hour) (`apps/web/scripts/calendar-e2e.mjs`); asking Aidra to add, move and cancel events and add focus time, without doing the same change twice, 21 of 21 checks, against a fake AI that makes the real API's checks on tool rounds (`apps/web/scripts/assistant-calendar-e2e.mjs`); browser test of Today on web (signed in, 22 Dec): break and clash cards shown once each, focus block shown as protected and never trimmed, break approved; the phone Today tab signed in, in a phone-sized browser (web preview of the app), with the same cards, approval and focus block.

### 1.2 Inbox

- [ ] **Built** · "Connect Gmail" button on the Inbox page (read-only)
- [ ] Gmail read access added to the Google Cloud consent screen, so the button works for you (you)
- [ ] **Built** · Read-only Gmail reader (recent inbox threads, one thread); nothing in the mailbox can be changed
- [ ] **Built** · Sorting rules: newsletters and no-reply mail go to Read later (unless its subject or preview looks urgent: security, payments, deadlines, travel changes), threads you wrote last to someone else go to Waiting on, due a chase after 3 days; Claude Haiku sorts the rest, with a safe fallback when its answer is unusable (urgent-looking machine mail to Act now, mail written to you to Reply); both your sign-in email and your Gmail address count as you; cost recorded per user
- [ ] **Built** · Inbox screen: mail sorted into Act now, Reply, Waiting on, Read later, each with its reason; "Time to follow up" marks
- [ ] **Built** · Short summaries of long threads (4 or more messages, or a long read): 1 to 3 plain sentences and what's asked of you; every name, date and amount must be in the thread, or there's no summary; kept per thread, so an unchanged thread is never summarised twice; Claude Haiku, cost recorded. Needs Gmail access to run
- [ ] **Built** · "Sum up" on each thread on the Inbox screen
- [ ] Learn your writing style from your sent mail: greetings, sign-offs, favourite phrases, formality per person
- [ ] Learn from every edit you make to a draft
- [ ] "How I write as you" page you can read and correct
- [ ] Drafted replies; send now or schedule
- [ ] Writing check before sending: "This has a mistake; here's a corrected version. Send it, or your original?"
- [ ] Catch-up: "This arrived last night while you were asleep. Reply, schedule a reply, or ignore?"
- [ ] Chase people who haven't replied

**Done when:** most drafts need only small edits before you send them.

**Tested:** 23 mail-rule tests; mail sorting end-to-end against a fake Gmail and a fake AI, 25 of 25 checks (`apps/web/scripts/gmail-e2e.mjs`), including a Gmail address different from the sign-in email, urgent mail in Gmail's Updates tab, bad and missing model answers, the AI being down, Gmail rate limits, and Gmail only ever being read. 9 summary tests; thread summaries end-to-end, 14 of 14 checks (`apps/web/scripts/summaries-e2e.mjs`), including invented names, bad answers, the AI being down, and never summarising an unchanged thread twice.

### 1.3 Tasks and reminders

- [ ] **Built** · Repeat rules (daily, every N days, weekdays, weekly on chosen days, every N weeks, monthly on a day or "the last Friday", yearly), with an end date or a number of times, in plain words ("every Monday at 9:00"); the time stays put across clock changes, and the 31st falls on the last day of shorter months
- [ ] **Built** · Reminder timing: quiet hours from your sleep and wake hours (a non-urgent reminder waits until you wake; an urgent one goes at once), snooze for 10 minutes, an hour or until morning (the coming wake-up), done (a repeating reminder moves to its next time; one missed for days catches up to its latest time); reminders API and the reminders table (migration 0005, new columns only)
- [ ] Reminders for you, as phone notifications (needs your Expo access token)
- [ ] "Shall I set an alarm too?" after a reminder is set (phone alarm on your main device)
- [ ] **Built** · Tasks screen: add reminders (once, every day, every weekday, every week, every month; urgent), snooze, done; add and finish tasks; changes from other devices or from Aidra appear by themselves
- [ ] **Built** · Promises you made in your sent mail (last 7 days) become suggested tasks, one "Needs you" card each ("Add a task: Send the deck to Ada by Friday 25 December?"), quoting your own words; due days worked out from when you sent it ("Friday" = the Friday after); no date when unclear; others' promises and quoted replies ignored; each email read by Claude Haiku once; approving adds the task. Needs Gmail access to run
- [ ] **Built** · "Find promises in sent mail" on the Inbox screen; each promise waits in Needs you to become a task
- [ ] Reminders to chosen people by email ("remind Ada and Femi, not the whole team")
- [ ] **Built** · Close the loop, on request ("what am I waiting on?", "what do I owe people?"): promises you made in email (with due days) and threads where you're waiting on someone (who, how long since their last message, time to chase); Aidra offers to draft the chase (idea 1)
- [ ] Close the loop by itself: chase reminders without being asked, and sending the chase (needs email sending)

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
- [ ] **Built** · Pre-meeting brief on request ("prepare me for my next meeting"): the meeting, who is coming, recent emails with each of them, your open tasks and Needs you cards that mention them; only AI services that don't train on data see it (idea 2)
- [ ] Pre-meeting brief sent by itself 10 minutes before each meeting (needs phone notifications: your Expo access token)
- [ ] **Built** · "While you were away" catch-up on request ("catch me up", 1 hour to a week): new mail by group, what Aidra did, reminders that went off, Needs you, overdue tasks; AI services that may train get none of your mail or calendar, and nothing made from them, only a count (idea 3)
- [ ] Catch-up offered by itself when you come back, and read aloud in Aidra's voice
- [ ] Walk-and-talk: a hands-free voice conversation (idea 8)
- [ ] **Built** · Weekly time audit, on request ("where did my week go?"): meeting hours (overlaps counted once), focus hours, solo blocks, back-to-back meetings, the busiest day, meeting time outside working hours (09:00–18:00 until Settings has working hours); three findings and one change (idea 18)

**Done when:** the brief tells you everything you need in under two minutes.

### 1.6 Trust and control

- [ ] Autonomy levels for each kind of action, changeable in settings
- [ ] Trust dial per person and per action; Aidra suggests raising it after 10 correct approvals (idea 4)
- [ ] **Built** · "Needs you" stack for approvals on Today (web and phone)
- [ ] **Built** · Activity page: everything Aidra did, and what you approved or declined in Needs you
- [ ] Undo on the Activity page for 24 hours (idea 5)
- [ ] **Built** · Decision search, on request ("why did we decline the Lagos offer?"): what you approved, declined or let expire, and what Aidra did, best match first (idea 9)
- [ ] Decision reasons: Aidra asks "why?" in one tap when you decide, so the search can answer it
- [ ] Face ID or PIN for sensitive actions
- [ ] "What I know about you" page you can read and edit

**Done when:** Aidra never sends or changes anything that its autonomy level says to ask about first.

### 1.7 Cost, speed and reliability

- [ ] **Built** · Route tasks by model: Claude Sonnet 5.5 for conversation, Claude Haiku 5.5 for sorting mail, finding promises and summaries (`packages/core/src/models.ts`)
- [ ] **Built** · AI cost per user per day and per job, in each user's time zone, and a check for users whose last 30 days passed about $8 (the Personal plan target); internal, for your monitoring only
- [ ] Monthly AI budget per plan: each request reserves its ceiling (about $0.10) before it starts and settles to its real cost after, so requests at the same time from several devices can't pass the budget, and a request stops taking tool steps at its reservation minus room for one capped answer round, so it finishes inside what it reserved (tested with requests at once, and with a request whose tool steps would run past its reservation: its recorded cost stays at or below it); usage meter and top-ups (see PRICING.md). The profit figures hold only once this is built
- [ ] **Built** · Smart routing: Claude Haiku 5.5 for simple requests (set a reminder, add a task, what's next), Claude Sonnet 5.5 for writing, planning, other people, the calendar, confirmations and long or multi-part requests; cost recorded per model; `AIDRA_SMART_ROUTING=off` turns it off (Haiku gets only the reminder and task tools and hands anything else to Sonnet)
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

## Phase 2: Aidra for companies, "the brain behind the company"

The owner's priority (idea 10). A company takes a Team plan; every employee joins its Aidra. Most of it runs on
free plans (in-app notifications and email); texts and WhatsApp come in Phase 3. Designs on the canvas first.

### 2.1 Team accounts

- [ ] Company account: the lead creates it; invite people by link or email; people can also sign up under the company
- [ ] Roles: lead (boss), manager, member; a member's own Aidra stays private from the company
- [ ] Team plan billing per seat (lead and member seats; see PRICING.md)

### 2.2 Delegation

- [ ] The lead delegates by voice or text: "Tell Tunde and Ella to prepare the Q1 report by 8pm, then send it to Ada to finish; no one else"
- [ ] Aidra turns it into tasks with owners, deadline, order (Tunde and Ella, then Ada) and who may see them; the lead approves before it goes out
- [ ] Staff get it in their Aidra app, marked "From your boss", with clear steps, the deadline and how to hand in the work
- [ ] Voice notes in, tasks out (idea 16)
- [ ] Meeting to tasks: Aidra proposes who does what from a meeting's notes (idea 14)

### 2.3 Follow-up and proof of done

- [ ] Follow-ups on a schedule ("Your boss needs this by the end of the day"), polite, then firmer, then the lead is told
- [ ] Proof of done: file, link or photo; Aidra checks it matches the ask, then passes the next step on (to Ada)
- [ ] Staff can ask for more time or ask a question; the lead decides in one tap

### 2.4 The lead's view

- [ ] End-of-day report to read or listen to: who finished what, what's late, who couldn't be reached, what's flagged, with the work attached
- [ ] Company view: work in progress and late work by person; reports staff sent
- [ ] Fair workload insights: on-time rate and open tasks per person, as support, never surveillance (idea 17)
- [ ] Company playbook: Aidra answers staff questions from how the company does things (idea 15)
- [ ] What Aidra knows about the company, readable and editable by the lead
- [ ] Later: revenue and reports from connected tools (sheets, accounting, Paystack or Stripe)

**Done when:** a 10-person team runs its weekly work through Aidra, and the lead gets every answer from the end-of-day report without a single chasing call.

## Phase 3: "Talk to people for me"

Aidra messages people for you on every channel you connect, and works with Outlook.

### 3.1 Messages

- [ ] Scheduled texts from an Aidra business number (Twilio), with US and UK sender registration
- [ ] WhatsApp Business messages with approved templates
- [ ] Choose exactly who gets each message: one person, chosen people or a group
- [ ] Pre-filled message that sends from your own number in one tap
- [ ] Replies come back into Aidra's inbox
- [ ] Telegram, and replying for you on WhatsApp, Gmail and Telegram within your approval rules
- [ ] Relationship keeper: birthdays, people you haven't spoken to in 90 days, a warm note in your voice (idea 7)
- [ ] Aidra-to-Aidra scheduling between two Aidra users (idea 13)

**Done when:** "Text Ada and Femi at 9am Monday about the launch" arrives on time, only to them.

### 3.2 Outlook

- [ ] Connect Outlook mail and calendar (Microsoft)
- [ ] Every Phase 1 feature works the same on Outlook as on Gmail

**Done when:** an Outlook user can't tell the difference from a Gmail user.

### 3.3 Missed calls and your own voice

- [ ] Personal Aidra phone number; unanswered calls forward to it
- [ ] Aidra takes the message, transcribes it and asks: "Call back now or later?"
- [ ] Your own voice: record about 2 minutes with consent checks; Aidra speaks to you in your voice
- [ ] Your cloned voice speaks only to you, never to other people

**Done when:** a call you miss at night is waiting in your morning brief with one-tap call-back.

## Phase 4: Money

Read-only first, with legal and security checks before anything touches money.

### 4.1 Bank data and cash flow

- [ ] Connect bank accounts read-only (Plaid in the US, TrueLayer in the UK and EU)
- [ ] Bills and due dates found automatically
- [ ] Cash-flow view: what comes in and goes out until next payday
- [ ] "Can I afford this?" check against bills and plans
- [ ] Transfer reminders that open your bank's app

**Done when:** Aidra correctly warns you before a plan would leave you short.

### 4.2 Money safety

- [ ] Legal check of money features in the US and UK
- [ ] Security review of bank data handling
- [ ] Face ID or PIN on every money screen

**Done when:** the lawyer and the security reviewer both sign off.

### 4.3 Money guard (idea 11)

- [ ] Unusual charges, renewals coming up and invoices due, found in your email and bank data
- [ ] Always asks before anything is paid

## Phase 5: "Book it"

Aidra books travel and reservations within your rules, and always asks before paying.

### 5.1 Travel profile

- [ ] Saved preferences: seat, airlines, hotel chains, budget limits, loyalty numbers, passport details (encrypted)
- [ ] Aidra learns from past bookings found in your email

**Done when:** Aidra fills a booking form with no questions you've already answered.

### 5.2 Flights

- [ ] Search and compare flights (Duffel)
- [ ] Three best options shown with prices; you tap to approve
- [ ] Booking, ticket email and calendar entry made automatically

**Done when:** "Book me a morning flight to London on the 20th, aisle seat" ends in a real ticket after one tap.

### 5.3 Hotels, trains and restaurants

- [ ] Choose and sign up with a hotel partner
- [ ] Trains (UK and Europe partner)
- [ ] Restaurant reservations

**Done when:** a full trip (flight, hotel, train, dinner) books from one request.

### 5.4 Itinerary and changes

- [ ] One itinerary per trip, on phone and desktop
- [ ] Alerts for delays, gate changes and cancellations
- [ ] Rebooking options offered when plans change

**Done when:** a delayed flight triggers an alert and new options within minutes.

### 5.5 Paying safely

- [ ] Saved cards through a payment partner; we never store card numbers
- [ ] Every payment needs face ID or PIN
- [ ] Receipts filed automatically

**Done when:** no booking is ever paid without your confirmation.

## Phase 6: New markets

After the US and UK work well, Aidra goes global.

### 6.1 Canada, Australia, Ireland and the rest of the English-speaking world

- [ ] Local prices and time zones; local phone numbers for texts

### 6.2 Europe and Asia

- [ ] More languages for Aidra's voice and text, including Pidgin, Yoruba, Igbo, Hausa, Swahili and French (idea 19)
- [ ] EU data hosting and GDPR checks
- [ ] Local bank and travel partners

### 6.3 Africa, including Nigeria

- [ ] Naira pricing (Nigeria Personal ₦16,000 on the web, ₦18,000 in the apps, keeps $5 with a $0.50 buffer; see PRICING.md)
- [ ] Payments through Paystack or Flutterwave
- [ ] Bank data through Mono
- [ ] Nigeria data protection (NDPA) compliance
- [ ] WhatsApp-first messaging, since most people there message on WhatsApp
- [ ] Low-data mode: works on weak networks; actions queue and send when the connection returns (idea 20)

**Done when:** a user in each new market can subscribe in local currency and use every feature that their local partners support.
