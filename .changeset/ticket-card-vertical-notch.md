---
'@oztix/roadie-components': patch
---

A raised ticket `Card` stacked with `direction='vertical'`, or on `direction='auto'` when it's narrow enough to stack, and a normal one on hover, no longer casts its shadow down its sides across the mouth of each notch, as long as `Card.Footer` is among its first six parts. On a vertical ticket with a footer, the card is now `position: relative` and isolated, and each part clips its own content rather than the card clipping them all, as on a horizontal ticket. So an absolutely positioned child now positions against the card, content that straddles the join is clipped by its part, and nothing inside the card stacks above the cards after it.
