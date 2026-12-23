---
'@oztix/roadie-components': minor
---

QueryField renders once for each key typed rather than three times when `suggest` returns its suggestions directly, after the first key. `Records.Search` renders less too.

**Check your `suggest`:** it now runs during a render. Once a `suggest` has answered without a promise, QueryField calls it while rendering for the next text, so one that sets state gets a React warning. Keep it free of side effects, such as setting state or fetching. A `suggest` that always returns a promise is asked in an effect, as before.
