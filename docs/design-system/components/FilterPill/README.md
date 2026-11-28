# FilterPill

A row of pills that narrows the list below it. The only fully round control in the system.

- Selected: `ink` fill, `on-primary` text. Idle: `surface` fill, `ink` text, 1px `line-strong` border.
- You provide short labels and which pill is pressed. The first pill is always "All".
- One pill is selected at a time; choosing one deselects the others.
- Pills filter; they never navigate and never trigger an action.
- 36px tall (`control-sm`) with an 8px gap. Let the row scroll sideways on a phone rather than wrap.
