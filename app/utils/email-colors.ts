// The palette for HTML email. Mail clients can't read CSS variables, so emails
// write the app's tokens (app/app.css) as inline hex values, and take them from
// here, never typed in place. Which token goes where: docs/design-system/color-guide.md, "Email".
// Pure (no imports), so the unit-tested email builders can use it.

export const emailColors = {
  /** Body text (`ink`) */
  ink: "#101b2d",
  /** Secondary text: team name eyebrow, footers, table labels (`muted`) */
  muted: "#536175",
  /** Rules and borders (`line`) */
  line: "#dfe4ea",
  /** The one button in an email (`primary`) */
  primary: "#2251c4",
  /** The button's label (`on-primary`) */
  onPrimary: "#ffffff",
  /** A tinted note box (`primary-soft`), with `primaryInk` text */
  primarySoft: "#e9eefb",
  primaryInk: "#1a3e9c",
  /** Page ground behind the email card (`canvas`) */
  canvas: "#f4f6f9",
} as const;
