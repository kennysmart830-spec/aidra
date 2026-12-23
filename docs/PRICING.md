# Aidra pricing: profit on every subscriber, even at full use

Owner's rule (22 December 2026): every paid user must leave Aidra at least **$5 profit a month, even if they use
everything their plan allows**. So each plan has a clear monthly allowance, shown in the app with a usage meter,
and the price is set from the worst case, not the average.

The numbers come from `scripts/pricing.py` (run `python3 scripts/pricing.py`). It assumes the user spends the
whole AI budget and uses all of their voice, calls and messages. Most users never reach it. Unit costs are
approximate list prices for December 2026; check them every quarter and rerun.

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

## The plans

| Plan | Price (web) | Price in the phone apps | Monthly allowance | Cost if fully used | Profit at full use |
| --- | --- | --- | --- | --- | --- |
| Free | $0 | $0 | AI budget $0.20 (about 10–20 requests), reminders, tasks, one calendar | $0.40 | (a free user costs us up to $0.40) |
| Personal | $24.99 | $27.99 | AI budget $14 (about 700–1,400 requests), 60 minutes of voice, Gmail or Outlook, calendar, briefs, unlimited reminders and tasks | $16.78 | **$8.21** (app: $8.03) |
| Executive | $59 | $69.99 | AI budget $28 (about 1,400–2,800 requests), 60 minutes in your own cloned voice, an Aidra phone number with 60 call minutes, 100 texts, 100 WhatsApp messages, money guard, travel booking | $47.16 | **$11.84** (app: $14.34) |
| Team member | $15 a seat | $17.99 | AI budget $7.50 (about 375–750 requests), 30 minutes of voice, the team inbox, reminders and follow-ups | $9.27 | **$5.73** (app: $6.76) |
| Team lead | $45 a seat | $52.99 | AI budget $30 (about 1,500–3,000 requests), 120 minutes of voice, delegation, the end-of-day team report, company view | $34.82 | **$10.18** (app: $11.82) |
| Enterprise | from 50 seats, priced per company | | own data region, single sign-on, admin controls, custom budgets | priced on their usage + 30% | at least 30% |

Phone-app prices are higher because Apple and Google take 15%. On the web we pay the card processor
(Stripe, 2.9% + 30c), already counted above.

A team needs at least 1 lead and 2 members (3 seats). A 10-person company: 1 lead + 9 members = $180 a month
on the web, at least $61.75 profit even if everyone uses everything.

**Top-ups**: an extra $5 of AI budget (about 250–500 requests) for $10.99; card fee $0.62, so at least $5.37
profit. Aidra asks before every top-up; it never charges by itself.

## Nigeria and other lower-price markets

AI costs the same in dollars everywhere, so a cheaper local price means a smaller budget:

| Plan | Price | Allowance | Cost if fully used | Profit |
| --- | --- | --- | --- | --- |
| Nigeria Personal | ₦13,500 a month (about $8.71 at ₦1,550 to $1) | AI budget $2.50 (about 125–250 requests, more on the fast model), 30 minutes of voice, paid through Paystack | $3.63 | **$5.08** |

The earlier idea of ₦5,000–₦8,000 can't meet the $5 rule: at ₦1,550 to the dollar, ₦8,000 is about $5.16
before any cost. A ₦6,500 "Starter" plan could exist as a cheap way in, but it would make less than $5.
That's your decision. Naira prices must be reset whenever the exchange rate moves by more than 10%.

**Unchecked unit costs**: the voice, phone number, call, text and WhatsApp prices in `scripts/pricing.py` are
estimates. Check each provider's current price before launch and rerun the script.

## How we keep it true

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

1. These prices and allowances (or changes).
2. Whether to offer the ₦6,500 Starter plan below the $5 rule.
3. Earlier we decided "no visible usage limits". This replaces it with a clear allowance (a meter and an
   estimate in requests), as you asked. Confirm.
