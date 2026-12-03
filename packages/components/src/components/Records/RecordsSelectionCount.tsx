'use client'

import { cn } from '@oztix/roadie-core/utils'

import { Toggle } from '../Toggle'
import { useRecordsContext } from './context'
import { useSelectionNote } from './useSelectionNote'

/** Shows only the selected records while pressed, with `selectable: 'always'`. */
export function SelectionViewToggle({ className }: { className?: string }) {
  const { records } = useRecordsContext()
  if (!records.alwaysSelecting) return null
  return (
    <Toggle
      size='xs'
      aria-label='View selected'
      pressed={records.showSelected}
      onPressedChange={(pressed) => records.setShowSelected(pressed)}
      className={cn('shrink-0', className)}
    >
      {records.showSelected ? 'Viewing' : 'View'}
    </Toggle>
  )
}

/** The selection bar's count, its View toggle, and under them the note. */
export function SelectionCount({ label }: { label: string }) {
  const { note, refused } = useSelectionNote()
  return (
    <div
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
