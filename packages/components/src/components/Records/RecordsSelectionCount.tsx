'use client'

import { type ReactElement, useRef } from 'react'

import { CaretDownIcon } from '@phosphor-icons/react'

import { cn } from '@oztix/roadie-core/utils'

import { Button } from '../Button'
import { Menu } from '../Menu'
import { useRecordsContext } from './context'
import { formatCount } from './count'
import type { RecordsState } from './useRecords'
import { useSelectionNote } from './useSelectionNote'

/** Whether View can show the selection: a server's every match has no list of ids. */
const canView = (records: RecordsState) =>
  records.selectable &&
  !(records.mode !== 'browser' && 'allMatching' in records.selection)

export type SelectionMenuProps = {
  /** The count, such as "3 selected". */
  label: string
  offerAll: boolean
  /** Select all's item, such as "Select all 120 shows". */
  allLabel: string
  /** Runs once the menu has closed, as clearing unmounts its trigger. */
  onClear: () => void
  /** Wraps the trigger, such as in a toolbar's button. */
  renderTrigger?: (button: ReactElement) => ReactElement
  side?: 'top' | 'bottom'
  /** The bar's note, shown atop the menu where the bar has no room for it. */
  note?: string
}

/**
 * The count, as a menu of what to do with the selection: View selected (Show
 * all while viewing), Select all, and Clear selection.
 */
export function SelectionMenu({
  label,
  offerAll,
  allLabel,
  onClear,
  renderTrigger,
  side = 'bottom',
  note
}: SelectionMenuProps) {
  const { records } = useRecordsContext()
  const clearing = useRef(false)
  const trigger = (
    <Button
      size='sm'
      emphasis='subtler'
      data-slot='records-selection-menu'
      className='shrink-0 text-strong tabular-nums'
    >
      {label}
      <CaretDownIcon weight='bold' className='size-4' aria-hidden />
    </Button>
  )
  return (
    <Menu
      onOpenChangeComplete={(open) => {
        if (open || !clearing.current) return
        clearing.current = false
        onClear()
      }}
    >
      <Menu.Trigger render={renderTrigger ? renderTrigger(trigger) : trigger} />
      <Menu.Content align='start' side={side}>
        <Menu.Group>
          {note && <Menu.GroupLabel>{note}</Menu.GroupLabel>}
          {canView(records) && (
            <Menu.Item
              onClick={() => records.setShowSelected(!records.showSelected)}
            >
              {records.showSelected ? 'Show all' : 'View selected'}
            </Menu.Item>
          )}
          {offerAll && (
            <Menu.Item onClick={records.selectAllMatching}>
              {allLabel}
            </Menu.Item>
          )}
          <Menu.Item
            onClick={() => {
              clearing.current = true
            }}
          >
            Clear selection
          </Menu.Item>
        </Menu.Group>
      </Menu.Content>
    </Menu>
  )
}

/** The floating bar's count menu, and under it the note. */
export function SelectionCount(props: SelectionMenuProps) {
  const { note, refused } = useSelectionNote()
  const { refusals } = useRecordsContext()
  return (
    <div
      // A new refusal replays the shake.
      key={refused ? refusals : undefined}
      className={cn(
        'grid min-w-0 justify-items-start',
        refused && 'motion-safe:animate-shake'
      )}
    >
      <SelectionMenu {...props} side='top' />
      {note && (
        <p
          className={cn(
            'ps-3 text-xs text-subtle',
            refused && 'intent-warning'
          )}
        >
          {note}
        </p>
      )}
    </div>
  )
}

/** The note on one line, for a bar in a table's header row. */
export function SelectionNoteInline() {
  const { note, refused } = useSelectionNote()
  if (!note) return null
  return (
    <p
      className={cn(
        'min-w-0 truncate text-xs text-subtle',
        refused && 'intent-warning'
      )}
    >
      {note}
    </p>
  )
}

/** Above the records while View shows only the selected ones, with the way back. */
export function ShowingSelected() {
  const { records } = useRecordsContext()
  const count = records.selectedCount
  const noun = count === 1 ? records.recordName.one : records.recordName.other
  return (
    <div
      data-slot='records-showing-selected'
      className='flex items-center gap-2 rounded-xl emphasis-subtle py-2 ps-3 pe-2 text-sm'
    >
      <p className='min-w-0 flex-1 font-semibold text-strong'>
        Showing {formatCount(count, true)} selected {noun}
      </p>
      <Button
        size='sm'
        emphasis='subtler'
        className='shrink-0'
        onClick={(event) => {
          // The note goes with the view, so focus lands on the count, whose menu brings it back.
          const root = event.currentTarget.closest('[data-slot="records"]')
          root
            ?.querySelector<HTMLElement>('[data-slot="records-selection-menu"]')
            ?.focus()
          records.setShowSelected(false)
        }}
      >
        Show all
      </Button>
    </div>
  )
}
