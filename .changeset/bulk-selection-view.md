---
'@oztix/roadie-components': minor
---

Bulk selection keeps what a search hides, as choosing records does. A search or filter change keeps the selected ids, the selection bar says "2 hidden by search" under the count, View beside the count shows only the selected records, and a bulk action acts on every selected record, with its confirm saying how many are hidden. `selectedCount` now counts every selected id. A select all still drops when the search changes.
