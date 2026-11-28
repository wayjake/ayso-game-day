# Tabs

The team's main sections, on a `surface` bar under the team name.

- Idle tabs are `muted`; the current one is `ink` with a 2px `primary` underline that sits on the bar's `line` border.
- You provide the labels (one word each), an optional 20px leading icon, and `aria-current="page"` on the current tab.
- The icon is outlined when idle and filled when current.
- Five tabs at most. On a phone the bar scrolls sideways; it never wraps and never collapses into a menu.
- Tabs switch sections of a team. For two views of the same list use SegmentedControl; for narrowing a list use FilterPill.
