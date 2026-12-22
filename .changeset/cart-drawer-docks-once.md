---
'@oztix/roadie-widgets': patch
---

The cart drawer closes straight to its docked height. It used to measure its header and footer while they were still shrinking, so `--cart-drawer-height` and `onHeightChange` reported heights it only passed through, and in React the close could take twice as long on a slow device. A Vue drawer first drawn open no longer stops a few pixels off its docked height.
