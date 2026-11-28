# EventRow

One event in a schedule: a date tile, a title, a line of where and when, and its RSVP chips. The date tile is the only thing that shows what type of event it is.

- **Practice** `bt-datetile`: `practice-soft` fill, `practice-ink` numeral and weekday. The pale one.
- **Game** `bt-datetile bt-datetile-game`: solid `game` (plum) fill, `on-game` text. The heaviest thing in the list, so a parent finds Saturday first.
- In a card, a 4px edge down the left in `game` or `practice`, and the type label ("Game", "Practice") with its icon in the same colour. The edge never shows the type alone: the tile and the label are always there.
- **Anything else** `bt-datetile bt-datetile-other`: `surface` fill with a 1px `line-strong` ring. Team photos, a party, a meeting.
- The title says the type in words as well: "Practice", "vs Rockets" at home, "at Rockets" away. The tile never carries it alone.
- Type and status are separate. A cancelled event keeps its tile, strikes its title in `muted` (`data-cancelled` on the row) and gets a `danger` Chip that says "Cancelled".
- RSVP chips sit on the right: yes is `success`, "haven't answered" is `warning`, maybe and no are neutral. At most one `warning` per row.
- Today is a heading above the rows ("Today", "This week"), never a tile colour.
- You provide the weekday, the date, the title, the detail line and the chips. The tile is 48px (`control-lg`) with `radius-lg`; the numeral is the display face at 20px.
- In a month grid the same types are dots: `bt-dot bt-dot-game` is solid, `bt-dot` (practice) is a `practice` ring.
- Never tint a tile with `primary`, `success`, `warning` or `coral`. A fourth type gets an icon in the outlined tile, not a new colour: only games and practices have colours of their own.
