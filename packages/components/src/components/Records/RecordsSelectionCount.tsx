'use client'

import { cn } from '@oztix/roadie-core/utils'

import { Button } from '../Button'
import { Toggle, type ToggleProps } from '../Toggle'
import { useRecordsContext } from './context'
import { formatCount } from './count'
import { useSelectionNote } from './useSelectionNote'

/** Shows only the selected records while pressed. */
export function SelectionViewToggle({
  className,
  ...props
}: Omit<ToggleProps, 'pressed' | 'onPressedChange'>) {
  const { records } = useRecordsContext()
  // A server's every match has no list of ids to show.
  if (
    !records.selectable ||
    (records.mode !== 'browser' && 'allMatching' in records.selection)
  )
    return null
  return (
    <Toggle
      size='xs'
      {...props}
      data-slot='records-view-selected'
      pressed={records.showSelected}
      onPressedChange={(pressed) => records.setShowSelected(pressed)}
      className={cn('shrink-0', className)}
    >
      {records.showSelected ? 'Viewing' : 'View'}{' '}
      <span className='sr-only'>selection</span>
    </Toggle>
  )
}

/** The selection bar's count, its View toggle, and under them the note. */
export function SelectionCount({ label }: { label: string }) {
  const { note, refused } = useSelectionNote()
  const { refusals } = useRecordsContext()
  return (
    <div
      // A new refusal replays the shake.
      key={refused ? refusals : undefined}
      className={cn(
        'grid min-w-0 ps-2',
        refused && 'motion-safe:animate-shake'
      )}
    >
      <div className='flex min-w-0 items-center gap-2'>
        <p className='truncate text-sm font-semibold text-strong tabular-nums'>
          {label}
        </p>
        <SelectionViewToggle />
      </div>
      {note && (
        <p className={cn('text-xs text-subtle', refused && 'intent-warning')}>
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
          // The note goes with the view, so focus lands on View, which brings it back.
          const root = event.currentTarget.closest('[data-slot="records"]')
          root
            ?.querySelector<HTMLElement>('[data-slot="records-view-selected"]')
            ?.focus()
          records.setShowSelected(false)
        }}
      >
        Show all
      </Button>
    </div>
  )
}
