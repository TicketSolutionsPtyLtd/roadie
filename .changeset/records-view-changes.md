---
'@oztix/roadie-components': minor
---

Records: a strip under the header offers Save, Save as new, and Reset while a saved view has changes, and the View drawer renames, duplicates, sets as default, or deletes the view. `viewActions` takes two new handlers, `onDuplicate` and `onSetDefault`. In a header of your own, use the new `Records.ViewChanges`, and pass the other handlers to `Records.View`. `viewActions.className` now styles the strip. The standard header no longer shows the open view's name, so title the page or pane with it.
