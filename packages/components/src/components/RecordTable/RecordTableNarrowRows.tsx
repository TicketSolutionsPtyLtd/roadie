'use client'

import {
  type ReactNode,
  type RefObject,
  useCallback,
  useMemo,
  useRef
} from 'react'

import { cn } from '@oztix/roadie-core/utils'

import { useSurface } from '../../utils/surface'
import { listGroupSectionClass, listSectionClass } from '../List/variants'
import { RecordCard } from '../Records/RecordCard'
import {
  type GroupLeaf,
  RecordGroupSection,
  RecordRunTitles,
  groupedBodyClass,
  useRecordGroups
} from '../Records/RecordGroupSection'
import {
  RecordPlaceholder,
  RecordRangeError
} from '../Records/RecordPlaceholder'
import {
  type GroupedWindow,
  useGroupRows,
  useGroupedWindow
} from '../Records/groupedWindow'
import { type RecordGroup, runsStartingAt } from '../Records/groups'
import {
  VIRTUALISE_AFTER,
  type WindowPadding,
  recordsWindow
} from '../Records/recordsWindow'
import {
  type RowSize,
  cardGap,
  cardSize,
  listRowSize
} from '../Records/rowSizing'
import {
  useHeldHeight,
  useRangeWindow,
  useRowWindow
} from '../Records/rowWindow'
import { useKeepFocusInTable } from '../Records/tableFocus'
import type {
  RecordCardParts,
  RecordsField,
  RecordsRangeState,
  RecordsRow
} from '../Records/types'
import { RecordTableListRow } from './RecordTableListRow'
import { ListPlaceContext } from './RecordTableRowPlace'
import type { RecordTableNarrowLayout } from './narrow'

type MeasureElement = (node: HTMLLIElement | null) => void

type NarrowShared = {
  parts: RecordCardParts
  layout: RecordTableNarrowLayout
  timeZone: string
  selecting: boolean
  /** Undefined when the records can't be selected. */
  isSelected?: (id: string) => boolean
  /** `order` is the on-screen order a range follows, when it isn't the rows'. */
  onToggle: (id: string, range: boolean, order?: readonly string[]) => void
  rowActions?: (row: object) => ReactNode
  getRowHref?: (row: object) => string | undefined
  /** List rows reach into the space beside the list; not in a box of their own. */
  bleed: boolean
  /** Fields a server sorted the rows by, outermost first: a title goes above each row that starts a group. */
  runs?: readonly RecordsField[]
}

type RecordTableNarrowRowsProps = NarrowShared & {
  rows: readonly RecordsRow<object>[]
  caption?: string
  busy?: boolean
  /** One-based place of the first row, when the list holds only some of its records. */
  firstIndex?: number
  /** The whole list's length, when it holds only some of its records. */
  setSize?: number
  range?: RecordsRangeState
  row?: number
  onRow?: (row: number) => void
  /** Rows under a title and count per group, in place of `rows`. Groups with no rows are left out. */
  groups?: readonly RecordGroup[]
  /** Group titles as tiers of heading by level, largest outermost, with a rule between outer groups. Otherwise every title is the quiet group title. */
  groupHeadings?: boolean
  /** Group titles stick at this `top` as their rows scroll by. */
  stickyTop?: string
}

const sizing = ({ layout, parts, runs }: NarrowShared): RowSize =>
  layout === 'cards'
    ? cardSize(parts.image !== undefined)
    : // A row under a title is taller than the rest.
      { ...listRowSize(parts), measure: runs !== undefined }

/** The titles above the row at `index`, or none. */
function titlesAt(
  { runs, bleed }: NarrowShared,
  rowAt: (index: number) => RecordsRow<object> | undefined,
  index: number
): ReactNode {
  if (!runs) return undefined
  const groups = runsStartingAt(rowAt, index, runs)
  return groups.length > 0 ? (
    <RecordRunTitles
      groups={groups}
      levels={runs.length}
      bleed={bleed}
      first={index === 0}
    />
  ) : undefined
}

