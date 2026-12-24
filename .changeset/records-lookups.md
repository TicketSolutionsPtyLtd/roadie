---
'@oztix/roadie-core': minor
'@oztix/roadie-components': minor
---

A Records field can look up its values elsewhere. On an option or location field, `loadOptions(text, { signal })` finds options as you type in `Records.Search`, and `resolveLabels(ids, { signal })` names the ids in chips and rows, in one call for those shown. Links and saved views keep the ids.

`describeRecordFilter` takes `labelOf(field, value)` to name such ids. `QueryField` takes `suggestionsKey`, which asks `suggest` again for the same text, and a chip takes `loading`.
