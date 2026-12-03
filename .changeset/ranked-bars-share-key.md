---
'@oztix/roadie-charts': patch
---

RankedBars' table keeps a data field named `share` (its value or its reference) apart from the computed Share column. The Share column takes a key the data doesn't use, as DonutChart's already did, so neither value overwrites the other.
