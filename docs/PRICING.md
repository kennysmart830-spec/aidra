# Aidra pricing: profit on every subscriber, even at full use

Owner's rule (22 December 2026): every paid user must leave Aidra at least **$5 profit a month, even if they use
everything their plan allows**. So each plan has a clear monthly allowance, shown in the app with a usage meter,
and the price is set from the worst case, not the average.

The numbers come from `scripts/pricing.py` (run `python3 scripts/pricing.py`). It assumes every request is on the
most expensive model with tool steps, and that the user uses all of their voice, calls and messages. Real users
cost far less: most of what people ask is answered by the faster, cheaper model, and most never reach the
allowance. Unit costs are approximate list prices for December 2026; check them every quarter and rerun.

## What a "request" is

One thing you ask Aidra, typed or spoken, however many steps it takes (looking up your calendar, setting the
reminder, drafting the reply). Things Aidra does on its own (sorting mail, reminders going off, summaries, the
morning brief, follow-ups to your team) **don't count**.

## The plans

| Plan | Price (web) | Price in the phone apps | Monthly allowance | Cost if fully used | Profit at full use |
| --- | --- | --- | --- | --- | --- |
| Free | $0 | $0 | 30 requests (fast model), reminders, tasks, one calendar | $0.31 | (a free user costs us up to $0.31) |
| Personal | $24.99 | $27.99 | 700 requests (about 23 a day), 60 minutes of voice, Gmail or Outlook, calendar, briefs, unlimited reminders and tasks | $18.28 | **$6.71** (app: $6.53) |
| Executive | $59 | $69.99 | 1,500 requests (50 a day), 60 minutes in your own cloned voice, an Aidra phone number with 60 call minutes, 100 texts, 100 WhatsApp messages, money guard, travel booking | $51.16 | **$7.84** (app: $10.34) |
| Team member | $15 a seat | $17.99 | 350 requests, 30 minutes of voice, the team inbox for delegated work, reminders and follow-ups | $9.27 | **$5.73** (app: $6.76) |
| Team lead | $45 a seat | $52.99 | 1,500 requests, 120 minutes of voice, delegate to the team, the end-of-day team report, company view | $37.83 | **$7.17** (app: $8.82) |
| Enterprise | from 50 seats, priced per company | | own data region, single sign-on, admin controls, custom allowances | priced on their usage + 30% | at least 30% |

Phone-app prices are higher because Apple and Google take 15%. On the web we pay the card processor
(Stripe, 2.9% + 30c), already counted above.

A team needs at least 1 lead and 2 members (3 seats). A 10-person company: 1 lead + 9 members = $180 a month
on the web, at least $58.74 profit even if everyone uses everything.

**Top-ups**: 250 extra requests for $10.99 (cost if fully used $5.62; profit $5.37). Aidra asks before the first
top-up each month; it never charges by itself.

## Nigeria and other lower-price markets

AI costs the same in dollars everywhere, so a cheaper local price needs a smaller allowance, using the fast
model for most requests:

| Plan | Price | Allowance | Cost if fully used | Profit |
| --- | --- | --- | --- | --- |
| Nigeria Personal | ₦13,500 a month (about $8.71 at ₦1,550 to $1) | 300 requests (60 on the advanced model), 30 minutes of voice, paid through Paystack | $3.31 | **$5.40** |

The earlier idea of ₦5,000–₦8,000 can't meet the $5 rule: at ₦1,550 to the dollar, ₦8,000 is about $5.16
before any cost. A ₦6,500 "Starter" plan could exist as a cheap way in, but it would make less than $5.
That's your decision. Naira prices must be reset whenever the exchange rate moves by more than 10%.

## How we keep it true

- Hard allowances in the code: when the allowance is used up, Aidra says so plainly and offers a top-up; it
  doesn't silently get worse.
- A usage meter on the You page ("412 of 700 requests used; resets 1 February").
- Cost per user is already recorded (`ai_usage`), and users near their plan's cost limit are flagged.
- Smart routing: the fast model for simple requests (set a reminder, what's next), the advanced model for
  writing, planning and anything with several steps. This keeps typical cost far below the worst case.
- Not counted above, and paid from the profit: support, marketing, company costs. The $5 is the floor at full
  use; the expected profit per average user is much higher (an average Personal user is likely to cost $4–$7).

## Decisions for the owner

1. These prices and allowances (or changes).
2. Whether to offer the ₦6,500 Starter plan below the $5 rule.
3. Earlier we decided "no visible usage limits". This replaces it with clear allowances and a meter, as you
   asked. Confirm.
