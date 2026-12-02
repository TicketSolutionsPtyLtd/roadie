# 0018 Picking is a selection mode in every records layout

## Context

Apps need to pick a few records out of thousands, with search and filters,
such as the events an email features (INNO-1487). Selection was built for
bulk actions: it needed Select first, offered Select all and a bulk bar,
dropped picks a search hid, and had no limit. A Combobox can't filter or page
on a server, and a picker built in one app would be copied by the next.

## Decision

Picking is a mode of the records' own selection: `useRecords({ selectable:
'pick', selectionLimit })`, so a table, list, grid and board each pick, as
[0016](0016-records-group-by.md) has one setting mean the same in every
layout. Picking is always in Select mode, with no Select, Done, Select all,
page checkbox or bulk bar. Picks stay when a search, filter, page or server
refetch hides them. At a limit, a further pick is refused and the records not
picked are `aria-disabled`, and a limit of 1 swaps the pick. The count, such
as "3 of 6 chosen", toggles a Chosen view of the picks, shown as a chip in the
search per [0013](0013-one-dropdown-for-search-and-filters.md). A server gets
the picks as `RecordsRequest.ids`, a top-level key, so the request stays
version 1.

## Consequences

A layout that selects honours picking through `selecting`, `canPick` and
`Records.Select`, and never adds its own picker. A server adapter reads
`ids`; one that ignores it shows every record in the Chosen view.
`RecordSelection` is unchanged, and picking never produces `allMatching`.
Bulk mode keeps dropping hidden picks, as an action must never act on a
record people can't see. A limit in bulk mode caps the page checkbox and
turns Select all off.

## Links

- INNO-1487, data blocks in email designs
- [RecordList, Picking](../src/app/components/record-list/page.mdx)
- `packages/components/src/components/Records/useRecords.ts`