export function RecordTableNarrowRows({
  rows,
  caption,
  busy,
  firstIndex,
  setSize,
  range,
  row,
  onRow,
  groups,
  groupHeadings = false,
  stickyTop,
  ...shared
}: RecordTableNarrowRowsProps) {
  const listProps = { caption, busy, cards: shared.layout === 'cards' }
  if (groups)
    return (
      <GroupedList
        groups={groups}
        headings={groupHeadings}
        stickyTop={stickyTop}
        shared={shared}
        {...listProps}
      />
    )
  if (range)
    return (
      <RangeList
        range={range}
        row={row ?? 0}
        onRow={onRow}
        shared={shared}
        {...listProps}
      />
    )
  if (rows.length > VIRTUALISE_AFTER)
    return (
      <VirtualList
        rows={rows}
        firstIndex={firstIndex}
        setSize={setSize}
        shared={shared}
        {...listProps}
      />
    )
  return (
    <NarrowList {...listProps}>
      {rows.map((record, index) => (
        <NarrowRow
          key={record.id}
          shared={shared}
          record={record}
          posInSet={firstIndex === undefined ? undefined : firstIndex + index}
          setSize={setSize}
          titles={titlesAt(shared, (at) => rows[at], index)}
        />
      ))}
    </NarrowList>
  )
}

function NarrowRow({
  shared,
  record,
  posInSet,
  setSize,
  measureElement,
  index,
  titles
}: {
  shared: NarrowShared
  record: RecordsRow<object>
  posInSet?: number
  setSize?: number
  measureElement?: MeasureElement
  /** The window's index, when it measures its rows. */
  index?: number
  /** Titles of the groups that start at this row. */
  titles?: ReactNode
}) {
  const props = {
    id: record.id,
    selected: shared.isSelected?.(record.id),
    selecting: shared.selecting,
    onToggle: shared.onToggle,
    rowActions: shared.rowActions,
    href: shared.getRowHref?.(record.row),
    timeZone: shared.timeZone,
    parts: shared.parts
  }
  if (shared.layout === 'list')
    return (
      <ListPlaceContext
        value={{ posInSet, setSize, titles, measureElement, index }}
      >
        <RecordTableListRow {...props} row={record.row} bleed={shared.bleed} />
      </ListPlaceContext>
    )
  return (
    <CardItem
      id={record.id}
      selected={props.selected}
      measureElement={measureElement}
      index={measureElement ? index : undefined}
      posInSet={posInSet}
      setSize={setSize}
    >
      <RecordCard {...props} row={record.row} />
    </CardItem>
  )
}

function CardItem({
  id,
  selected,
  measureElement,
  index,
  posInSet,
  setSize,
  children
}: {
  id: string
  selected?: boolean
  measureElement?: MeasureElement
  index?: number
  posInSet?: number
  setSize?: number
  children: ReactNode
}) {
  const itemRef = useRef<HTMLLIElement>(null)
  useKeepFocusInTable(itemRef)
  // Stable, so a render never re-measures the card.
  const mergedRef = useCallback(
    (node: HTMLLIElement | null) => {
      itemRef.current = node
      measureElement?.(node)
    },
    [measureElement]
  )
  return (
    <li
      ref={mergedRef}
      data-slot='record-table-card'
      data-row-id={id}
      data-selected={selected || undefined}
      data-index={index}
      aria-posinset={posInSet}
      aria-setsize={setSize}
    >
      {children}
    </li>
  )
}

// Selected neighbours read as one block: no corners or divider where they meet.
// :has() rows set variables the row reads, since a selector running past a
// :has() restyles every row on the page whenever anything changes.
const joinSelected = [
  // A title between two rows keeps them apart.
  '[&>li[data-selected]+li[data-selected]:not([data-starts-group])>div]:rounded-t-none',
  '[&>li[data-selected]:has(+li[data-selected]:not([data-starts-group]))]:[--record-table-row-end-radius:0px]',
  '[&>li[data-selected]>*>[data-slot=list-item-content]]:after:bg-transparent',
  '[&>li:has(+li[data-selected])]:[--list-divider:transparent]',
  '[&>li:has(+li[data-starts-group])]:[--list-divider:transparent]'
].join(' ')

const noList = { current: null }

/** Whether some of the group's records are on another page, so each here carries its place in the group. */
const runsOver = ({ count, rows }: RecordGroup) =>
  count !== undefined && count > rows.length

/** How many of the page's rows come before each innermost group. */
function rowsBefore(groups: readonly RecordGroup[]) {
  const before = new Map<RecordGroup, number>()
  let count = 0
  const walk = (level: readonly RecordGroup[]) => {
    for (const group of level) {
      if (group.groups) walk(group.groups)
      else {
        before.set(group, count)
        count += group.rows.length
      }
    }
  }
  walk(groups)
  return { before, count }
}

