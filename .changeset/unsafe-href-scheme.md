---
'@oztix/roadie-core': minor
---

Add `unsafeHrefScheme` to `@oztix/roadie-core/utils`. It returns the unsafe protocol (`javascript:`, `data:`, `vbscript:`, `blob:`, or `file:`) an `href` uses after stripping the control and whitespace characters browsers ignore, or `null` when the protocol is safe.
