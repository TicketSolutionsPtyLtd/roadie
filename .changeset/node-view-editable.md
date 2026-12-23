---
'@oztix/roadie-editor': minor
---

An app block's React view gets `editable`, false in a read-only or disabled editor, and renders again as it changes. Pass it to the view's controls, as `readOnly={!editable}` on text fields and `disabled={!editable}` on the rest, so they no longer look editable where typing does nothing.

`editable` is required in `EditorNodeViewProps`, so code that builds those props itself, such as a test that renders a view, gets a type error until it passes one.
