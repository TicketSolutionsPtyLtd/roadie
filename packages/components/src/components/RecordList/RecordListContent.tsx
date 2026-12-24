'use client'

import { useMemo } from 'react'

import { gridParts } from '../RecordGrid/parts'
import {
  NarrowSkeleton,
  RecordTableNarrowRows
} from '../RecordTable/RecordTableNarrowRows'
import { groupFields, runFields } from '../Records/groupBy'
import { groupRecordsBy, groupsOnPage } from '../Records/groups'
import type { RecordsContentProps } from '../Records/layouts'
import {
  RecordsLayoutFrame,
  RecordsLayoutState,
  useRecordsLayout
} from '../Records/useRecordsLayout'
import { useSelectModeLayout } from '../Records/useSelectModeLayout'
import type { ListLayoutConfig } from './types'

export type RecordListContentProps = RecordsContentProps & {
  config: ListLayoutConfig
}

export function RecordListContent({
  className,
  maxHeight,
  fill = false,
  config
}: RecordListContentProps) {
  const frame = useRecordsLayout({ fill, maxHeight })
  const { records, caption, boxed, state, partial } = frame
  const { fields, view, range } = records
  const parts = useMemo(
    () => gridParts(config, fields, view.layout, 'list'),
    [config, fields, view.layout]
  )
  const grouping = useMemo(
    () => groupFields(fields, view.layout),
    [fields, view.layout]
  )
  const { rows, matchingRows } = records
  // A server sorts by the groups first, so a title goes where one starts.
  const runs = useMemo(() => {
    const sorted =
      records.mode === 'browser' ? [] : runFields(fields, view.layout)
    return sorted.length > 0 ? sorted : undefined
  }, [records.mode, fields, view.layout])
  // A view of another layout, such as a table's, pages its records before
  // grouping them, so its groups cover that page. Its range stays ungrouped.
  const isList = view.layout.type === 'list'
  const groupsEvery = records.mode === 'browser' && isList
  const sortedByServer = records.mode !== 'browser' && isList
  const { pageSize } = records.position
  const start = frame.firstIndex - 1
  const groups = useMemo(() => {
    if (grouping.length === 0 || range || sortedByServer) return undefined
    return groupsEvery
      ? groupsOnPage(groupRecordsBy(matchingRows, grouping), start, pageSize)
      : groupRecordsBy(rows, grouping)
  }, [
    grouping,
    range,
    sortedByServer,
    groupsEvery,
    matchingRows,
    rows,
    start,
    pageSize
  ])
  // Rows have no checkboxes, so the list selects only through Select mode.
  const selecting = useSelectModeLayout(true)

  const body =
    state === 'loading' ? (
      <NarrowSkeleton
        parts={parts}
        layout='list'
        size={records.position.pageSize}
      />
    ) : state ? (
      <RecordsLayoutState key={frame.stateKey} kind={state} records={records} />
    ) : (
      <RecordTableNarrowRows
        rows={records.rows}
        groups={groups}
        groupHeadings
        runs={runs}
        parts={parts}
        layout='list'
        bleed={!boxed}
        timeZone={records.timeZone}
        caption={caption}
        busy={frame.busy}
        firstIndex={partial ? frame.firstIndex : undefined}
        setSize={partial && !range ? records.resultCount : undefined}
        selecting={selecting}
        isSelected={frame.isSelected}
        onToggle={frame.toggleRow}
        rowActions={frame.rowActions}
        getRowHref={records.getRowHref}
        range={range}
        row={records.position.row}
        onRow={records.setRow}
      />
    )

  return (
    <RecordsLayoutFrame
      frame={frame}
      slot='record-list'
      fill={fill}
      maxHeight={maxHeight}
      className={className}
    >
      {body}
    </RecordsLayoutFrame>
  )
}
RecordListContent.displayName = 'RecordListContent'
