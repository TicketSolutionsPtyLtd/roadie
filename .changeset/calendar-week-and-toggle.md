---
'@oztix/roadie-components': patch
---

Calendar:

- A week view with no chosen day waits for the client to know today, as month view does. It showed the month's first week, then jumped to today's.
- The view toggle sits beside the arrows at the end of the header, so it stays put as the view changes. With several months it moved.
- A key that takes focus into another month is announced once, by the focused day's own label. The arrow buttons, the selects and swiping still say the month.
