---
'@oztix/roadie-components': patch
---

Fix a click in a text field inside a `Sortable.Item` in Firefox. The caret jumped to the end of the field and its text couldn't be selected, because the item around it is draggable. A press on a field now makes the item undraggable until the next press, with a handle or with `dragFrom='item'`.
