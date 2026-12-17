# Design direction: calm executive

Aidra should feel like a private concierge: calm, warm, quietly premium, never busy.

Live canvas: [Aidra app design](https://claude.ai/artifact/AeeBcT2CqRabGe9z77yChn). The `.dc.html` files here are copies of its screens; `canvas.json` is its layout.

## Colour tokens

| Token | Value | Use |
| --- | --- | --- |
| paper | #F6F4EF | App background (light) |
| card | #FFFFFF | Surfaces |
| border | #E3DED3 | Card borders |
| ink | #15171C | Main text |
| ink-secondary | #3D4148 | Body text on paper |
| ink-muted | #5B5F66 | Labels, captions |
| evergreen | #1E5B4A | Primary buttons, mic, links |
| brass | #B8904A | Morning brief, premium touches only; never for text on paper |
| needs-you-bg | #FBEFD9 | Approval cards |
| needs-you-border | #EBD3A8 | Approval card border |
| needs-you-text | #8A5A00 | "Needs you" labels |
| urgent | #B42318 | Truly urgent items only |
| dark-bg | #0F1012 | Dark mode background |

## Type

| Style | Font | Size / weight |
| --- | --- | --- |
| Greeting, brief headline | Fraunces | 30–44 / 500 |
| Screen title | Inter | 22 / 600 |
| Body | Inter | 16 / 400 |
| Label | Inter | 13 / 500–600 |
| Section label | Inter | 12 / 600, uppercase, 0.06em tracking |

## Shapes and motion

- Cards: 16 px corners, 1 px border, no heavy shadows. Buttons: pill-shaped, 44–52 px tall.
- Spacing on an 8 px grid; generous white space.
- Motion slow and gentle; the listening orb "breathes". Respect reduced-motion settings.

## Navigation rules

1. Four phone tabs: Today, Inbox, Tasks, You. Mic in the centre.
2. One place for approvals: "Needs you" at the top of Today.
3. Every screen within two taps of Today.
4. Everything you can say, you can also tap.
5. Plain words: "Send now", "Move it", "Not now".
6. Set-up in 3 minutes.
7. Large text support, strong contrast, 44 pt touch targets.

Desktop: left sidebar, the day in the middle, Aidra's panel on the right.

## Screens so far

| Screen | File |
| --- | --- |
| Style guide | Main.dc.html |
| Phone: Welcome | Welcome.dc.html |
| Phone: Today | Today.dc.html |
| Phone: Talk to Aidra | Talk.dc.html |
| Desktop: Today | Desktop.dc.html |
