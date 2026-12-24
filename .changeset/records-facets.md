---
'@oztix/roadie-core': minor
'@oztix/roadie-components': minor
---

Records show how many records hold each value as people pick a filter. In the browser they're counted for you, and a value no record holds is no longer offered. With server data, the request's new `facets` names the fields to count, and `facets` on `useRecords`, `RecordTable`, or a range's result takes the values and counts, so a field needs no `options`. They stay for another page of the same search, and clear when a new search's answer has none. Pass `facets={false}` for no counts.

`toMeilisearch` takes `except`, as `toElasticsearch` does, to count a field without its own filters. A `RecordOption` and a `QueryField` suggestion take a `count`.

A counted option's accessible name includes its count, such as "On sale 42", so a test that finds one by its exact name needs updating.
