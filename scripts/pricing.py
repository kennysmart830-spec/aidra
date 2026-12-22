"""
Worst-case monthly cost and profit for each Aidra plan (docs/PRICING.md).
Every user is assumed to use ALL of their plan's allowance, every request at
the most expensive rate. Run: python3 scripts/pricing.py
Update the unit costs below when provider prices change (check quarterly).
"""

# ---- unit costs (US dollars; approximate list prices, December 2026) ----
REQ_ADVANCED = 0.020   # one request on Claude Sonnet 5.5 with tool rounds ($2/$10 per M tokens, cached instructions)
REQ_FAST = 0.002       # one request on Claude Haiku 5.5 ($0.10/$0.50 per M tokens)
VOICE_STD_MIN = 0.021  # speech-to-text $0.006 + standard voice $0.015, per minute
VOICE_OWN_MIN = 0.156  # speech-to-text + premium / your cloned voice, per minute
PHONE_NUMBER = 1.15    # a phone number, per month
CALL_MIN = 0.014       # outbound call, per minute
SMS = 0.011            # one text, carrier fees included
WHATSAPP = 0.04        # one WhatsApp template message, worst country
STRIPE = (0.029, 0.30) # card payments on the web: 2.9% + 30c
APP_STORE = 0.15       # Apple / Google, small business rate
PAYSTACK = (0.015, 100) # Nigeria: 1.5% + N100
NGN_PER_USD = 1550     # update with the real rate before setting Naira prices

def cost(p, store=None, price=None):
    c = p["advanced"] * REQ_ADVANCED + p.get("fast", 0) * REQ_FAST
    c += p["background"] + p["infra"]
    c += p.get("voice_std", 0) * VOICE_STD_MIN + p.get("voice_own", 0) * VOICE_OWN_MIN
    c += p.get("number", 0) * PHONE_NUMBER + p.get("call_min", 0) * CALL_MIN
    c += p.get("sms", 0) * SMS + p.get("whatsapp", 0) * WHATSAPP
    if store == "web": c += STRIPE[0] * price + STRIPE[1]
    if store == "app": c += APP_STORE * price
    if store == "paystack": c += PAYSTACK[0] * price + PAYSTACK[1] / NGN_PER_USD
    return c

PLANS = {
    "Free": dict(price=0, advanced=0, fast=30, background=0.05, infra=0.20),
    "Personal": dict(price=24.99, app_price=27.99, advanced=700, background=1.50, infra=0.50, voice_std=60),
    "Executive": dict(price=59.00, app_price=69.99, advanced=1500, background=2.00, infra=0.70,
                      voice_own=60, number=1, call_min=60, sms=100, whatsapp=100),
    "Team member (per seat)": dict(price=15.00, app_price=17.99, advanced=350, background=0.50, infra=0.40, voice_std=30),
    "Team lead (per seat)": dict(price=45.00, app_price=52.99, advanced=1500, background=3.00, infra=0.70, voice_std=120),
    "Nigeria Personal": dict(price_ngn=13500, advanced=60, fast=240, background=0.50, infra=0.30, voice_std=30),
}

if __name__ == "__main__":
    for name, p in PLANS.items():
        if "price_ngn" in p:
            usd = p["price_ngn"] / NGN_PER_USD
            c = cost(p, "paystack", usd)
            print(f"{name:24} N{p['price_ngn']:,} (${usd:.2f})  max cost ${c:.2f}  profit ${usd - c:.2f}")
            continue
        if p["price"] == 0:
            print(f"{name:24} $0  max cost ${cost(p):.2f} (cost of a free user)")
            continue
        w = cost(p, "web", p["price"]); a = cost(p, "app", p["app_price"])
        print(f"{name:24} web ${p['price']:.2f}: max cost ${w:.2f}, profit ${p['price'] - w:.2f} | "
              f"in app ${p['app_price']:.2f}: max cost ${a:.2f}, profit ${p['app_price'] - a:.2f}")
