---
'@oztix/roadie-core': patch
---

`parseDatePhrase` reads "next may", "in may", "last may" and "this may" as that month. `describeDateRange` reads a plain-date end beside a timed start as the date alone, where it said 11:59pm, and `describeDelta` says "no change" for a change that rounds to nothing, where it said "down 0".
