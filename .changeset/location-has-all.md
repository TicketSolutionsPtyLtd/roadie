---
'@oztix/roadie-core': minor
---

A location field no longer takes `has-all`, even with `multiple`, as the docs already said. A saved view that holds one fails `validateRecordView`, and a URL that holds one opens the fallback view. A list that gets one in its view or `scope` skips the filter, so it shows more records, and marks its chip.
