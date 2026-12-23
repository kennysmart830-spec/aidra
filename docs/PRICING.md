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
`scripts/pricing.py` picks, for each plan, region and web or app, the lowest friendly price (x.99, or a round ₦500)
that keeps **$5.50** on every channel (the $5 floor plus a $0.50 buffer, so an exchange-rate move doesn't drop a
price below $5), using the worst fee on that channel and an allowance for refunds and disputes. More than $5 is
fine; less is never allowed. A price the owner has already decided is kept, as long as it keeps $5 (US Personal
on the web, $24.99, decided 17 December). The web is cheaper than the phone apps because Apple and Google take 15%.

| Plan | US (web / app) | UK, VAT included | EU, VAT included | Nigeria, VAT included |
| --- | --- | --- | --- | --- |
| Personal | $24.99 / $25.99 | £22.99 / £24.99 | €28.99 / €30.99 | ₦38,000 / ₦42,500 |
| Executive | $55.99 / $60.99 | £53.99 / £57.99 | €68.99 / €72.99 | ₦90,000 / ₦100,500 |
| Team member | $15.99 / $16.99 | £15.99 / £16.99 | €19.99 / €20.99 | ₦25,000 / ₦28,000 |
| Team lead | $42.99 / $46.99 | £41.99 / £44.99 | €52.99 / €55.99 | ₦69,000 / ₦77,000 |
| Top-up ($5 of AI) | $11.99 / $12.99 | £11.99 / £12.99 | €14.99 / €15.99 | ₦19,000 / ₦21,000 |
| Nigeria Personal | — | — | — | ₦16,000 / ₦18,000 |

The plan contents are unchanged: Personal (AI budget $14, about 700–1,400 requests, 60 voice minutes, mail and
calendar, briefs), Executive (AI budget $28, your own voice for 60 minutes, a phone number with 60 call minutes,
100 texts, 100 WhatsApp messages, money guard, travel), Team member (AI budget $7.50, 30 voice minutes, team
inbox, follow-ups), Team lead (AI budget $30, 120 voice minutes, delegation, the end-of-day report, company
view), a $5 top-up, and Nigeria Personal (AI budget $2.50, about 125–250 requests, 30 voice minutes). Free stays
free (AI budget $0.20, about 10–20 requests; a free user costs us up to $0.40 a month). Enterprise is priced per
company from its usage + 30%.

A team needs at least 1 lead and 2 members. A 10-person US company on the web: 1 lead + 9 members = $186.90 a
month, at least $59.70 profit at full use.

US Personal on the web stays at **$24.99**, as decided on 17 December ($7.03 profit at full use; $6.07 in the apps
at $25.99). The lowest web price that would still keep $5 is $22.99; whether to use it is the owner's choice, and
the script never changes a decided price. Executive in the apps comes to $60.99, just above the $40–$60 range
decided earlier; the owner decides whether to keep it or trim Executive's allowance.

## Payment fees: the worst case on each channel

