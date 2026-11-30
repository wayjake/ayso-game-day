BenchTalk is where a volunteer coach keeps a team and its families in step: the schedule and RSVPs, announcements, and every message with families, from a phone on the sideline. Lineups and game-day subs are there too. It was AYSO Game Day; it is no longer tied to one league.

> Calm on the sideline.

## What we lead with

BenchTalk is a communication tool first. Lead every page, pitch and empty state with the schedule and RSVPs, family messages and announcements. Lineups and game day are supporting features: name them, but never make them the headline.

## What every feature must pass

1. **It saves a coach time or spares a parent confusion.** If it does neither, it does not ship.
2. **Defaults over settings.** A coach should get the right result without opening Settings.
3. **One obvious action per screen.** One primary Button per view.
4. **Say who can see it.** Every thread and announcement states its audience in plain words: "private with the coaches", "Coaches and all families on the app".
5. **One hand, in sunlight.** Anything read or tapped on the sideline is `body` size or larger, on a `control-lg` target.

## Voice

BenchTalk sounds like a good volunteer coach: warm, organized and brief. Never corporate, never hyped.

- Write short declarative sentences. A fragment is fine when it lands: "Calm on the sideline." "Send it once. Know who saw it." "Everyone knows where to be." "Free to coach."
- Address the coach as "you". Say "families", "kids" and "coaches". Do not say "users", "athletes", "members" or "guardians".
- On adult teams, where each player gets the app themselves, say "players" and "you" instead of "families" and "your kids". Never "athletes" or "members". Code takes these words from `teamWords(kind)` in `app/utils/team-words.ts`.
- Sentence case everywhere, including buttons, tabs and headings. No exclamation marks. No emoji in the interface.
- Buttons start with a verb and run two or three words: "Schedule game", "Add contacts", "Turn on notifications", "Start free".
- An empty state says what is missing and offers the next step: "No upcoming games" with a "Schedule game" button.
- Use numerals for anything on the field: "Everyone plays 3 of 4", "Q3", "9v9".
- When something fails, say what happened and what to do next, in the same calm voice.
- Marketing pages lead with impact: what the coach gets back first, then the feature that does it ("Collect fees without chasing", not "Invoices"). No block of text runs longer than two sentences. The landing page's headline is "Coaching is the fun part. The admin isn't."; "Calm on the sideline." stays the brand tagline.

## Words that changed with the name

| Was | Now |
| --- | --- |
| AYSO Game Day | BenchTalk (one word, capital B and T) |
| For AYSO coaches | For volunteer coaches |
| AYSO fair play rules | fair-play rules (a league preset may name its league) |
| Printable AYSO game cards | Printable game cards |
| Lineups and game day for AYSO coaches. | Schedules, RSVPs and family messages for volunteer coaches. |
| Fair lineups for every quarter (as the headline) | Calm on the sideline. |
| "Game Day" as the home-screen app title | BenchTalk |

Keep the "not affiliated with" line on any page that still names AYSO or another league.

## Color

