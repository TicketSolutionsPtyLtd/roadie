---
'@oztix/roadie-editor': minor
---

An app block's React view gets `editable`, false in a read-only or disabled editor, and renders again as it changes. Pass it to the view's inputs, as `readOnly={!editable}`, so they no longer look editable where typing does nothing.
