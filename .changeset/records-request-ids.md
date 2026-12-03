---
'@oztix/roadie-core': minor
---

`RecordsRequest` takes `ids`, the records a request is limited to, such as the picks a Chosen view shows. It stays version 1, and its JSON Schema accepts it. `toMeilisearch` turns it into an `id IN [...]` filter, on the `idKey` option's attribute, and `toElasticsearch` into an `ids` query, or a `terms` query on `idKey`.
