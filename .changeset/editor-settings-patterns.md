---
'@oztix/roadie-editor': minor
---

Add settings patterns for an app's blocks in the `blocks` editor.

- An app block shows a label above it while it's hovered or selected: its name, a status from the new `EditorBlock.status`, and Settings. An email section's Settings pill is the same component.
- `EditorBlock.content` decides from its attrs what the editor shows for it: its view (`filled`), a placeholder with a label such as "Filled per recipient" (`dynamic`), or a prompt with Open settings (`empty`). The label, placeholder, and prompt are never saved or rendered.
- A `choice` option takes an `icon` and a `description`. Once an option has a description, the choice shows as a list of rows that act as a radio group: a click picks a row, and the arrows, Home and End pick as they move.
- A new `records` setting picks records from the app's `data` and saves their ids. The drawer lists the ones chosen, to remove or reorder, and Choose opens a searchable `RecordList` in its place, picking up to `max`. Done keeps the picks; Back or Escape drops them.
