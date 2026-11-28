# MessageBubble

One message in a thread, on the `canvas` ground.

- **Outgoing** (the coach): `primary` fill, `on-primary` text, right-aligned.
- **Incoming** (a family): `surface` fill, `ink` text, `shadow-outline`, left-aligned.
- Text is `body` (16px), never smaller. `radius-2xl`, 4px between bubbles from the same person, 75% of the thread width at most.
- You provide the text, the direction, and a meta line in 12px `muted` under the last bubble of a run.
- The meta line states how the message travelled: "emailed to …", "push sent", "not delivered". A coach should never wonder whether a family got it.
- The day separator is uppercase `caption` in `muted`, centred.
- No avatars, reactions or read receipts by default. Add one only if it passes the feature test in the brand book.
- The outgoing bubble is recreated from a screenshot of the product, and the incoming bubble is this system's proposal; confirm both against the app's code.
