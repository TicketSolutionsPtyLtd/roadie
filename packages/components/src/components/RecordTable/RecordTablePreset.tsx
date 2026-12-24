'use client'

import { useMemo } from 'react'

import { cn } from '@oztix/roadie-core/utils'

import {
  Records,
  type RecordsAction,
  type RecordsBulkAction,
  type RecordsHeaderProps
} from '../Records'
import type { GroupHeadingLevel } from '../Records/RecordGroupSection'
import { type UseRecordsOptions, useRecords } from '../Records/useRecords'
import type { RecordTableNarrowLayout } from './narrow'
import { tableLayout } from './tableLayout'
import type { RecordTableColumn } from './types'

export type RecordTableProps<Row extends object> = UseRecordsOptions<Row> & {
  columns: readonly RecordTableColumn<Row>[]
  /** Accessible name for the table. */
  caption?: string
  /** Names the search field too, unless `searchLabel` is given. @default 'Search and filter' */
  searchPlaceholder?: string
  /** Names the search field when its placeholder doesn't. */
  searchLabel?: string
  /** The key that focuses the search, a `KeyboardEvent.key` value such as `/`, or `false` for none. @default '/' */
  searchFocusShortcut?: string | false
  /** @default [25, 50, 100] */
  pageSizes?: number[]
  /** Turns on selection and shows the bulk actions once something is selected. */
  bulkActions?: readonly RecordsBulkAction[]
  /** Act on everything the search and filters match, with nothing selected, such as an export. Shown at the end of the toolbar. */
  actions?: readonly RecordsAction<Row>[]
  /** Handlers for saved views: a strip saves or resets changes to the `baseline`, and the View drawer renames, duplicates, sets as default or deletes it. The app keeps the views. */
  viewActions?: RecordsHeaderProps['viewActions']
  /**
   * How the table shows its records under 40rem. Defaults to cards when a column is a `detail`, else list rows.
   * @deprecated Cards leave RecordTable at the next major; for cards, use `RecordGrid`.
   */
  narrow?: RecordTableNarrowLayout
  /** Scrolls the rows in their own box this tall, any CSS length. */
  maxHeight?: string
  /** Fills its parent's height and scrolls both ways inside, like `maxHeight`. The parent needs a definite height, such as `Pane.Body`. */
  fill?: boolean
  /** Heading level of the outermost group titles, with one level down for each group inside, to h6. Set it to one below the heading over the records. @default 2 */
  groupHeadingLevel?: GroupHeadingLevel
  className?: string
}

/** Records in a table with the standard toolbar, pagination and status. */
export function RecordTable<Row extends object>({
  columns,
  caption,
  searchPlaceholder,
  searchLabel,
  searchFocusShortcut,
  pageSizes,
  bulkActions,
  actions,
  viewActions,
  narrow,
  maxHeight,
  fill,
  groupHeadingLevel,
  className,
  ...options
}: RecordTableProps<Row>) {
  const hasBulkActions = bulkActions !== undefined && bulkActions.length > 0
  const records = useRecords({
    ...options,
    selectable: options.selectable ?? hasBulkActions
  })
  const layouts = useMemo(
    () => [tableLayout(columns, { narrow })],
    [columns, narrow]
  )
  return (
    <Records.Root
      records={records}
      layouts={layouts}
      caption={caption}
      // Set here too, so a server render already fills.
      data-pane-fill={fill || undefined}
      className={cn(fill && 'flex h-full min-h-0 flex-col', className)}
    >
      <Records.Header
        searchPlaceholder={searchPlaceholder}
        searchLabel={searchLabel}
        searchFocusShortcut={searchFocusShortcut}
        actions={actions}
        viewActions={viewActions}
      />
      <Records.Content
        maxHeight={maxHeight}
        fill={fill}
        groupHeadingLevel={groupHeadingLevel}
      />
      <Records.Pagination pageSizes={pageSizes} />
      <Records.Status />
      {hasBulkActions && <Records.BulkActions actions={bulkActions} />}
    </Records.Root>
  )
}
RecordTable.displayName = 'RecordTable'
