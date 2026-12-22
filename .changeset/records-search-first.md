---
'@oztix/roadie-components': minor
---

Records take `empty`, a node shown in place of "No records yet", such as with a button that adds the first one.

`searchFirst` lists nothing until people search or add a filter, for a list too long or too private to browse. While it waits, `records.idle` is true, the count, paging, totals, and Select all hide, actions on every match are disabled, and `loadRange` isn't called.
