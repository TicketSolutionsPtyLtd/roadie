import {
  type CSSProperties,
  type MouseEvent,
  type ReactNode,
  memo,
  useRef
} from 'react'

import { formatRecordValue } from '@oztix/roadie-core/records'
import { cn } from '@oztix/roadie-core/utils'

import { Link } from '../Link'
import { RecordPartValue } from '../Records/RecordPartValue'
import { RecordsRowActions } from '../Records/RecordsRowActions'
import { RecordsRowCheckbox } from '../Records/RecordsRowCheckbox'
import { useRowNames } from '../Records/lookups'
import { handleRowClick, onRowControl } from '../Records/rowLink'
import { useKeepFocusInTable } from '../Records/tableFocus'
import { RowElement } from './RecordTableRowPlace'
import {
  type ColumnLayout,
  NARROW_ACTIONS_CLASS,
  NARROW_SELECT_CLASS,
  narrowRowClass,
  priorityClass,
  priorityProps
} from './layout'
import type { RecordTableColumn } from './types'

// WebKit builds without overflow-clip-margin drop the clip instead of the
// ring. Decided in CSS, so the server and browser render the same classes.
const cellOverflowClass =
  'overflow-visible supports-[overflow-clip-margin:0.25rem]:overflow-clip supports-[overflow-clip-margin:0.25rem]:[overflow-clip-margin:--spacing(1)]'

export const rowClass =
  'grid min-w-(--record-table-min-width) grid-cols-(--record-table-columns)'

/** A body row's height, which the table sets and its window reads. */
export const rowHeightClass = 'h-(--record-table-row-height)'

const titleClampClass =
  'line-clamp-2 min-w-0 wrap-anywhere @max-[40rem]/record-table-frame:line-clamp-1'

const isFigure = (column: RecordTableColumn) =>
  column.field.type === 'number' || column.field.type === 'money'

// --record-table-row-surface, set by a selected or hovered row, lets pinned
// and unpinned cells paint the same opaque tint; unset, cells fall through.
const pinnedSurface =
  'bg-(--record-table-row-surface,var(--records-surface,var(--pane-surface,var(--intent-bg-normal))))'

export const cellClass = (column: RecordTableColumn) =>
  cn(
    'flex min-w-0 items-center px-2.5 first:ps-(--content-inset) last:pe-(--content-inset)',
    isFigure(column) ? 'justify-end text-end' : 'justify-start',
    column.pin
      ? cn('sticky start-(--record-table-pin-start) z-docked', pinnedSurface)
      : 'bg-(--record-table-row-surface,transparent)'
  )

/** The checkbox cell, pinned first and centred, so a focus ring has room on both sides. */
export const selectCellClass = cn(
  'sticky start-0 z-docked flex min-w-0 items-center justify-center ps-(--content-inset)',
  pinnedSurface
)

/** The row actions cell, pinned to the end. */
export const actionsCellClass = cn(
  'sticky end-0 z-docked flex min-w-0 items-center justify-center pe-(--content-inset)',
  pinnedSurface
)

// After the first track, which carries the inset.
export const pinStyle = (start: number | undefined) =>
  start === undefined
    ? undefined
    : ({
        '--record-table-pin-start':
          start === 0 ? '0rem' : `calc(${start}rem + var(--content-inset))`
      } as CSSProperties)

const titleText = (
  record: object,
  title: RecordTableColumn | undefined,
  timeZone: string
) => {
  const text = title
    ? formatRecordValue(record, title.field, { timeZone })
    : null
  return text?.trim() ? text : undefined
}

// Full literals: Tailwind's scanner misses class names assembled in JS.
const clickableRowClass = cn(
  'cursor-pointer',
  'hover:[--record-table-row-surface:color-mix(in_oklch,var(--intent-9)_6%,var(--records-surface,var(--pane-surface,var(--intent-bg-normal)))_94%)]',
  'data-selected:hover:[--record-table-row-surface:color-mix(in_oklch,var(--color-accent-9)_16%,var(--records-surface,var(--pane-surface,var(--intent-bg-normal)))_84%)]'
)

// Opaque, unlike bg-subtle: a pinned cell paints over its own sticky content.
const selectedRowClass =
  'data-selected:[--record-table-row-surface:color-mix(in_oklch,var(--color-accent-9)_11%,var(--records-surface,var(--pane-surface,var(--intent-bg-normal)))_89%)]'

