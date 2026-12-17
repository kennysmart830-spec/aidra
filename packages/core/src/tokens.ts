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
} as const;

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
