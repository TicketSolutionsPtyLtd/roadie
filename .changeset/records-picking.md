---
'@oztix/roadie-components': minor
---

Records can pick: `useRecords({ selectable: 'pick', selectionLimit })` makes a list, table, grid or board a picker for records that become the screen's output, such as events to feature. Picking is always in Select mode, with no Select, Select all or bulk bar, and keeps picks a search, filter, page or server refetch hides. At `selectionLimit` the records not picked are `aria-disabled`, and a limit of 1 swaps the pick. `Records.Select` shows the count, such as "3 of 6 chosen", which toggles a Chosen view of only the picks, with a Chosen chip in `Records.Search`. `useRecords` returns `picking`, `selectionLimit`, `atLimit`, `canPick`, `showChosen` and `setShowChosen`. `selectionLimit` also caps a bulk selection: the page checkbox selects up to it, and Select all is off.
