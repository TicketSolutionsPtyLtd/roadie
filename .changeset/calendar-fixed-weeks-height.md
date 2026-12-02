---
'@oztix/roadie-components': patch
---

Fix `Calendar` with `fixedWeeks` changing height between months. A sixth week that fell wholly in the next month collapsed unless `showOutsideDays` was set, so a five-week month sat one row shorter than a six-week one, and a calendar with no `today` could shrink after hydration. Every week now keeps its row.
