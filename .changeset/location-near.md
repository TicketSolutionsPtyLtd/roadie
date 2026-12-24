---
'@oztix/roadie-core': minor
'@oztix/roadie-components': minor
---

Records filter by distance from a place. Give a location field a `coordinatesKey`, the row key holding its `{ lat, lng }`, and give its places a `lat` and `lng`. The search then offers **is near**, and reads `near brisbane`, `near brisbane 10 km`, and `10 km from brisbane`. The new `near` operator matches in the browser and through the Meilisearch and Elasticsearch adapters. Each needs the point in its index: [Places on any backend](https://ticketsolutionsptyltd.github.io/roadie/foundations/records#places-on-any-backend) says where.

It's part of version 2 of `RecordsRequest`, so a server that reads version 2 needs to accept `near` before a field gets a `coordinatesKey`. A field without one works as it did. An older release can't read a saved view or link that uses `near`.
