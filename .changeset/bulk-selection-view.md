---
'@oztix/roadie-components': minor
---

Breaking: bulk selection keeps what a search hides, as choosing records does. A search or filter change keeps the selected ids, the selection bar says "2 hidden by search" under the count, and the count is now a menu in every selection bar: View selected shows only the selected records, then Select all and Clear selection, which replace the floating bar's own Select all button and Clear icon. A bulk action acts on every selected record, with its confirm saying how many are hidden. `selectedCount` now counts every selected id, a hidden one too. A server handling a bulk action should act on every id it's given, not only those its `query` still matches. A select all still drops when the search changes, and so do the ids a new `scope` hides.
