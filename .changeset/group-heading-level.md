---
'@oztix/roadie-components': minor
---

Records.Content, RecordList, RecordGrid, RecordTable, and RecordCalendar take `groupHeadingLevel`, the heading level their group titles start at, so they can follow the page's own headings. Groups inside go one level down each, to h6. Titles still start at h2 without it, and their size doesn't change.
