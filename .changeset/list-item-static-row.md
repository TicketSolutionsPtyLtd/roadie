---
'@oztix/roadie-components': minor
---

Breaking: a `List.Item` with neither `href` nor `onClick` now renders a static row instead of a `<button>`. It doesn't hover, take focus, or announce itself as a button, and a control in its slots, such as a `NumberField`, is no longer nested in a button. Use it for rows that only show something, such as an order line, a fee, or a fact.

A row you meant to be clickable needs an `onClick` (or an `href`) to stay a button. A static row ignores `chevron` and `current`, since both promise an action, and warns in development when either is set.