function GroupedList({
  groups,
  headings,
  stickyTop,
  shared,
  ...listProps
}: {
  groups: readonly RecordGroup[]
  headings: boolean
  stickyTop?: string
  shared: NarrowShared
  caption?: string
  busy?: boolean
  cards: boolean
}) {
  const { shown, collapse, onToggle } = useRecordGroups(groups, shared.onToggle)
  const grouped = { ...shared, onToggle }
  const listRef = useRef<HTMLUListElement>(null)
  useSurface(stickyTop === undefined ? noList : listRef)
  const { before, count } = useMemo(() => rowsBefore(shown), [shown])
  // Titles always render, so headings lead anywhere in the list. Cards size to
  // their content, so only rows of one height can stand in for the rest. A
  // calendar's agenda has no scroller to take focus from a row that leaves.
  const rowWindow = useGroupedWindow(
    listRef,
    headings && count > VIRTUALISE_AFTER && shared.layout === 'list',
    shown
  )
  const leaf: GroupLeaf = (group, titleId) =>
    rowWindow ? (
      <WindowedGroup
        group={group}
        titleId={titleId}
        shared={grouped}
        rowWindow={rowWindow}
        before={before.get(group) ?? 0}
      />
    ) : (
      <GroupRows
        group={group}
        titleId={titleId}
        shared={grouped}
        partial={runsOver(group)}
      />
    )
  return (
    <NarrowList
      {...listProps}
      bodyRef={listRef}
      grouped={headings ? 'headings' : true}
    >
      {shown.map((group) => (
        <RecordGroupSection
          key={group.key ?? ''}
          group={group}
          leaf={leaf}
          collapse={collapse}
          headings={headings}
          bleed={shared.bleed}
          stickyTop={stickyTop}
        />
      ))}
    </NarrowList>
  )
}

type GroupRowsProps = {
  group: RecordGroup
  titleId: string
  shared: NarrowShared
}

function GroupRows({
  group,
  titleId,
  shared,
  partial,
  start = 0,
  end,
  listRef,
  padding
}: GroupRowsProps & {
  /** Some of the group's records aren't in the DOM, so each here carries its place. */
  partial: boolean
  start?: number
  end?: number
  listRef?: RefObject<HTMLUListElement | null>
  padding?: WindowPadding
}) {
  const place = (index: number) => ({
    posInSet: (group.before ?? 0) + index + 1,
    setSize: group.count ?? group.rows.length
  })
  return (
    <ul
      ref={listRef}
      role='list'
      aria-labelledby={titleId}
      data-slot='list-section'
      className={cn(listSectionClass, listGroupSectionClass, joinSelected)}
      style={padding}
    >
      {group.rows.slice(start, end).map((record, index) => (
        <NarrowRow
          key={record.id}
          shared={shared}
          record={record}
          {...(partial && place(start + index))}
        />
      ))}
    </ul>
  )
}

/** A group's rows near the screen, with space in place of the rest. */
function WindowedGroup({
  rowWindow,
  before,
  ...props
}: GroupRowsProps & { rowWindow: GroupedWindow; before: number }) {
  const count = props.group.rows.length
  const { ref, start, end } = useGroupRows(rowWindow, { count, before })
  const { estimateRem } = listRowSize(props.shared.parts)
  const rem = (rows: number) => `${rows * estimateRem}rem`
  return (
    <GroupRows
      {...props}
      partial
      start={start}
      end={end}
      listRef={ref}
      padding={{
        paddingBlockStart: rem(start),
        paddingBlockEnd: rem(count - end),
        // WebKit clamps the scroll to the shorter list as rows swap.
        minBlockSize: rem(count)
      }}
    />
  )
}

type ListProps = {
  caption?: string
  busy?: boolean
  cards: boolean
  bodyRef?: RefObject<HTMLUListElement | null>
  padding?: WindowPadding
  /** Holds groups, each with its own section of rows. */
  grouped?: boolean | 'headings'
  /** The window alone keeps the rows still: the browser's scroll anchoring would correct a late title too. */
  ownsScroll?: boolean
  children: ReactNode
}

