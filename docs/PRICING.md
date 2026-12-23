# Aidra pricing: profit on every subscriber, even at full use

Owner's rule (22 December 2026, clarified 23 December): prices as affordable as possible, but every paid user
must leave Aidra at least **$5 profit a month, even if they use everything their plan allows, after AI cost, VAT
and every payment fee** (Stripe, Paystack, Google Play, Apple). So each plan has a clear monthly allowance, shown in
the app with a usage meter, and each price is set from the worst case on its channel, not the average.

**Until the AI budget is enforced in the code (checklist 1.7), the profit figures below are targets, not
guarantees.**

The numbers come from `scripts/pricing.py` (`python3 scripts/pricing.py` checks every plan on every channel;
`--markdown` prints the tables below). It assumes the user spends the whole AI budget and uses all of their voice,
calls and messages; most users never do. Each rate is marked checked (with source and date) or unchecked; check
them every quarter and before launch, and rerun.

## How the allowance works: a monthly AI budget

AI cost per request varies a lot: a quick "remind me at 9" costs a fraction of a cent, while a long chat with
several tool steps can cost 8–10 cents. A request count alone can't guarantee profit, so each plan has a
**monthly AI budget** (in dollars, inside the app). Every request's real cost is already recorded (`ai_usage`).
Each request reserves its ceiling (about $0.10) before it starts and settles to its real cost when it ends,
so a plan's AI cost can never pass its budget, even with several devices at once (to build: checklist 1.7).
Background work (mail sorting, summaries, briefs, team follow-ups) comes out of the same budget.

Users never see dollars. They see a usage meter ("62% used; resets 1 February") and the estimate shown below
("about 700–1,400 requests"), based on a typical request costing $0.01–$0.02 (Claude Sonnet 5.5 with cached
instructions and a tool step or two). When the meter is full, Aidra says so plainly and offers a top-up; it
never silently gets worse. Reminders, tasks and the calendar keep working without AI.

## The prices

The owner's rule (clarified 23 December): prices as affordable as possible, but **every plan keeps at least $5
profit per user per month even when the user uses the whole plan, after AI cost and after every payment fee**.
`scripts/pricing.py` picks, for each plan, region and channel, the lowest friendly price (x.99, or a round ₦500)
that keeps the $5, using the worst fee on that channel. More than $5 is fine; less is never allowed. The web is
cheaper than the phone apps because Apple and Google take 15%.

| Plan | US (web / app) | UK, VAT included | EU, VAT included | Nigeria, VAT included |
| --- | --- | --- | --- | --- |
| Personal | $22.99 / $24.99 | £21.99 / £23.99 | €27.99 / €29.99 | ₦36,500 / ₦41,000 |
| Executive | $53.99 / $59.99 | £51.99 / £56.99 | €65.99 / €71.99 | ₦88,000 / ₦98,500 |
| Team member | $14.99 / $15.99 | £14.99 / £15.99 | €17.99 / €19.99 | ₦24,000 / ₦27,000 |
| Team lead | $40.99 / $44.99 | £39.99 / £43.99 | €50.99 / €54.99 | ₦67,500 / ₦75,000 |
| Top-up ($5 of AI) | $10.99 / $11.99 | £10.99 / £11.99 | €13.99 / €14.99 | ₦18,000 / ₦20,000 |
| Nigeria Personal | — | — | — | ₦15,000 / ₦17,000 |

The plan contents are unchanged: Personal (AI budget $14, about 700–1,400 requests, 60 voice minutes, mail and
calendar, briefs), Executive (AI budget $28, your own voice for 60 minutes, a phone number with 60 call minutes,
100 texts, 100 WhatsApp messages, money guard, travel), Team member (AI budget $7.50, 30 voice minutes, team
inbox, follow-ups), Team lead (AI budget $30, 120 voice minutes, delegation, the end-of-day report, company
view), a $5 top-up, and Nigeria Personal (AI budget $2.50, about 125–250 requests, 30 voice minutes). Free stays
free (AI budget $0.20, about 10–20 requests; a free user costs us up to $0.40 a month). Enterprise is priced per
company from its usage + 30%.

A team needs at least 1 lead and 2 members. A 10-person US company on the web: 1 lead + 9 members = $175.90 a
month, at least $53.41 profit at full use.

