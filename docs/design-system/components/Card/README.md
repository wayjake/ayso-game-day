# Card

The white surface every block of content sits on, over the `canvas` page.

- `surface` fill, `radius-2xl`, 20px padding (`space-5`), edged by `shadow-outline`. No border and no drop shadow inside the app.
- `bt-card-raised` (32px padding, `shadow-raised`) is for marketing mock-ups only.
- You provide a title in `body-strong`, content, and at most one primary button.
- **Empty state**: a 40px `primary-soft` icon tile, a title, one line in `small` that says what to do, and the button that does it. Every empty state offers its next step.
- Cards stack in one column. Do not nest a card in a card, and do not colour a card's edge to show status; use a Chip.
- A highlighted card in a set takes `shadow-focus` in place of the outline.
