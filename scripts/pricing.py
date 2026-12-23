"""
Aidra prices: at least $5 profit per paid user per month, even when the user
uses the whole plan, after AI cost, VAT and the worst payment fee on every
channel (docs/PRICING.md). Run: python3 scripts/pricing.py

How a month at full use is counted, per plan, region and payment channel:
  money in   = price, less VAT where the price includes it (UK, EU, Nigeria)
  fees       = the channel's worst fee (see FEES)
  costs      = the plan's AI budget (enforced in code: checklist 1.7) + voice,
               phone and messaging at full use + hosting
  refunds    = an allowance for refunds and card disputes (REFUNDS)
  profit     = money in - fees - refunds - costs, which must be >= $5

Prices are picked to keep $5.50 (FLOOR + BUFFER), so a move in an exchange rate
doesn't drop a price below $5; recheck when any rate moves more than 5%. A price
the owner has decided (OWNER_PRICES) is kept as long as it keeps $5; the script
also shows the lowest price that would, and leaves any change to the owner.

Each rate is marked CHECKED (with source and date) or UNCHECKED. Rerun when any
rate, price or exchange rate changes, and before launch.
"""
import math

FLOOR = 5.00  # US dollars of profit per user per month, at full use: the owner's rule
BUFFER = 0.50  # prices are picked to keep FLOOR + BUFFER, for exchange-rate moves

# Prices the owner has decided: kept unless they fall below the floor (then flagged, never changed here).
OWNER_PRICES = {("Personal", "US", "web"): 24.99}  # decided 17 December 2026

# Refunds and card disputes: an allowance of 1% of the price without VAT (Stripe's dispute fee is $15 each;
# at a 0.5% dispute rate on a $25 plan that is about 0.8%). UNCHECKED estimate; Aidra's own rates replace it.
REFUNDS = 0.01

# ---- exchange rates: UNCHECKED, update before setting local prices ----
USD_PER = {"USD": 1.0, "GBP": 1.25, "EUR": 1.05, "NGN": 1 / 1550}

# ---- payment channels: the worst fee on each ----
# Stripe (web): 2.9% + 30c, + 1.5% international card, + 1% currency conversion, + 0.7% Stripe Billing
#   (subscriptions, on billing volume) + 0.5% Stripe Tax (where registered to collect tax, on the full amount).
#   CHECKED 23 Dec 2026, stripe.com/pricing and support.stripe.com "Understanding Stripe Tax pricing" (US account).
# Paystack (Nigeria, web): 3.9% + N100 international cards (no cap); 4.5% American Express.
#   Local cards are 1.5% + N100, capped at N2,000; the worst case here is Amex.
#   CHECKED 23 Dec 2026, support.paystack.com "How much does Paystack charge for international transactions".
# Google Play: 15% on auto-renewing subscriptions from day one.
#   CHECKED 23 Dec 2026 via RevenueCat "App store fees" (Google's own page not read).
# Apple: 15% in the Small Business Program (under $1M proceeds a year), 30% in a subscriber's first year
#   otherwise. We price for 15% (Aidra joins the program; free); "apple_30" shows the price 30% would need.
#   CHECKED 23 Dec 2026 via Apple's Small Business Program page and RevenueCat.
# The app stores take their cut from the price without VAT, and pay out net of tax.
FEES = {
    "web_stripe": {"pct": 0.029 + 0.015 + 0.01 + 0.007 + 0.005, "fixed_usd": 0.30},
    "paystack": {"pct": 0.045, "fixed_usd": 100 / 1550},
    "google_play": {"pct": 0.15, "fixed_usd": 0.0, "store": True},
    "apple": {"pct": 0.15, "fixed_usd": 0.0, "store": True},
    "apple_30": {"pct": 0.30, "fixed_usd": 0.0, "store": True},
}

