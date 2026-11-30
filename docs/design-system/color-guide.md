# Choosing a colour

Pick a colour by what the thing is, not by what looks good beside it. Ask these questions in order and stop at the first yes. Most of a screen gets five no's and stays neutral.

| | Ask | Role | Tokens |
| --- | --- | --- | --- |
| 1 | Can a person tap it to do something? | Action | `primary`, `primary-hover`, `on-primary`; for secondary, `surface`, `line-strong`, `ink` |
| 2 | Does it report a state? | Status | `success`, `warning`, `danger` with their `-soft` fills; neutral is `muted` on `surface-2` |
| 3 | Does it say what kind of thing this is? | Type | `game`, `on-game`, `practice`, `practice-soft`, `practice-ink` |
| 4 | Is it a picture of something real? | Picture | `pitch`, `pitch-dark`, avatar gradients |
| 5 | Is it only there for warmth? | Decoration | `coral`, `coral-soft`, `coral-ink` |
| | None of those | Neutral | `canvas`, `surface`, `surface-2`, `line`, `ink`, `muted`, `subtle` |

A colour does one job. `primary` is never a status, `warning` is never decoration, `coral` is never a button. When two roles seem to fit, the earlier one wins.

## Actions

| What | Fill | Label | Border | Use it for |
| --- | --- | --- | --- | --- |
| Primary button | `primary`; `primary-hover` on hover and press | `on-primary` | none | The one thing the screen is for: "Schedule game", "Send", "Start free" |
| Secondary button | `surface`; `surface-2` on hover | `ink` | 1px `line-strong` | Every other action on the screen |
| Ghost button | none; `surface-2` on hover | `muted` | none | Header and low-stakes actions: "Log out", "Cancel" |
| Text action, link | none | `primary` | none | An action in a card header or a sentence: "Add practice" |
| Danger button | `danger` | `on-primary` | none | Only the last step of something that cannot be undone |
| Disabled | `surface-2` | `subtle` | none | Any button that cannot be used yet |
| Input, checkbox | `surface` | `ink`; placeholder in `subtle` | 1px `field` | Anything a person types into or ticks |

- One filled `primary` button per view. A second one means one of them is secondary.
- White on `primary` is 6.9:1, and `primary` text is 6.9:1 on `surface` and 6.4:1 on `canvas`.
- Plain `primary` text always means "tap me". Never set a note, a label or a status in it.
- Keyboard focus on every control is `shadow-focus`: a 2px `primary` ring with a 2px gap.
- Selected is not an action. The current tab is `ink` with a `primary` underline, a selected FilterPill is filled `ink`, a selected row is `primary-soft`, the selected segment is `surface` on the `surface-2` track.
- Your own messages are `primary` bubbles. That is the one place the action colour marks whose thing it is.

## Status

| It means | Chip | Examples |
| --- | --- | --- |
| Done or confirmed | `success` on `success-soft` | "12 yes", "Sent", "Paid" |
| Needs your attention | `warning` on `warning-soft` | "Reply waiting", "4 haven't answered", "Overdue" |
| Failed, or taken away | `danger` on `danger-soft` | "Not delivered", "Cancelled", a form error |
| Settled, nothing to do | `muted` on `surface-2` | "1 maybe", "3 no", "Draft", "Refunded" |
| The one fact to notice | `primary-ink` on `primary-soft` | "9v9", "Moved", "New time" |

- Every status carries a word or an icon. `success` and `danger` are 1.04:1 apart in lightness, so to some people the colour alone says nothing.
- One `warning` per row. When everything is amber, nothing is.
- An RSVP of no is neutral, never `danger`. The family did what was asked.
- A loss is not an error. Scores and results are `ink`.
- Money is `ink` whether it came in or went out; a minus sign shows direction. "Paid" is success, "Overdue" is warning, everything else is neutral.

## Types: games and practices

Games are plum and practices are teal, on the date tile, the card's edge, the type label and its icon. See EventRow. (Changed 2026-11-28. This section used to tell them apart by weight alone, with an `ink` tile for games and a grey one for practices. Jake wanted colour back so a parent can tell the two apart at a glance.)