US Personal on the web comes out at $22.99, below the $24.99 decided on 17 December; $24.99 stays possible (more
profit), and the choice is yours.

## Payment fees: the worst case on each channel

| Channel | Worst fee used | Why it's the worst case | Source, checked |
| --- | --- | --- | --- |
| Web, Stripe (US account) | 5.4% + $0.30 | 2.9% + 30c, + 1.5% for an international card, + 1% when the currency is converted | stripe.com/payments/pricing, checked 23 Dec 2026 |
| Web, Paystack (Nigeria) | 4.5% + ₦100 | American Express; other international cards are 3.9% + ₦100 (no cap); Nigerian cards 1.5% + ₦100, capped at ₦2,000 | support.paystack.com, international transactions, checked 23 Dec 2026 |
| Google Play | 15% | Auto-renewing subscriptions are 15% from day one | RevenueCat "App store fees", checked 23 Dec 2026 (Google's own page not read) |
| Apple | 15% | The App Store Small Business Program (under $1M proceeds a year; free to join). Without it, Apple takes 30% in a subscriber's first year, and the tables show that the prices would then fall below $5: **Aidra must join the program before launch**, and if Aidra passes $1M a year, app prices must be redone | developer.apple.com Small Business Program and RevenueCat, checked 23 Dec 2026 |

## Tax

- **US**: prices exclude sales tax; it's added at checkout and passed on, so it doesn't touch the profit.
- **UK** (20% VAT), **EU** (priced at 27%, the highest standard rate, Hungary, so one EU price is safe in every
  member state) and **Nigeria** (7.5% VAT on digital services): prices include VAT, so the money that is ours is the
  price less VAT. Apple and Google take their cut from the price without VAT and pay out net of tax; Stripe and
  Paystack charge on the full amount paid. All of this is in the tables. Confirm the VAT handling with an
  accountant before launch.
- **Exchange rates are unchecked** (£1 = $1.25, €1 = $1.05, $1 = ₦1,550): update them before setting local prices,
  and rerun the script whenever a rate moves by more than 5%.

## Plan by plan, channel by channel

Generated by `python3 scripts/pricing.py --markdown` (US$ per user per month at full use).

### Personal: costs at full use $15.76 a month

| Region | Channel | Price | In US$ | VAT | Worst fee | Costs | Profit at full use |
| --- | --- | --- | --- | --- | --- | --- | --- |
| US | Web (Stripe) | $22.99 | $22.99 | $0.00 | $1.54 | $15.76 | **$5.69** |
| US | Google Play | $24.99 | $24.99 | $0.00 | $3.75 | $15.76 | **$5.48** |
| US | Apple (15% program) | $24.99 | $24.99 | $0.00 | $3.75 | $15.76 | **$5.48** |
| US | Apple at 30% (not in the program) | $24.99 | $24.99 | $0.00 | $7.50 | $15.76 | **$1.73** (below $5) |
| UK | Web (Stripe) | £21.99 | $27.49 | $4.58 | $1.78 | $15.76 | **$5.36** |
| UK | Google Play | £23.99 | $29.99 | $5.00 | $3.75 | $15.76 | **$5.48** |
| UK | Apple (15% program) | £23.99 | $29.99 | $5.00 | $3.75 | $15.76 | **$5.48** |
| UK | Apple at 30% (not in the program) | £23.99 | $29.99 | $5.00 | $7.50 | $15.76 | **$1.73** (below $5) |
| EU | Web (Stripe) | €27.99 | $29.39 | $6.25 | $1.89 | $15.76 | **$5.49** |
| EU | Google Play | €29.99 | $31.49 | $6.69 | $3.72 | $15.76 | **$5.32** |
| EU | Apple (15% program) | €29.99 | $31.49 | $6.69 | $3.72 | $15.76 | **$5.32** |
| EU | Apple at 30% (not in the program) | €29.99 | $31.49 | $6.69 | $7.44 | $15.76 | **$1.60** (below $5) |
| NG | Web (Paystack) | ₦36,500 | $23.55 | $1.64 | $1.12 | $15.76 | **$5.02** |
| NG | Google Play | ₦41,000 | $26.45 | $1.85 | $3.69 | $15.76 | **$5.16** |
| NG | Apple (15% program) | ₦41,000 | $26.45 | $1.85 | $3.69 | $15.76 | **$5.16** |
| NG | Apple at 30% (not in the program) | ₦41,000 | $26.45 | $1.85 | $7.38 | $15.76 | **$1.46** (below $5) |

### Executive: costs at full use $45.15 a month

| Region | Channel | Price | In US$ | VAT | Worst fee | Costs | Profit at full use |
| --- | --- | --- | --- | --- | --- | --- | --- |
| US | Web (Stripe) | $53.99 | $53.99 | $0.00 | $3.22 | $45.15 | **$5.62** |
| US | Google Play | $59.99 | $59.99 | $0.00 | $9.00 | $45.15 | **$5.84** |
| US | Apple (15% program) | $59.99 | $59.99 | $0.00 | $9.00 | $45.15 | **$5.84** |
| US | Apple at 30% (not in the program) | $59.99 | $59.99 | $0.00 | $18.00 | $45.15 | **$-3.16** (below $5) |
| UK | Web (Stripe) | £51.99 | $64.99 | $10.83 | $3.81 | $45.15 | **$5.20** |
| UK | Google Play | £56.99 | $71.24 | $11.87 | $8.90 | $45.15 | **$5.31** |
| UK | Apple (15% program) | £56.99 | $71.24 | $11.87 | $8.90 | $45.15 | **$5.31** |
| UK | Apple at 30% (not in the program) | £56.99 | $71.24 | $11.87 | $17.81 | $45.15 | **$-3.59** (below $5) |
| EU | Web (Stripe) | €65.99 | $69.29 | $14.73 | $4.04 | $45.15 | **$5.37** |
| EU | Google Play | €71.99 | $75.59 | $16.07 | $8.93 | $45.15 | **$5.44** |
| EU | Apple (15% program) | €71.99 | $75.59 | $16.07 | $8.93 | $45.15 | **$5.44** |
| EU | Apple at 30% (not in the program) | €71.99 | $75.59 | $16.07 | $17.86 | $45.15 | **$-3.49** (below $5) |
| NG | Web (Paystack) | ₦88,000 | $56.77 | $3.96 | $2.62 | $45.15 | **$5.04** |
| NG | Google Play | ₦98,500 | $63.55 | $4.43 | $8.87 | $45.15 | **$5.10** |
| NG | Apple (15% program) | ₦98,500 | $63.55 | $4.43 | $8.87 | $45.15 | **$5.10** |
| NG | Apple at 30% (not in the program) | ₦98,500 | $63.55 | $4.43 | $17.73 | $45.15 | **$-3.77** (below $5) |

### Team member: costs at full use $8.53 a month

| Region | Channel | Price | In US$ | VAT | Worst fee | Costs | Profit at full use |
| --- | --- | --- | --- | --- | --- | --- | --- |
| US | Web (Stripe) | $14.99 | $14.99 | $0.00 | $1.11 | $8.53 | **$5.35** |
| US | Google Play | $15.99 | $15.99 | $0.00 | $2.40 | $8.53 | **$5.06** |
| US | Apple (15% program) | $15.99 | $15.99 | $0.00 | $2.40 | $8.53 | **$5.06** |
| US | Apple at 30% (not in the program) | $15.99 | $15.99 | $0.00 | $4.80 | $8.53 | **$2.66** (below $5) |
| UK | Web (Stripe) | £14.99 | $18.74 | $3.12 | $1.31 | $8.53 | **$5.77** |
| UK | Google Play | £15.99 | $19.99 | $3.33 | $2.50 | $8.53 | **$5.63** |
| UK | Apple (15% program) | £15.99 | $19.99 | $3.33 | $2.50 | $8.53 | **$5.63** |
| UK | Apple at 30% (not in the program) | £15.99 | $19.99 | $3.33 | $5.00 | $8.53 | **$3.13** (below $5) |
| EU | Web (Stripe) | €17.99 | $18.89 | $4.02 | $1.32 | $8.53 | **$5.02** |
| EU | Google Play | €19.99 | $20.99 | $4.46 | $2.48 | $8.53 | **$5.52** |
| EU | Apple (15% program) | €19.99 | $20.99 | $4.46 | $2.48 | $8.53 | **$5.52** |
| EU | Apple at 30% (not in the program) | €19.99 | $20.99 | $4.46 | $4.96 | $8.53 | **$3.04** (below $5) |
| NG | Web (Paystack) | ₦24,000 | $15.48 | $1.08 | $0.76 | $8.53 | **$5.11** |
| NG | Google Play | ₦27,000 | $17.42 | $1.22 | $2.43 | $8.53 | **$5.24** |
| NG | Apple (15% program) | ₦27,000 | $17.42 | $1.22 | $2.43 | $8.53 | **$5.24** |
| NG | Apple at 30% (not in the program) | ₦27,000 | $17.42 | $1.22 | $4.86 | $8.53 | **$2.81** (below $5) |

### Team lead: costs at full use $33.22 a month

| Region | Channel | Price | In US$ | VAT | Worst fee | Costs | Profit at full use |
| --- | --- | --- | --- | --- | --- | --- | --- |
| US | Web (Stripe) | $40.99 | $40.99 | $0.00 | $2.51 | $33.22 | **$5.26** |
| US | Google Play | $44.99 | $44.99 | $0.00 | $6.75 | $33.22 | **$5.02** |
| US | Apple (15% program) | $44.99 | $44.99 | $0.00 | $6.75 | $33.22 | **$5.02** |
| US | Apple at 30% (not in the program) | $44.99 | $44.99 | $0.00 | $13.50 | $33.22 | **$-1.73** (below $5) |
| UK | Web (Stripe) | £39.99 | $49.99 | $8.33 | $3.00 | $33.22 | **$5.44** |
| UK | Google Play | £43.99 | $54.99 | $9.16 | $6.87 | $33.22 | **$5.73** |
| UK | Apple (15% program) | £43.99 | $54.99 | $9.16 | $6.87 | $33.22 | **$5.73** |
| UK | Apple at 30% (not in the program) | £43.99 | $54.99 | $9.16 | $13.75 | $33.22 | **$-1.14** (below $5) |
| EU | Web (Stripe) | €50.99 | $53.54 | $11.38 | $3.19 | $33.22 | **$5.75** |
| EU | Google Play | €54.99 | $57.74 | $12.28 | $6.82 | $33.22 | **$5.42** |
| EU | Apple (15% program) | €54.99 | $57.74 | $12.28 | $6.82 | $33.22 | **$5.42** |
| EU | Apple at 30% (not in the program) | €54.99 | $57.74 | $12.28 | $13.64 | $33.22 | **$-1.40** (below $5) |
| NG | Web (Paystack) | ₦67,500 | $43.55 | $3.04 | $2.02 | $33.22 | **$5.27** |
| NG | Google Play | ₦75,000 | $48.39 | $3.38 | $6.75 | $33.22 | **$5.04** |
| NG | Apple (15% program) | ₦75,000 | $48.39 | $3.38 | $6.75 | $33.22 | **$5.04** |
| NG | Apple at 30% (not in the program) | ₦75,000 | $48.39 | $3.38 | $13.50 | $33.22 | **$-1.71** (below $5) |

### Top-up ($5 of AI): costs at full use $5.00 a month

| Region | Channel | Price | In US$ | VAT | Worst fee | Costs | Profit at full use |
| --- | --- | --- | --- | --- | --- | --- | --- |
| US | Web (Stripe) | $10.99 | $10.99 | $0.00 | $0.89 | $5.00 | **$5.10** |
| US | Google Play | $11.99 | $11.99 | $0.00 | $1.80 | $5.00 | **$5.19** |
| US | Apple (15% program) | $11.99 | $11.99 | $0.00 | $1.80 | $5.00 | **$5.19** |
| US | Apple at 30% (not in the program) | $11.99 | $11.99 | $0.00 | $3.60 | $5.00 | **$3.39** (below $5) |
| UK | Web (Stripe) | £10.99 | $13.74 | $2.29 | $1.04 | $5.00 | **$5.41** |
| UK | Google Play | £11.99 | $14.99 | $2.50 | $1.87 | $5.00 | **$5.62** |
| UK | Apple (15% program) | £11.99 | $14.99 | $2.50 | $1.87 | $5.00 | **$5.62** |
| UK | Apple at 30% (not in the program) | £11.99 | $14.99 | $2.50 | $3.75 | $5.00 | **$3.74** (below $5) |
| EU | Web (Stripe) | €13.99 | $14.69 | $3.12 | $1.09 | $5.00 | **$5.47** |
| EU | Google Play | €14.99 | $15.74 | $3.35 | $1.86 | $5.00 | **$5.53** |
| EU | Apple (15% program) | €14.99 | $15.74 | $3.35 | $1.86 | $5.00 | **$5.53** |
| EU | Apple at 30% (not in the program) | €14.99 | $15.74 | $3.35 | $3.72 | $5.00 | **$3.68** (below $5) |
| NG | Web (Paystack) | ₦18,000 | $11.61 | $0.81 | $0.59 | $5.00 | **$5.22** |
| NG | Google Play | ₦20,000 | $12.90 | $0.90 | $1.80 | $5.00 | **$5.20** |
| NG | Apple (15% program) | ₦20,000 | $12.90 | $0.90 | $1.80 | $5.00 | **$5.20** |
| NG | Apple at 30% (not in the program) | ₦20,000 | $12.90 | $0.90 | $3.60 | $5.00 | **$3.40** (below $5) |

### Nigeria Personal: costs at full use $3.43 a month

| Region | Channel | Price | In US$ | VAT | Worst fee | Costs | Profit at full use |
| --- | --- | --- | --- | --- | --- | --- | --- |
| NG | Web (Paystack) | ₦15,000 | $9.68 | $0.68 | $0.50 | $3.43 | **$5.07** |
| NG | Google Play | ₦17,000 | $10.97 | $0.77 | $1.53 | $3.43 | **$5.24** |
| NG | Apple (15% program) | ₦17,000 | $10.97 | $0.77 | $1.53 | $3.43 | **$5.24** |
| NG | Apple at 30% (not in the program) | ₦17,000 | $10.97 | $0.77 | $3.06 | $3.43 | **$3.71** (below $5) |

## Unchecked costs

The voice, phone number, call, text and WhatsApp unit costs in `scripts/pricing.py` are estimates; check each
provider's current price before launch and rerun the script.

## How we keep it true

- **Join Apple's App Store Small Business Program** before launch (free); without it, app prices fall below $5.
- The AI budget is enforced in the code (to build: checklist 1.7). **Until it is, the profit figures above are
  targets, not guarantees.** How it must work: before a request starts, Aidra reserves an estimated cost for it
  (a request's ceiling, about $0.10) against the month's budget; when it finishes, the reservation is replaced by
  the real recorded cost. A request starts only if the reservation fits. Requests running at the same time (two
  devices) each hold their own reservation, so together they can't pass the budget. The final answer costs money
  too, so a request stops taking tool steps once its cost so far reaches its reservation **minus room for one
  answer round** (the input so far plus a capped answer, at most 1,000 output tokens), then answers with what it
  has. So every request finishes inside what it reserved, last round included. Tested with requests at once, and
  with a request whose tool steps would run past its reservation (its recorded cost must stay at or below it).
- A usage meter on the You page ("62% used; resets 1 February").
- Cost per user is already recorded (`ai_usage`), and users near their plan's cost limit are flagged.
- Smart routing: the fast model for simple requests (set a reminder, what's next), the advanced model for
  writing, planning and anything with several steps. This stretches the same budget over many more requests.
- Not counted above, and paid from the profit: support, marketing, company costs. The $5 is the floor at full
  use; the expected profit per average user is much higher (an average Personal user is likely to cost $4–$7).

## Decisions for the owner

1. These prices and allowances (or changes; the script shows the lowest price that keeps $5 for any change).
2. US Personal on the web: $22.99 (the lowest that keeps $5) or $24.99 as decided on 17 December.
3. Nigeria: Nigeria Personal at ₦15,000 on the web is the lowest that keeps $5; a ₦6,500 Starter plan can't
   (it would bring in about $4.19 before any cost). Offer it below the rule, or not.
4. Earlier we decided "no visible usage limits". This replaces it with a clear allowance (a meter and an
   estimate in requests), as you asked. Confirm.
