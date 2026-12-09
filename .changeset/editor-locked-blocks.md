---
'@oztix/roadie-editor': minor
---

Add `lock` to the `email` preset's top-level blocks, so an app can supply a footer, or any block, that the email can't lose. `lock: 'remove'` keeps the block in place: it can't be deleted, moved, duplicated, or turned into another block, and a section's Settings has no Show to, while what's in it stays editable. `lock: 'all'` freezes what's in it too. Inside a `'remove'` block, any block can take `lock: 'all'`, so a footer can fix its legal line and unsubscribe link while its address stays editable.

A key, selection, drop, or paste that would remove a locked block, or change a frozen one, does nothing. A copy pasted back in is an ordinary block. Import, In place of the whole email, keeps the locked blocks, leading ones first and the rest last. A locked section's toolbar shows Locked, and its block menu's Move up, Move down, Duplicate, and Delete are disabled. A new `value` from the app loads as it is. `migrate` keeps `lock` only on a top-level block, and `'all'` only inside a top-level `'remove'` block. `renderEmail` and the other renderers write nothing for it. `EditorLock` is exported from `@oztix/roadie-editor/schema`.
