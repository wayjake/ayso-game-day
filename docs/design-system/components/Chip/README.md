# Chip

One or two words of metadata beside a title. Chips label things; they are never buttons.

- **Neutral** `bt-chip`: `surface-2` fill, `muted` text. Age group, season.
- **Primary** `bt-chip bt-chip-primary`: `primary-soft` fill, `primary-ink` text. The one fact that defines the item (game format).
- **Warning** `bt-chip bt-chip-warning`: the attention accent. "Reply waiting", "Screen on". At most one per row.
- **Success** and **Danger**: delivery and error states. They sit at the same lightness, so the word must say which it is; never rely on colour.
- RSVPs: yes is success, "haven't answered" is warning, maybe and no are neutral. A family that answers no has done what was asked, so no is never danger.
- A change a family must not miss ("Moved", "New time") is a primary chip, not blue text: plain `primary` text means a link.
- You provide the text. 20px tall, `caption` type, `radius-md`. No icons, no close button.
- If it needs a sentence, it is not a chip; use helper text in `small`.