# ---- regions: currency, VAT included in the price, channels ----
# US prices exclude sales tax (added at checkout and passed on). UK VAT 20%. EU: the highest standard rate, 27%
# (Hungary), so one EU price works everywhere. Nigeria VAT 7.5% on digital services. Rates CHECKED (general knowledge
# of the standard rates; confirm with an accountant before launch).
REGIONS = {
    "US": {"currency": "USD", "vat": 0.0, "channels": ["web_stripe", "google_play", "apple"]},
    "UK": {"currency": "GBP", "vat": 0.20, "channels": ["web_stripe", "google_play", "apple"]},
    "EU": {"currency": "EUR", "vat": 0.27, "channels": ["web_stripe", "google_play", "apple"]},
    "NG": {"currency": "NGN", "vat": 0.075, "channels": ["paystack", "google_play", "apple"]},
}

# ---- what a plan costs us at full use (US dollars a month) ----
# AI: the plan's AI budget, a hard ceiling once checklist 1.7 is built (reserve before each request, settle after).
# UNCHECKED estimates: voice $0.021/min standard, $0.156/min own (cloned) voice; phone number $1.15/month;
# calls $0.014/min; texts $0.011; WhatsApp $0.04 per message (worst country). Hosting $0.20-0.70 per user.
VOICE_STD, VOICE_OWN, NUMBER, CALL, SMS, WHATSAPP = 0.021, 0.156, 1.15, 0.014, 0.011, 0.04

PLANS = {
    "Personal": dict(ai=14.00, infra=0.50, voice_std=60),
    "Executive": dict(ai=28.00, infra=0.70, voice_own=60, number=1, call_min=60, sms=100, whatsapp=100),
    "Team member": dict(ai=7.50, infra=0.40, voice_std=30),
    "Team lead": dict(ai=30.00, infra=0.70, voice_std=120),
    "Top-up ($5 of AI)": dict(ai=5.00, infra=0.0),
    # Nigeria: a smaller AI budget, mostly the fast model (about 125-250 requests).
    "Nigeria Personal": dict(ai=2.50, infra=0.30, voice_std=30, regions=["NG"]),
}

def plan_cost(p):
    return (p["ai"] + p["infra"] + p.get("voice_std", 0) * VOICE_STD + p.get("voice_own", 0) * VOICE_OWN
            + p.get("number", 0) * NUMBER + p.get("call_min", 0) * CALL + p.get("sms", 0) * SMS + p.get("whatsapp", 0) * WHATSAPP)


def profit(price_local, region, channel, cost):
    """Profit in USD for one month at full use."""
    r = REGIONS[region]
    gross = price_local * USD_PER[r["currency"]]
    net_of_vat = gross / (1 + r["vat"])
    f = FEES[channel]
    fee = f["pct"] * (net_of_vat if f.get("store") else gross) + f["fixed_usd"]
    return net_of_vat - fee - REFUNDS * net_of_vat - cost


def min_price(region, channel, cost, floor=FLOOR):
    """The lowest local price that still leaves `floor`."""
    r = REGIONS[region]
    f = FEES[channel]
    rate = USD_PER[r["currency"]]
    vat = 1 + r["vat"]
    # net = g/vat; fee = pct*(g/vat if store else g) + fixed; need net - fee - cost >= FLOOR
    keep = ((1 - f["pct"]) / vat if f.get("store") else 1 / vat - f["pct"]) - REFUNDS / vat
    g = (floor + cost + f["fixed_usd"]) / keep
    return g / rate


def nice(amount, currency):
    """The friendly price point at or above amount: x.99 (USD, GBP, EUR) or the next N500 (NGN)."""
    if currency == "NGN":
        return float(math.ceil(amount / 500) * 500)
    whole = math.floor(amount)
    return whole + 0.99 if whole + 0.99 >= amount - 1e-9 else whole + 1.99


def lowest_for(p, region, kind, floor=FLOOR):
    """The lowest friendly price that keeps `floor` on every channel of that kind (Apple at its 15% rate)."""
    r = REGIONS[region]
    needs = [min_price(region, c, plan_cost(p), floor) for c in r["channels"] if channel_kind(c) == kind]
    return nice(max(needs), r["currency"])