| Type | Date tile | Text on it | Card edge, label, icon | The title reads |
| --- | --- | --- | --- | --- |
| Game | `game` (solid plum) | `on-game` | `game` | "vs Rockets" at home, "at Rockets" away |
| Practice | `practice-soft` (pale teal) | `practice-ink` | `practice` | "Practice" |
| Anything else | `surface` with a 1px `line-strong` ring | `ink`, weekday in `muted` | none | What it is: "Team photos" |

- Why these two hues: every other hue already has a job. Green means confirmed (`success`) or grass (`pitch`), amber is attention (`warning`), red is `danger`, orange is `coral`, and blue means tappable (`primary`). Plum (hue 288) and teal (hue 183) are free.
- They differ in lightness as well as hue. The game tile is solid and dark, the practice tile pale (7.04:1 apart), so the difference survives sunlight, a greyscale printout and colour blindness. The edges alone are only 1.58:1 apart, so never let an edge be the only thing that shows the type: the tile and the label are always there.
- Teal is as light as `success` (1.06:1) and 39° from it. Keep teal off chips and badges, and keep status colours off the type marks, so a practice is never read as "confirmed".
- Plain plum or teal text is a label, not a link. Only `primary` text is tappable.
- Type and status are separate. A cancelled game keeps its `game` tile and edge, strikes its title in `muted` and gets a `danger` chip that says "Cancelled". Status never repaints the tile.
- Today is a heading above the rows, not a tile colour.
- In a month grid a game is a solid `game` dot and a practice is a `practice` ring.
- Outside the schedule (a message, an announcement, an email, a notification) say the type in words: "Game Saturday 9:00 AM". Do not colour the sentence.
- Only games and practices get colours. Any other two kinds of thing in one list (kinds of conversation, kinds of money entry) are told apart by weight: the one people look for first gets `ink`, the routine one `surface-2`, and a word or an icon names both.

In the app's `@theme`:

```css
--color-game: #7a2e8e;
--color-on-game: var(--color-on-primary);
--color-practice: #0b7a80;
--color-practice-soft: #e2f3f4;
--color-practice-ink: #09626a;
```

Screens then use `bg-game text-on-game` and `bg-practice-soft text-practice-ink` on tiles, and `bg-game` / `bg-practice` for edges and `text-game` / `text-practice` for labels and icons, never a raw hue, so the pattern can change in one place.

## Pictures

- `pitch` and `pitch-dark` draw the field in lineup and game-day views. `pitch` is 1.06:1 from `success`, so it never stands for "confirmed".
- Avatars are the one place hue is arbitrary: a gradient built from `primary`, `coral`, `pitch` and `warning`, picked from the person's id. It tells people apart and means nothing. Use those gradients on a round avatar only, never on a chip, a tile or a badge.
- The iOS install sheet draws Safari's Share and Add glyphs in Apple's system blue (#007aff) so they match what people see. It is the only colour in the app that is not a token.

## Decoration

- Coral belongs to marketing pages and quiet moments: an eyebrow in `coral-ink`, an icon tile in `coral-soft`, one accent shape in `coral`. One coral moment per section.
- Inside the app, keep coral off any row that can show a `warning` chip. `coral-ink` and `warning` are 1.09:1 apart in lightness and close in hue.
- `coral` is 3.19:1 on `surface`: shapes only, never text.

## Email

Mail clients cannot read tokens, so write the same values inline.

| Part | Value | Token | Replaces |
| --- | --- | --- | --- |
| Text | `#101b2d` | `ink` | `#0f172a` |
| Secondary text | `#536175` | `muted` | `#64748b`, `#475569` |
| Rules and borders | `#dfe4ea` | `line` | `#e2e8f0`, `#e3e8ef` |
| Button fill | `#2251c4` | `primary` | `#0284c7` |
| Button label | `#ffffff` | `on-primary` | |
| Page ground | `#f4f6f9` | `canvas` | |

An email's button is the app's primary button: one per email, for the thing the email is about.

## Before a screen ships

1. One filled `primary` button.
2. No hex values and no stock Tailwind colours (`slate-`, `sky-`) in a component. Every colour is a token name.
3. Every status has a word or an icon, and no row has two `warning` chips.
4. Games and practices use the `game` and `practice` tokens (tile, edge, label). Nothing else on the screen is tinted to show type, and no other kind of thing gets a hue of its own.
5. Text is `ink`, `muted` or `subtle`, on `surface` or `canvas`. Nothing lighter carries words.
6. Coral appears once or not at all.