- Build every screen from `canvas` (the page), `surface` (cards and bars) and `ink` (text). Colour is the exception.
- How to pick a colour for something new is its own section: **Choosing a colour**. The ColorRoles card shows it at a glance.
- `primary` is the brand and action colour. Use it for the logo tile, the one primary Button, outgoing message bubbles, the current-tab underline and links. `brand` is an alias of it.
- `coral` is the secondary colour. It adds warmth so a page isn't all blue, and it is decoration only: eyebrows (`coral-ink`), icon tiles beside marketing points (`coral-soft` with `coral-ink`), a band behind a section (`coral-soft`), and accent shapes behind a mock-up (`coral`). Never use it on a Button, a link, the logo or a status, and never let it mean "attention".
- Give each section at most one coral moment, and keep blue for anything a person can click.
- `coral` itself is only 3.19:1 on `surface` and 2.94:1 on `canvas`: shapes and fills only, never text. Text and icons in coral are `coral-ink`. `ink` text on a `coral` fill is 5.42:1.
- The old logo red (#e03131) is retired. It was 1.25:1 from `danger`, so the logo read as an error.
- `warning` on `warning-soft` is the only warm status colour, and it means one thing: this needs the coach's attention. Use it at most once per row. `coral-ink` sits at the same lightness as `warning` and `danger`, which is one more reason coral never carries meaning.
- `success` and `danger` have the same lightness. Never let colour alone carry the meaning; pair each with a word or an icon.
- `pitch` and `pitch-dark` draw the field in lineup views. The only other place they appear is an avatar gradient. No grass green or referee yellow in the brand.
- `game` (plum) and `practice` (teal) are event types: the date tile, the card's edge and the type label of an EventRow. They are the only kinds of thing with colours of their own; see **Choosing a colour**, Types.
- Set secondary text in `muted`. `subtle` is the lightest grey allowed for text (4.99:1 on `surface`): placeholders, timestamps, disabled labels. Nothing lighter carries words.
- `line-strong` is too faint (1.62:1) to mark a control on its own. A secondary Button and an idle FilterPill are recognised by their label and shape, so always give them both. Inputs and checkboxes use `field` (3.46:1), the one border that marks a control without help.
- There is one theme, light. Do not invent a dark theme screen by screen; add it here first.

## Type

- Two families. `display` (Barlow Semi Condensed, bold) is the scoreboard voice: headlines, the team name and the wordmark. `sans` (Geist) is everything else.
- Use the display family only at 20px and above, only in bold, and never for a sentence longer than a headline.
- Marketing pages use `display-hero` once and `display-section` per section, with a `lead` paragraph in `muted` beneath.
- Inside the app the page title is `display-title`; card and row titles are `body-strong`; controls are `label`; chips are `caption`.
- Anything a parent has to read is `body` (16px) or larger. `small` and `caption` are for metadata, never for a message or an instruction.
- An eyebrow above a headline is `label` in `coral-ink`: "For volunteer coaches".
- Both families are hosted on Google Fonts. Load Geist at 400 and 600 and Barlow Semi Condensed at 700; no other weights are used.

## Shape and space

- Every distance is a multiple of 4px (`space-1`). Reach for the named steps before inventing one.
- Radius says what a thing is: chips `radius-md`, buttons and tiles `radius-lg`, the segmented track `radius-xl`, cards and message bubbles `radius-2xl`. Only FilterPill is fully round.
- Controls come in three heights: `control-sm` in the header and for filters, `control-md` inside the app, `control-lg` on marketing pages and for sideline actions.
- Lay content out as one column of Cards on `canvas`. On a phone, cards run nearly edge to edge.

## Edges, shadows and focus

- App cards have no border and no drop shadow. Their edge is `shadow-outline`.
- `shadow-raised` is for marketing mock-ups and things that float. Never stack it on `shadow-outline`.
- Keyboard focus is a solid 2px `primary` ring with a 2px gap (`shadow-focus`). Never remove it.
- Bars (header, Tabs) are `surface` with a 1px `line` bottom border.

## Logo

The mark in **Logos** is final: `benchtalk-mark.svg`.

- The idea: a bench whose backrest is a speech bubble, the bubble's tail bracing the seat. One solid shape in `on-primary` on a `primary` tile.
- In the header use the Wordmark component: the 32px tile, 8px, then "Bench" in `ink` and "Talk" in `primary`.
- The mark has no small details, so it holds up at 16px. Favicons use `benchtalk-glyph.svg` (the bench alone, `primary` on a clear ground, white in dark mode).
- App and Home Screen icons come from `benchtalk-app-icon.svg`: a full-bleed `primary` square that iOS and Android round for you. Never bake rounded corners into an app icon.
- Keep clear space of one quarter of the tile's width on every side.
- Do not recolour the tile outside `primary` and `ink`, add a ball, whistle or mascot, tilt it, or place the two-tone wordmark on a dark ground.
- The soccer-ball tile belongs to AYSO Game Day and is retired, as is the earlier bench concept with three chat dots.

## Iconography

- Icons are Phosphor, drawn with `currentColor` on a 256 grid: regular weight when idle, fill weight for the current tab.
- 20px in the header and Tabs, 16px inside a Button, 20px inside a 40px `primary-soft` icon tile for empty states and rows.
- Icons sit beside a label. An icon-only button needs an accessible name and a 44px target.
- Sport icons (a ball, a goal) appear only where the feature is about that sport, never as brand decoration.
