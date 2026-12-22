/**
 * Design tokens for the "calm executive" look.
 * Source of truth: design/README.md and the design canvas.
 */
export const colors = {
  paper: "#F6F4EF",
  card: "#FFFFFF",
  border: "#E3DED3",
  divider: "#EFEBE3",
  borderStrong: "#CFC8BA",
  ink: "#15171C",
  inkSecondary: "#3D4148",
  inkBody: "#2A2D33",
  inkMuted: "#5B5F66",
  evergreen: "#1E5B4A",
  evergreenPressed: "#15433A",
  evergreenTint: "#E9F0EC",
  brass: "#B8904A",
  needsYouBg: "#FBEFD9",
  needsYouBorder: "#EBD3A8",
  needsYouButtonBorder: "#D8BF8F",
  needsYouText: "#8A5A00",
  urgent: "#B42318",
  darkBg: "#0F1012",
  onDarkMuted: "#C9C4B8",
  onAccent: "#FFFFFF",
  urgentBg: "#FDECEA",
  urgentText: "#8C1D13",
  warningText: "#6B4600",
} as const;

/**
 * Dark mode: the same roles. Every text colour meets WCAG AA (4.5:1) on the
 * surfaces it is used on, e.g. evergreen on evergreenTint 5.2:1, on card 6.6:1.
 * Keep in step with :root[data-theme="dark"] in apps/web/app/globals.css.
 */
export const darkColors = {
  paper: "#0F1012",
  card: "#1B1E22",
  border: "#2E3238",
  divider: "#25292E",
  borderStrong: "#444A52",
  ink: "#F1EFE9",
  inkSecondary: "#C8C5BE",
  inkBody: "#DCD9D2",
  inkMuted: "#A2A6AD",
  evergreen: "#54B495",
  evergreenPressed: "#6CC4A6",
  evergreenTint: "#1F3530",
  brass: "#C9A15C",
  needsYouBg: "#2B2417",
  needsYouBorder: "#5C4726",
  needsYouButtonBorder: "#7D6236",
  needsYouText: "#E7B765",
  onAccent: "#0B1A15",
  urgent: "#FF8A80",
  urgentBg: "#3A1D1B",
  urgentText: "#FFB4AB",
  warningText: "#E7B765",
} as const satisfies Partial<Record<keyof typeof colors, string>>;

export const fonts = {
  ui: "Inter",
  display: "Fraunces",
} as const;

export const radii = {
  card: 16,
  cardLarge: 20,
  pill: 999,
} as const;

/** 8-point spacing scale. */
export const space = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
} as const;

/** Minimum touch target in points (Apple HIG and WCAG). */
export const minTouchTarget = 44;