type RecordTableRowProps = {
  id: string
  record: object
  columns: readonly RecordTableColumn[]
  layout: ColumnLayout
  title: RecordTableColumn | undefined
  timeZone: string
  /** Undefined when the records can't be selected. */
  selected?: boolean
  onToggle: (id: string, range: boolean) => void
  rowActions?: (row: object) => ReactNode
  href?: string
}

const checkboxShown = (row: HTMLElement) => {
  const cell = row.querySelector('[data-slot="record-table-select-cell"]')
  return cell !== null && getComputedStyle(cell).display !== 'none'
}

// Memoised so rows a change doesn't touch skip re-rendering.
export const RecordTableRow = memo(function RecordTableRow({
  id,
  record,
  columns,
  layout,
  title,
  timeZone,
  selected,
  onToggle,
  rowActions,
  href
}: RecordTableRowProps) {
  const rowRef = useRef<HTMLDivElement>(null)
  useKeepFocusInTable(rowRef)
  const name =
    useRowNames(title?.field, record) ?? titleText(record, title, timeZone)
  const linked = href !== undefined && name !== undefined
  const selectable = selected !== undefined
  const clickable = linked || selectable
  const onRowClick = (event: MouseEvent<HTMLDivElement>) =>
    handleRowClick(
      event.nativeEvent,
      event.currentTarget,
      // A re-flowed row hides its checkbox until Select mode, and follows its link until then.
      selectable && checkboxShown(event.currentTarget)
        ? (range) => onToggle(id, range)
        : undefined
    )
  return (
    <RowElement
      ref={rowRef}
      data-slot='record-table-row'
      data-row-id={id}
      data-selected={selected || undefined}
      onMouseDown={
        selectable
          ? (event) => {
              // Shift extends the row selection, not a text selection; a
              // control keeps its press, so focus moves to it.
              if (
                event.shiftKey &&
                !onRowControl(event.nativeEvent, event.currentTarget)
              )
                event.preventDefault()
            }
          : undefined
      }
      onClick={clickable ? onRowClick : undefined}
      onAuxClick={linked ? onRowClick : undefined}
      className={cn(
        rowClass,
        rowHeightClass,
        narrowRowClass(layout),
        'border-b border-subtler',
        clickable && clickableRowClass,
        selectedRowClass
      )}
    >
      {selectable && (
        <div
          role='cell'
          data-slot='record-table-select-cell'
          className={cn(
            selectCellClass,
            cellOverflowClass,
            layout.narrow && NARROW_SELECT_CLASS
          )}
        >
          <RecordsRowCheckbox
            id={id}
            title={name ?? id}
            selected={selected}
            onToggle={onToggle}
          />
        </div>
      )}
      {columns.map((column, index) => {
        const isTitle = column === title
        const clamps = isTitle && !column.cell
        const content = (
          <RecordPartValue
            part={column}
            row={record}
            timeZone={timeZone}
            className={clamps ? undefined : 'min-w-0 truncate'}
          />
        )
        return (
          <div
            key={column.key}
            role='cell'
            data-pin={column.pin || undefined}
            {...priorityProps(layout, index)}
            className={cn(
              cellClass(column),
              priorityClass(layout, index),
              cellOverflowClass,
              // On the cell, so a custom cell inherits it and an empty value stays muted.
              isTitle && 'font-semibold text-strong',
              // Pinned cells are already sticky.
              linked && isTitle && !column.pin && 'relative'
            )}
            style={pinStyle(layout.pinnedStart[index])}
          >
            {linked && isTitle ? (
              <Link
                href={href}
                emphasis='subtle'
                data-row-link=''
                className={cn(
                  // Covers the cell but lets clicks through, so they still select the row.
                  'is-focusable-overlay after:pointer-events-none after:absolute after:inset-0',
                  // A custom cell lays itself out, as it does unlinked.
                  clamps ? titleClampClass : 'flex min-w-0'
                )}
              >
                {content}
              </Link>
            ) : clamps ? (
              <span className={titleClampClass}>{content}</span>
            ) : (
              content
            )}
          </div>
        )
      })}
      {rowActions && (
        <div
          role='cell'
          data-row-control
          className={cn(
            actionsCellClass,
            cellOverflowClass,
            layout.narrow && NARROW_ACTIONS_CLASS
          )}
        >
          <RecordsRowActions
            title={name ?? id}
            row={record}
            rowActions={rowActions}
          />
        </div>
      )}
    </RowElement>
  )
})
RecordTableRow.displayName = 'RecordTableRow'