def prices_for(p, name=None):
    """Per region, web and app: the owner's price where decided, else the lowest friendly price that keeps
    FLOOR + BUFFER on every channel of that kind (apple_30 is shown for information)."""
    out = {}
    for region in p.get("regions", list(REGIONS)):
        out[region] = {}
        for kind in ("web", "app"):
            owner = OWNER_PRICES.get((name, region, kind))
            out[region][kind] = owner if owner is not None else lowest_for(p, region, kind, FLOOR + BUFFER)
    return out


def channel_kind(channel):
    return "app" if channel in ("google_play", "apple", "apple_30") else "web"


CHANNEL_NAMES = {
    "web_stripe": "Web (Stripe)",
    "paystack": "Web (Paystack)",
    "google_play": "Google Play",
    "apple": "Apple (15% program)",
    "apple_30": "Apple at 30% (not in the program)",
}
SYMBOL = {"USD": "$", "GBP": "£", "EUR": "€", "NGN": "₦"}


def breakdown(price_local, region, channel, cost):
    r = REGIONS[region]
    gross = price_local * USD_PER[r["currency"]]
    net = gross / (1 + r["vat"])
    f = FEES[channel]
    fee = f["pct"] * (net if f.get("store") else gross) + f["fixed_usd"] + REFUNDS * net
    return gross, gross - net, fee, net - fee - cost


def markdown():
    lines = []
    for name, p in PLANS.items():
        cost = plan_cost(p)
        prices = prices_for(p, name)
        lines.append(f"### {name}: costs at full use ${cost:.2f} a month\n")
        lines.append("| Region | Channel | Price | In US$ | VAT | Worst fee + refunds | Costs | Profit at full use |")
        lines.append("| --- | --- | --- | --- | --- | --- | --- | --- |")
        for region in p.get("regions", list(REGIONS)):
            cur = REGIONS[region]["currency"]
            for channel in REGIONS[region]["channels"] + (["apple_30"] if "apple" in REGIONS[region]["channels"] else []):
                price = prices[region][channel_kind(channel)]
                gross, vat, fee, pr = breakdown(price, region, channel, cost)
                fmt = lambda v: f"{SYMBOL[cur]}{v:,.0f}" if cur == "NGN" else f"{SYMBOL[cur]}{v:,.2f}"
                shown = fmt(price)
                if (name, region, channel_kind(channel)) in OWNER_PRICES:
                    shown += f" (your price; lowest that keeps $5: {fmt(lowest_for(p, region, channel_kind(channel)))})"
                mark = "" if pr >= FLOOR - 1e-9 else " (below $5)"
                lines.append(f"| {region} | {CHANNEL_NAMES[channel]} | {shown} | ${gross:.2f} | ${vat:.2f} | ${fee:.2f} | ${cost:.2f} | **${pr:.2f}**{mark} |")
        lines.append("")
    return "\n".join(lines)


if __name__ == "__main__":
    import sys
    if "--markdown" in sys.argv:
        print(markdown())
        sys.exit(0)
    ok = True
    for name, p in PLANS.items():
        cost = plan_cost(p)
        prices = prices_for(p, name)
        print(f"\n{name}: costs at full use ${cost:.2f} a month")
        for region in p.get("regions", list(REGIONS)):
            for channel in REGIONS[region]["channels"] + (["apple_30"] if "apple" in REGIONS[region]["channels"] else []):
                kind = channel_kind(channel)
                price = prices[region][kind]
                pr = profit(price, region, channel, cost)
                need = min_price(region, channel, cost)
                cur = REGIONS[region]["currency"]
                flag = "" if pr >= FLOOR - 1e-9 else ("  <- below $5 (only if not in Apple's 15% program)" if channel == "apple_30" else "  <- BELOW $5")
                if pr < FLOOR - 1e-9 and channel != "apple_30":
                    ok = False
                print(f"  {region} {channel:12} price {cur} {price:>10,.2f}  profit ${pr:6.2f}  (lowest price for $5: {cur} {math.ceil(need * 100) / 100:,.2f}){flag}")
    print("\nAll plans keep at least $5 on every channel (Apple priced for its 15% program)." if ok else "\nSOME PRICES ARE BELOW THE FLOOR.")
