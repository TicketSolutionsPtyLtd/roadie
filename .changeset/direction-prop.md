---
'@oztix/roadie-components': minor
---

`Separator`, `Sortable`, and `Toolbar` take `direction`, the name every other component uses for the way its items run. `orientation` still works on all three, is deprecated, and will be removed in v3.0.0. Replace `orientation='vertical'` with `direction='vertical'`. `ScrollArea.Scrollbar` keeps `orientation`.
