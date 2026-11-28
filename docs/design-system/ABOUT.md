# About this folder

A local copy of the BenchTalk design system, the brand guide kept in Claude as a Design System artifact (https://claude.ai/artifact/H6v9fa4PmVBCpRXgnxiudc). Copied 2026-11-28 from the version Jake last changed that day.

**This copy is ahead of the artifact** on one point: since 2026-11-28 games are plum and practices teal (the `game`, `practice`, `practice-soft` and `practice-ink` tokens, the Types section of `color-guide.md`, EventRow, and the `bt-datetile` and `bt-dot` styles in `bundle.css`). The artifact still tells them apart by weight alone. Bring the artifact up to date before copying it over this folder again, or the colours will be lost.

Start with:

- `README.md`: the brand book (what we lead with, voice, color, type, shape, logo, icons).
- `color-guide.md`: **Choosing a colour**, the rules for picking a color for anything new, with the tables for buttons, statuses, event types and email, and the checklist before a screen ships.
- `tokens.json`: every token with its value and a usage note, plus type styles, spacing, radii, shadows and control sizes.
- `components/<Name>/README.md`: guidelines per component. The `preview.html` files and `bundle.css` are the artifact's own previews. They expect the artifact page to load the generated tokens stylesheet and fonts, so opened straight from disk they render unstyled.
- `assets/Logos/`: the logo SVGs and what each is for. The two `concept-*` files are retired directions, kept for the record.

## How it maps to the code

- Color tokens are `@theme` variables in `app/app.css` (`--color-<name>`), so each one is a Tailwind utility (`bg-surface`, `text-muted`, `bg-game text-on-game`). The values match `tokens.json`. Change a value in both places.
- Emails can't read CSS, so they take the same values from `app/utils/email-colors.ts`.
- `app/utils/colors.test.ts` (run by `npm test`) enforces the guide's rule: no hex values or stock Tailwind colors (`slate-`, `sky-`, ...) in code, outside the email palette and a short allow list. It also checks that the email palette matches `app.css`.
- The date tile's type (`DateTile kind="game" | "practice" | "other"` in `components/ui.tsx`) follows EventRow. Family schedule cards add the type-colour edge and label.
- Disabled buttons are `surface-2` with a `subtle` label, never a faded `primary` (Button).
- Where the app and the guide still differ (cards use `shadow-card` plus a `line/70` ring where the guide says `shadow-outline` alone), the guide is the target. That hasn't been brought across yet.

## Updating

When the artifact changes, copy its `project/` files over this folder (the artifact's `design-system.json` index and its generated files aren't kept here). Then compare `tokens.json` with `app/app.css`.
