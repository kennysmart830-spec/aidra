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
| dark-bg | #0F1012 | Dark mode background (same as dark `paper` below) |

### Dark mode

Opens in the device's own setting; a sun/moon button switches it, remembered per device. Same roles, so every
screen works in both. All text pairs meet WCAG AA (4.5:1); evergreen on its tint is 5.2:1, on a card 6.6:1.
Code: `darkColors` in `packages/core/src/tokens.ts`, `:root[data-theme="dark"]` in `apps/web/app/globals.css`.

| Token | Dark value |
| --- | --- |
| paper | #0F1012 |
| card | #1B1E22 |
| border / border-strong | #2E3238 / #444A52 |
| ink / ink-body / ink-secondary | #F1EFE9 / #DCD9D2 / #C8C5BE |
| ink-muted | #A2A6AD |
| evergreen / pressed / tint | #54B495 / #6CC4A6 / #1F3530 |
| on-accent (text on evergreen) | #0B1A15 |
| needs-you bg / border / text | #2B2417 / #5C4726 / #E7B765 |
| urgent / urgent bg / urgent text | #FF8A80 / #3A1D1B / #FFB4AB |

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

Desktop: left sidebar, the page in the middle, Aidra's panel on the right (on every page).

Phone-size web (up to 720 px): a tab bar fixed at the bottom (Today, Inbox, Tasks, Activity, You), and Aidra's chat
box with the mic fixed just above it on every page, never needing a scroll. Tapping the chat icon (or sending)
opens the conversation over the page. Up to 1100 px the chat box is fixed at the bottom beside the sidebar.

## Screens so far

| Screen | File |
| --- | --- |
| Style guide | Main.dc.html |
| Phone: Welcome | Welcome.dc.html |
| Phone: Today | Today.dc.html |
| Phone: Talk to Aidra | Talk.dc.html |
| Built screens (web, phone size and desktop, light and dark): Inbox, Tasks, Activity, chat open, Today in dark | Built.dc.html |
| Desktop: Today | Desktop.dc.html |
