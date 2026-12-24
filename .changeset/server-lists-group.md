---
'@oztix/roadie-components': minor
---

A RecordList with its records on a server groups them as they come, whether it pages or loads by range. Its request sorts by the group fields first, and a title goes above each record that starts a group, in the server's order. These titles have no count and don't collapse. A list that loads by range now offers Group by, and before it stayed ungrouped. A paged list no longer shows the page's own count beside each title. A field with `sortable: false` can't group a server list.
