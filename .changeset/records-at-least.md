---
'@oztix/roadie-core': minor
'@oztix/roadie-components': minor
---

Breaking: every `RecordsRequest` now sends `version: 2`, as Records number and money fields filter by at least and at most. `RecordFilter` gains the `gte` and `lte` operators, matched in the browser and by the Meilisearch and Elasticsearch adapters. Typing `capacity >= 100`, `capacity at least 100`, or `capacity 100+` reads as at least, and `<=`, `at most`, or `up to 100` as at most.

**Upgrade the server first.** `RECORDS_REQUEST_VERSION` is now 2. A server that checks the version, or validates against the version 1 schema, refuses it until it accepts version 2 and the two operators. `toMeilisearch`, `toElasticsearch`, and the request's JSON Schema read versions 1 and 2, so an upgraded server still answers an older app. Saved views and links keep their version and format, but an older release can't read one that uses the new operators.
