# 0018 Choosing records is selection with a limit

## Context

Apps need to pick a few records out of thousands, with search and filters,
such as the events an email features (INNO-1487). Selection was built for
bulk actions: it needed Select first, offered Select all and a bulk bar,
dropped picks a search hid, and had no limit. A Combobox can't filter or page
on a server, and a picker built in one app would be copied by the next.

## Decision

Choosing records is the records' own selection, not a separate mode:
`useRecords({ selectable: 'always', selectionLimit })`, so a table, list,
grid and board each choose, as [0016](0016-records-group-by.md) has one
setting mean the same in every layout. `'always'` only shows every checkbox
from the start, with no Select or Done, and keeps what a search, filter, page
or server refetch hides selected. It uses the word "selected" and the
selection bar, as bulk actions do: the bar holds the count ("3 selected"),
a View selected item in the count's menu, which shows only the selected
records, and a note under the count for
the limit or for selected records a search hides. Every product we reviewed
says "selected", and none counts against a limit ("3 of 6"), so the limit
goes in the app's prompt and the bar says only when it's reached. At a
limit, a further selection is refused, the records not selected are
`aria-disabled`, and a tap on one says why; a limit of 1 swaps. A server gets
the selection View shows as `RecordsRequest.ids`, a top-level key, so the
request stays version 1.

## Consequences

A layout that selects honours `'always'` through `selecting`, `canSelect`
and the selection bar, and never adds its own picker. A server adapter reads
`ids`; one that ignores it shows every record in View. `RecordSelection` is
unchanged, and `'always'` never produces `allMatching`. Bulk selection
works the same way: a search keeps the selected ids it hides, the bar says
how many, View shows them, and an action acts on every one, with its confirm
saying how many are hidden. Only a select all drops when the search changes,
as it named the search it was taken on. A limit in bulk mode caps the page checkbox and turns Select all off.

## Links

- INNO-1487, data blocks in email designs
- [RecordList, Choosing records](../src/app/components/record-list/page.mdx)
- `packages/components/src/components/Records/useRecords.ts`
