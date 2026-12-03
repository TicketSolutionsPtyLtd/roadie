---
'@oztix/roadie-components': minor
---

Breaking: bulk selection keeps what a search hides, as choosing records does. A search or filter change keeps the selected ids, the selection bar says "2 hidden by search" under the count, View beside the count shows only the selected records, and a bulk action acts on every selected record, with its confirm saying how many are hidden. `selectedCount` now counts every selected id, a hidden one too. A server handling a bulk action should act on every id it's given, not only those its `query` still matches. A select all still drops when the search changes, and so do the ids a new `scope` hides.
