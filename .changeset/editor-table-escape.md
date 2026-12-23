---
'@oztix/roadie-editor': patch
---

Escape from the table toolbar goes back to the cell without closing a dialog around the editor. The Embed button is off in a table cell, where an embed split the table in two, and `setEmbed` does nothing there.