function NarrowList({
  caption,
  busy,
  cards,
  bodyRef,
  padding,
  grouped = false,
  ownsScroll = false,
  children
}: ListProps) {
  return (
    <ul
      ref={bodyRef}
      // WebKit drops the list role from a list styled without markers.
      role='list'
      aria-label={caption}
      aria-busy={busy || undefined}
      data-slot='record-table-body'
      className={cn(
        grouped
          ? groupedBodyClass(grouped === 'headings')
          : cards
            ? ['grid', cardGap.gapClass]
            : [listSectionClass, joinSelected],
        ownsScroll && '[overflow-anchor:none]',
        'text-sm'
      )}
      style={padding}
    >
      {children}
    </ul>
  )
}

function VirtualList({
  rows,
  firstIndex = 1,
  setSize,
  shared,
  ...listProps
}: {
  rows: readonly RecordsRow<object>[]
  firstIndex?: number
  setSize?: number
  shared: NarrowShared
  caption?: string
  busy?: boolean
  cards: boolean
}) {
  const getItemKey = useCallback((index: number) => rows[index]!.id, [rows])
  const { bodyRef, view, measureElement } = useRowWindow<HTMLUListElement>({
    count: rows.length,
    getItemKey,
    ...sizing(shared)
  })
  useHeldHeight(bodyRef, measureElement !== undefined)
  const { cells, padding } = recordsWindow(view, { rows })
  return (
    <NarrowList
      {...listProps}
      bodyRef={bodyRef}
      padding={padding}
      ownsScroll={shared.runs !== undefined}
    >
      {cells.map(({ key, index, record }) => (
        <NarrowRow
          key={key}
          shared={shared}
          record={record!}
          posInSet={firstIndex + index}
          setSize={setSize ?? rows.length}
          measureElement={measureElement}
          index={index}
          titles={titlesAt(shared, (at) => rows[at], index)}
        />
      ))}
    </NarrowList>
  )
}

function RangeList({
  range,
  row,
  onRow,
  shared,
  ...listProps
}: {
  range: RecordsRangeState
  row: number
  onRow?: (row: number) => void
  shared: NarrowShared
  caption?: string
  busy?: boolean
  cards: boolean
}) {
  const { bodyRef, view, measureElement } = useRangeWindow<HTMLUListElement>({
    range,
    row,
    onRow,
    ...sizing(shared)
  })
  useHeldHeight(bodyRef, measureElement !== undefined)
  const size = range.total ?? -1
  const { heightClass } = sizing(shared)
  const { cells, padding } = recordsWindow(view, { range })
  return (
    <NarrowList
      {...listProps}
      busy={listProps.busy || range.loading}
      bodyRef={bodyRef}
      padding={padding}
      ownsScroll={shared.runs !== undefined}
    >
      {cells.map(({ key, index, record, failed }) => {
        const measured = measureElement ? index : undefined
        if (failed === 'error')
          return (
            <RecordRangeError
              key={key}
              heightClass={heightClass}
              card={listProps.cards}
              banner={shared.parts.image !== undefined}
              posInSet={index + 1}
              setSize={size}
              index={measured}
              measureElement={measureElement}
            />
          )
        return record ? (
          <NarrowRow
            key={key}
            shared={shared}
            record={record}
            posInSet={index + 1}
            setSize={size}
            measureElement={measureElement}
            index={index}
            titles={titlesAt(shared, range.rowAt, index)}
          />
        ) : (
          <RecordPlaceholder
            key={key}
            parts={shared.parts}
            card={listProps.cards}
            index={measured}
            measureElement={measureElement}
            blank={failed === 'blank'}
          />
        )
      })}
    </NarrowList>
  )
}

const SKELETON_ROWS = 8

/** Placeholders in place of the records while the first ones load. */
export function NarrowSkeleton({
  parts,
  layout,
  size
}: {
  parts: RecordCardParts
  layout: RecordTableNarrowLayout
  size: number
}) {
  const cards = layout === 'cards'
  return (
    <ul
      aria-hidden
      data-slot='record-table-skeleton'
      className={cn(
        'text-sm',
        cards ? ['grid', cardGap.gapClass] : listSectionClass
      )}
    >
      {Array.from({ length: Math.min(size, SKELETON_ROWS) }, (_, index) => (
        <RecordPlaceholder key={index} parts={parts} card={cards} />
      ))}
    </ul>
  )
}
