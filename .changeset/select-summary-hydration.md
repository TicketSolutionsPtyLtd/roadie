---
'@oztix/roadie-components': patch
---

A multiple `Select` with a value now shows its "+2" count in the server's first paint, so the summary no longer changes width as the page hydrates. It uses the inline script `Kbd` and `DateTime` use, with the nonce from `RoadieProvider`. Without scripts, the summary truncates as before.