| Channel | Worst fee used | Why it's the worst case | Source, checked |
| --- | --- | --- | --- |
| Web, Stripe (US account) | 6.6% + $0.30 | 2.9% + 30c, + 1.5% for an international card, + 1% when the currency is converted, + 0.7% Stripe Billing (subscriptions), + 0.5% Stripe Tax (where Aidra is registered to collect tax) | stripe.com/pricing and support.stripe.com "Understanding Stripe Tax pricing", checked 23 Dec 2026 |
| Web, Paystack (Nigeria) | 4.5% + ₦100 | American Express; other international cards are 3.9% + ₦100 (no cap); Nigerian cards 1.5% + ₦100, capped at ₦2,000 | support.paystack.com, international transactions, checked 23 Dec 2026 |
| Google Play | 15% | Auto-renewing subscriptions are 15% from day one | RevenueCat "App store fees", checked 23 Dec 2026 (Google's own page not read) |
| Apple | 15% | The App Store Small Business Program (under $1M proceeds a year; free to join). Without it, Apple takes 30% in a subscriber's first year, and the tables show that the prices would then fall below $5: **Aidra must join the program before launch**, and if Aidra passes $1M a year, app prices must be redone | developer.apple.com Small Business Program and RevenueCat, checked 23 Dec 2026 |

Refunds and card disputes: an allowance of 1% of the price without VAT, on every channel (Stripe charges $15 per
dispute; at a 0.5% dispute rate on a $25 plan that is about 0.8%). An estimate until Aidra has its own rates.

## Tax

- **US**: prices exclude sales tax; it's added at checkout and passed on, so it doesn't touch the profit.
- **UK** (20% VAT), **EU** (priced at 27%, the highest standard rate, Hungary, so one EU price is safe in every
  member state) and **Nigeria** (7.5% VAT on digital services): prices include VAT, so the money that is ours is the
  price less VAT. Apple and Google take their cut from the price without VAT and pay out net of tax; Stripe and
  Paystack charge on the full amount paid. All of this is in the tables. Confirm the VAT handling with an
  accountant before launch.
- **Exchange rates are unchecked** (£1 = $1.25, €1 = $1.05, $1 = ₦1,550): update them before setting local prices,
  and rerun the script whenever a rate moves by more than 5%. The $0.50 buffer covers smaller moves: the lowest
  profit in the tables is $5.51.

## Plan by plan, channel by channel

Generated by `python3 scripts/pricing.py --markdown` (US$ per user per month at full use).

### Personal: costs at full use $15.76 a month

| Region | Channel | Price | In US$ | VAT | Worst fee + refunds | Costs | Profit at full use |
| --- | --- | --- | --- | --- | --- | --- | --- |
| US | Web (Stripe) | $24.99 (your price; lowest that keeps $5: $22.99) | $24.99 | $0.00 | $2.20 | $15.76 | **$7.03** |
| US | Google Play | $25.99 | $25.99 | $0.00 | $4.16 | $15.76 | **$6.07** |
| US | Apple (15% program) | $25.99 | $25.99 | $0.00 | $4.16 | $15.76 | **$6.07** |
| US | Apple at 30% (not in the program) | $25.99 | $25.99 | $0.00 | $8.06 | $15.76 | **$2.17** (below $5) |
| UK | Web (Stripe) | £22.99 | $28.74 | $4.79 | $2.44 | $15.76 | **$5.75** |
| UK | Google Play | £24.99 | $31.24 | $5.21 | $4.17 | $15.76 | **$6.11** |
| UK | Apple (15% program) | £24.99 | $31.24 | $5.21 | $4.17 | $15.76 | **$6.11** |
| UK | Apple at 30% (not in the program) | £24.99 | $31.24 | $5.21 | $8.07 | $15.76 | **$2.20** (below $5) |
| EU | Web (Stripe) | €28.99 | $30.44 | $6.47 | $2.55 | $15.76 | **$5.66** |
| EU | Google Play | €30.99 | $32.54 | $6.92 | $4.10 | $15.76 | **$5.76** |
| EU | Apple (15% program) | €30.99 | $32.54 | $6.92 | $4.10 | $15.76 | **$5.76** |
| EU | Apple at 30% (not in the program) | €30.99 | $32.54 | $6.92 | $7.94 | $15.76 | **$1.92** (below $5) |
| NG | Web (Paystack) | ₦38,000 | $24.52 | $1.71 | $1.40 | $15.76 | **$5.65** |
| NG | Google Play | ₦42,500 | $27.42 | $1.91 | $4.08 | $15.76 | **$5.67** |
| NG | Apple (15% program) | ₦42,500 | $27.42 | $1.91 | $4.08 | $15.76 | **$5.67** |
| NG | Apple at 30% (not in the program) | ₦42,500 | $27.42 | $1.91 | $7.91 | $15.76 | **$1.84** (below $5) |

### Executive: costs at full use $45.15 a month

| Region | Channel | Price | In US$ | VAT | Worst fee + refunds | Costs | Profit at full use |
| --- | --- | --- | --- | --- | --- | --- | --- |
| US | Web (Stripe) | $55.99 | $55.99 | $0.00 | $4.56 | $45.15 | **$6.28** |
| US | Google Play | $60.99 | $60.99 | $0.00 | $9.76 | $45.15 | **$6.08** |
| US | Apple (15% program) | $60.99 | $60.99 | $0.00 | $9.76 | $45.15 | **$6.08** |
| US | Apple at 30% (not in the program) | $60.99 | $60.99 | $0.00 | $18.91 | $45.15 | **$-3.07** (below $5) |
| UK | Web (Stripe) | £53.99 | $67.49 | $11.25 | $5.32 | $45.15 | **$5.77** |
| UK | Google Play | £57.99 | $72.49 | $12.08 | $9.66 | $45.15 | **$5.59** |
| UK | Apple (15% program) | £57.99 | $72.49 | $12.08 | $9.66 | $45.15 | **$5.59** |
| UK | Apple at 30% (not in the program) | £57.99 | $72.49 | $12.08 | $18.73 | $45.15 | **$-3.47** (below $5) |
| EU | Web (Stripe) | €68.99 | $72.44 | $15.40 | $5.65 | $45.15 | **$6.24** |
| EU | Google Play | €72.99 | $76.64 | $16.29 | $9.66 | $45.15 | **$5.54** |
| EU | Apple (15% program) | €72.99 | $76.64 | $16.29 | $9.66 | $45.15 | **$5.54** |
| EU | Apple at 30% (not in the program) | €72.99 | $76.64 | $16.29 | $18.71 | $45.15 | **$-3.51** (below $5) |
| NG | Web (Paystack) | ₦90,000 | $58.06 | $4.05 | $3.22 | $45.15 | **$5.65** |
| NG | Google Play | ₦100,500 | $64.84 | $4.52 | $9.65 | $45.15 | **$5.51** |
| NG | Apple (15% program) | ₦100,500 | $64.84 | $4.52 | $9.65 | $45.15 | **$5.51** |
| NG | Apple at 30% (not in the program) | ₦100,500 | $64.84 | $4.52 | $18.70 | $45.15 | **$-3.53** (below $5) |

### Team member: costs at full use $8.53 a month

| Region | Channel | Price | In US$ | VAT | Worst fee + refunds | Costs | Profit at full use |
| --- | --- | --- | --- | --- | --- | --- | --- |
| US | Web (Stripe) | $15.99 | $15.99 | $0.00 | $1.52 | $8.53 | **$5.94** |
| US | Google Play | $16.99 | $16.99 | $0.00 | $2.72 | $8.53 | **$5.74** |
| US | Apple (15% program) | $16.99 | $16.99 | $0.00 | $2.72 | $8.53 | **$5.74** |
| US | Apple at 30% (not in the program) | $16.99 | $16.99 | $0.00 | $5.27 | $8.53 | **$3.19** (below $5) |
| UK | Web (Stripe) | £15.99 | $19.99 | $3.33 | $1.79 | $8.53 | **$6.34** |
| UK | Google Play | £16.99 | $21.24 | $3.54 | $2.83 | $8.53 | **$6.34** |
| UK | Apple (15% program) | £16.99 | $21.24 | $3.54 | $2.83 | $8.53 | **$6.34** |
| UK | Apple at 30% (not in the program) | £16.99 | $21.24 | $3.54 | $5.49 | $8.53 | **$3.68** (below $5) |
| EU | Web (Stripe) | €19.99 | $20.99 | $4.46 | $1.85 | $8.53 | **$6.15** |
| EU | Google Play | €20.99 | $22.04 | $4.69 | $2.78 | $8.53 | **$6.05** |
| EU | Apple (15% program) | €20.99 | $22.04 | $4.69 | $2.78 | $8.53 | **$6.05** |
| EU | Apple at 30% (not in the program) | €20.99 | $22.04 | $4.69 | $5.38 | $8.53 | **$3.44** (below $5) |
| NG | Web (Paystack) | ₦25,000 | $16.13 | $1.13 | $0.94 | $8.53 | **$5.53** |
| NG | Google Play | ₦28,000 | $18.06 | $1.26 | $2.69 | $8.53 | **$5.59** |
| NG | Apple (15% program) | ₦28,000 | $18.06 | $1.26 | $2.69 | $8.53 | **$5.59** |
| NG | Apple at 30% (not in the program) | ₦28,000 | $18.06 | $1.26 | $5.21 | $8.53 | **$3.06** (below $5) |

### Team lead: costs at full use $33.22 a month

| Region | Channel | Price | In US$ | VAT | Worst fee + refunds | Costs | Profit at full use |
| --- | --- | --- | --- | --- | --- | --- | --- |
| US | Web (Stripe) | $42.99 | $42.99 | $0.00 | $3.57 | $33.22 | **$6.20** |
| US | Google Play | $46.99 | $46.99 | $0.00 | $7.52 | $33.22 | **$6.25** |
| US | Apple (15% program) | $46.99 | $46.99 | $0.00 | $7.52 | $33.22 | **$6.25** |
| US | Apple at 30% (not in the program) | $46.99 | $46.99 | $0.00 | $14.57 | $33.22 | **$-0.80** (below $5) |
| UK | Web (Stripe) | £41.99 | $52.49 | $8.75 | $4.20 | $33.22 | **$6.32** |
| UK | Google Play | £44.99 | $56.24 | $9.37 | $7.50 | $33.22 | **$6.15** |
| UK | Apple (15% program) | £44.99 | $56.24 | $9.37 | $7.50 | $33.22 | **$6.15** |
| UK | Apple at 30% (not in the program) | £44.99 | $56.24 | $9.37 | $14.53 | $33.22 | **$-0.88** (below $5) |
| EU | Web (Stripe) | €52.99 | $55.64 | $11.83 | $4.41 | $33.22 | **$6.18** |
| EU | Google Play | €55.99 | $58.79 | $12.50 | $7.41 | $33.22 | **$5.66** |
| EU | Apple (15% program) | €55.99 | $58.79 | $12.50 | $7.41 | $33.22 | **$5.66** |
| EU | Apple at 30% (not in the program) | €55.99 | $58.79 | $12.50 | $14.35 | $33.22 | **$-1.28** (below $5) |
| NG | Web (Paystack) | ₦69,000 | $44.52 | $3.11 | $2.48 | $33.22 | **$5.71** |
| NG | Google Play | ₦77,000 | $49.68 | $3.47 | $7.39 | $33.22 | **$5.60** |
| NG | Apple (15% program) | ₦77,000 | $49.68 | $3.47 | $7.39 | $33.22 | **$5.60** |
| NG | Apple at 30% (not in the program) | ₦77,000 | $49.68 | $3.47 | $14.33 | $33.22 | **$-1.33** (below $5) |

### Top-up ($5 of AI): costs at full use $5.00 a month

| Region | Channel | Price | In US$ | VAT | Worst fee + refunds | Costs | Profit at full use |
| --- | --- | --- | --- | --- | --- | --- | --- |
| US | Web (Stripe) | $11.99 | $11.99 | $0.00 | $1.21 | $5.00 | **$5.78** |
| US | Google Play | $12.99 | $12.99 | $0.00 | $2.08 | $5.00 | **$5.91** |
| US | Apple (15% program) | $12.99 | $12.99 | $0.00 | $2.08 | $5.00 | **$5.91** |
| US | Apple at 30% (not in the program) | $12.99 | $12.99 | $0.00 | $4.03 | $5.00 | **$3.96** (below $5) |
| UK | Web (Stripe) | £11.99 | $14.99 | $2.50 | $1.41 | $5.00 | **$6.08** |
| UK | Google Play | £12.99 | $16.24 | $2.71 | $2.17 | $5.00 | **$6.37** |
| UK | Apple (15% program) | £12.99 | $16.24 | $2.71 | $2.17 | $5.00 | **$6.37** |
| UK | Apple at 30% (not in the program) | £12.99 | $16.24 | $2.71 | $4.19 | $5.00 | **$4.34** (below $5) |
| EU | Web (Stripe) | €14.99 | $15.74 | $3.35 | $1.46 | $5.00 | **$5.93** |
| EU | Google Play | €15.99 | $16.79 | $3.57 | $2.12 | $5.00 | **$6.10** |
| EU | Apple (15% program) | €15.99 | $16.79 | $3.57 | $2.12 | $5.00 | **$6.10** |
| EU | Apple at 30% (not in the program) | €15.99 | $16.79 | $3.57 | $4.10 | $5.00 | **$4.12** (below $5) |
| NG | Web (Paystack) | ₦19,000 | $12.26 | $0.86 | $0.73 | $5.00 | **$5.67** |
| NG | Google Play | ₦21,000 | $13.55 | $0.95 | $2.02 | $5.00 | **$5.59** |
| NG | Apple (15% program) | ₦21,000 | $13.55 | $0.95 | $2.02 | $5.00 | **$5.59** |
| NG | Apple at 30% (not in the program) | ₦21,000 | $13.55 | $0.95 | $3.91 | $5.00 | **$3.70** (below $5) |

### Nigeria Personal: costs at full use $3.43 a month

| Region | Channel | Price | In US$ | VAT | Worst fee + refunds | Costs | Profit at full use |
| --- | --- | --- | --- | --- | --- | --- | --- |
| NG | Web (Paystack) | ₦16,000 | $10.32 | $0.72 | $0.63 | $3.43 | **$5.55** |
| NG | Google Play | ₦18,000 | $11.61 | $0.81 | $1.73 | $3.43 | **$5.64** |
| NG | Apple (15% program) | ₦18,000 | $11.61 | $0.81 | $1.73 | $3.43 | **$5.64** |
| NG | Apple at 30% (not in the program) | ₦18,000 | $11.61 | $0.81 | $3.35 | $3.43 | **$4.02** (below $5) |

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
2. US Personal on the web stays $24.99 as you decided; $22.99 is the lowest that would still keep $5. Lower it,
   or keep it.
3. Executive in the apps: $60.99, just above your $40–$60 range. Keep it, or trim Executive's allowance.
4. Nigeria: Nigeria Personal at ₦16,000 on the web is the lowest that keeps $5.50; a ₦6,500 Starter plan can't
   keep $5 (it would bring in about $4.19 before any cost). Offer it below the rule, or not.
5. Earlier we decided "no visible usage limits". This replaces it with a clear allowance (a meter and an
   estimate in requests), as you asked. Confirm.
