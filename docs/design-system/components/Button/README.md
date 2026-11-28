# Button

One `primary` button per view, for the thing the screen is for; everything else is secondary or ghost.

- **Primary** `bt-btn`: `primary` fill, `on-primary` label, `primary-hover` on hover. No border.
- **Secondary** `bt-btn bt-btn-secondary`: `surface` fill, `ink` label, 1px `line-strong` border.
- **Ghost** `bt-btn bt-btn-ghost`: no fill, `muted` label. Header and low-stakes actions ("Log out").
- **Danger** `bt-btn bt-btn-danger`: `danger` fill, `on-primary` label (5.63:1). Only the last step of something that cannot be undone: "Delete game" in the confirm sheet. The button that opens that sheet is secondary or ghost. It has no hover shade yet, so the fill holds.
- **Disabled** (`disabled` on any variant): `surface-2` fill, `subtle` label, no border. Never a faded `primary`: half-strength blue still reads as tappable. This is the system's choice; the source dims with opacity.
- Sizes: `bt-btn-sm` 36px (`control-sm`), default 40px (`control-md`), `bt-btn-lg` 48px (`control-lg`). Use large for marketing pages and for anything tapped on the sideline.
- You provide the label and, optionally, one leading icon at 16px with a `space-2` gap.
- Labels are verb first, sentence case, two or three words: "Schedule game", "Add contacts", "Turn on notifications". No exclamation marks.
- Radius is always `radius-lg`. Buttons are never pills; pills are filters.
- The hover fills on secondary and ghost (`surface-2`) are this system's choice; the source site only defines a hover for primary.
