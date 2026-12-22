---
'@oztix/roadie-components': patch
---

QueryField renders once for each key typed rather than three times when `suggest` returns its suggestions directly, after the first key. `Records.Search` renders less too. Once a `suggest` has answered without a promise, QueryField calls it while rendering for the next text, so keep it free of side effects, such as setting state or fetching. A `suggest` that always returns a promise is asked in an effect, as before.
