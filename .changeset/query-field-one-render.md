---
'@oztix/roadie-components': patch
---

QueryField, and so `Records.Search`, renders once for each key typed rather than three times when `suggest` returns its suggestions directly. Once a `suggest` has answered without a promise, QueryField calls it while rendering, so keep it free of side effects, such as setting state. A `suggest` that returns a promise is asked in an effect, as before.
