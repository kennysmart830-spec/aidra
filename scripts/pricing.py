"""
Worst-case monthly cost and profit for each Aidra plan (docs/PRICING.md).

Each plan has a monthly AI budget in dollars. The app stops (and offers a
top-up) when a user's recorded AI cost (ai_usage) reaches it, so the AI cost of
a plan can never pass its budget, however long the chats or how many tool steps
a request takes. Users see it as a usage meter ("62% used, resets 1 February")
and as an estimate in requests. Everything else is counted at full use.
Run: python3 scripts/pricing.py. Update unit costs every quarter.
"""

# ---- unit costs (US dollars) ----
# AI: measured per request for the estimate only (the budget is the ceiling).
REQ_TYPICAL = (0.01, 0.02)  # a typical request: Claude Sonnet 5.5, cached instructions, a tool step or two
# UNCHECKED estimates: check providers' current prices before launch.
VOICE_STD_MIN = 0.021   # speech-to-text + standard voice, per minute
VOICE_OWN_MIN = 0.156   # speech-to-text + premium / cloned voice, per minute
PHONE_NUMBER = 1.15     # a phone number, per month
CALL_MIN = 0.014        # outbound call, per minute
SMS = 0.011             # one text, carrier fees included
WHATSAPP = 0.04         # one WhatsApp template message, worst country
# Checked: card and store fees.
STRIPE = (0.029, 0.30)  # Stripe: 2.9% + 30c
APP_STORE = 0.15        # Apple / Google, small business rate
PAYSTACK = (0.015, 100) # Paystack: 1.5% + N100
NGN_PER_USD = 1550      # update before setting Naira prices

def cost(p, store=None, price=None):
    c = p["ai_budget"] + p["infra"]
    c += p.get("voice_std", 0) * VOICE_STD_MIN + p.get("voice_own", 0) * VOICE_OWN_MIN
    c += p.get("number", 0) * PHONE_NUMBER + p.get("call_min", 0) * CALL_MIN
    c += p.get("sms", 0) * SMS + p.get("whatsapp", 0) * WHATSAPP
    if store == "web": c += STRIPE[0] * price + STRIPE[1]
    if store == "app": c += APP_STORE * price
    if store == "paystack": c += PAYSTACK[0] * price + PAYSTACK[1] / NGN_PER_USD
    return c

# ai_budget includes background work (mail sorting, summaries, briefs, team follow-ups).
PLANS = {
    "Free": dict(price=0, ai_budget=0.20, infra=0.20),
    "Personal": dict(price=24.99, app_price=27.99, ai_budget=14.00, infra=0.50, voice_std=60),
    "Executive": dict(price=59.00, app_price=69.99, ai_budget=28.00, infra=0.70,
                      voice_own=60, number=1, call_min=60, sms=100, whatsapp=100),
    "Team member (per seat)": dict(price=15.00, app_price=17.99, ai_budget=7.50, infra=0.40, voice_std=30),
    "Team lead (per seat)": dict(price=45.00, app_price=52.99, ai_budget=30.00, infra=0.70, voice_std=120),
    "Nigeria Personal": dict(price_ngn=13500, ai_budget=2.50, infra=0.30, voice_std=30),
}

def requests(budget):
    return f"about {budget / REQ_TYPICAL[1]:,.0f}–{budget / REQ_TYPICAL[0]:,.0f} requests"

if __name__ == "__main__":
    for name, p in PLANS.items():
        b = p["ai_budget"]
        if "price_ngn" in p:
            usd = p["price_ngn"] / NGN_PER_USD
            c = cost(p, "paystack", usd)
            print(f"{name:24} N{p['price_ngn']:,} (${usd:.2f}); AI budget ${b:.2f} ({requests(b)}); max cost ${c:.2f}; profit ${usd - c:.2f}")
            continue
        if p["price"] == 0:
            print(f"{name:24} $0; AI budget ${b:.2f} ({requests(b)}); max cost ${cost(p):.2f}")
            continue
        w = cost(p, "web", p["price"]); a = cost(p, "app", p["app_price"])
        print(f"{name:24} AI budget ${b:.2f} ({requests(b)}) | web ${p['price']:.2f}: max ${w:.2f}, profit ${p['price'] - w:.2f} | "
              f"app ${p['app_price']:.2f}: max ${a:.2f}, profit ${p['app_price'] - a:.2f}")
