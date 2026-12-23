---
'@oztix/roadie-core': patch
'@oztix/roadie-charts': patch
---

Compact money in another currency ends in the house `k` or `m`, so a chart reads `NZD 1.2m` beside `$1.2m`. It read `NZD 1.2M`. `currencyFormat({ compact: true })` keeps Intl's capital.
