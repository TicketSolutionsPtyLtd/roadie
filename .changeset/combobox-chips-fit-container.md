---
'@oztix/roadie-components': patch
---

Fix a multiple `Combobox` or a `QueryField` growing wider than its container when a chip's label is long. Inside a `Field` in a `Dialog`, a long chip pushed the field past the dialog's edge; the chip now truncates and the field keeps the dialog's width. Apps that added `min-w-0` to `Combobox.InputGroup` or `QueryField` to work around this can remove it.
