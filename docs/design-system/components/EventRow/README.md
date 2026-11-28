# EventRow

One event in a schedule: a date tile, a title, a line of where and when, and its RSVP chips. The date tile is the only thing that shows what type of event it is.

- **Practice** `bt-datetile`: `practice` fill, `on-practice` numeral, `muted` weekday. The quiet default.
- **Game** `bt-datetile bt-datetile-game`: `game` fill, `on-game` text. The heaviest thing in the list, so a parent finds Saturday first.
- **Anything else** `bt-datetile bt-datetile-other`: `surface` fill with a 1px `line-strong` ring. Team photos, a party, a meeting.
- The title says the type in words as well: "Practice", "vs Rockets" at home, "at Rockets" away. The tile never carries it alone.
- Type and status are separate. A cancelled event keeps its tile, strikes its title in `muted` (`data-cancelled` on the row) and gets a `danger` Chip that says "Cancelled".
- RSVP chips sit on the right: yes is `success`, "haven't answered" is `warning`, maybe and no are neutral. At most one `warning` per row.
- Today is a heading above the rows ("Today", "This week"), never a tile colour.
- You provide the weekday, the date, the title, the detail line and the chips. The tile is 48px (`control-lg`) with `radius-lg`; the numeral is the display face at 20px.
- In a month grid the same types are dots: `bt-dot bt-dot-game` is solid, `bt-dot` (practice) is a hollow `muted` ring.
- Never tint a tile with `primary`, `success`, `warning` or `coral`. A fourth type gets an icon in the outlined tile, not a new colour.
