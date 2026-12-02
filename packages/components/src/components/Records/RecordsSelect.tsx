'use client'

import { use, useLayoutEffect, useRef } from 'react'

import { cn } from '@oztix/roadie-core/utils'

import { Button } from '../Button'
import { Toggle } from '../Toggle'
import {
  isSelecting,
  selectModeApplies,
  useRecordsContext,
  useRecordsData,
  useRecordsLayoutValue
} from './context'
import { SearchFocusContext } from './searchFocus'
import { useLeaveSelectOnEscape } from './selectMode'
import { pageState } from './selection'
import { hiddenByStyle } from './tableFocus'
import { useSurvivor } from './useBulkActions'

export type RecordsSelectProps = {
  className?: string
}

/**
 * Select and Done, with Select all, for a layout that selects through Select
 * mode. Renders nothing while the shown layout gives each record a checkbox.
 * While picking, it's the count of picks instead, such as "3 of 6 chosen",
 * which shows only the chosen records while pressed.
 */
export function RecordsSelect({ className }: RecordsSelectProps) {
  const { selectMode, layouts } = useRecordsLayoutValue()
  const { selectable, picking, view } = useRecordsData()
  if (picking) return <ChosenToggle className={className} />
  // Records.Header is the container that hides it above 40rem; elsewhere it waits for the layout to measure.
  const inHeader = use(SearchFocusContext) !== null
  const upFront = inHeader && selectModeApplies(layouts, view, false)
  if (!selectable || !(selectMode || upFront)) return null
  // Only the controls read the selection, so a tick renders only them.
  return (
    <SelectControls
      className={cn(
        // A layout that selects this way only when narrow has checkboxes above 40rem.
        !selectMode && '@min-[40rem]/records-header:hidden',
        className
      )}
    />
  )
}
RecordsSelect.displayName = 'Records.Select'

/** The picks' count, which toggles the Chosen view. */
function ChosenToggle({ className }: RecordsSelectProps) {
  const { records } = useRecordsContext()
  const { selectedCount, selectionLimit, showChosen } = records
  const label =
    selectionLimit === undefined
      ? `${selectedCount} chosen`
      : `${selectedCount} of ${selectionLimit} chosen`
  return (
    <Toggle
      data-slot='records-select'
      pressed={showChosen}
      // Nothing to show until a record is picked; an open view can always close.
      disabled={selectedCount === 0 && !showChosen}
      onPressedChange={(pressed) => records.setShowChosen(pressed)}
      className={cn('shrink-0 tabular-nums', className)}
    >
      {label}
    </Toggle>
  )
}

function SelectControls({ className }: RecordsSelectProps) {
  const { records, selectMode, setSelectControls } = useRecordsContext()
  const toggleRef = useRef<HTMLButtonElement>(null)
  const survivor = useSurvivor('selection')
  const leaveSelect = useLeaveSelectOnEscape()
  const selecting = isSelecting(records, true)

  // Only a floating bar reads it, and a layout that selects this way only when narrow keeps its bar in the header.
  useLayoutEffect(() => {
    setSelectControls(selecting && selectMode)
    return () => setSelectControls(false)
  }, [selecting, selectMode, setSelectControls])

  // Leaving from a record's checkbox unmounts it; focus lands back here.
  const was = useRef(selecting)
  useLayoutEffect(() => {
    if (was.current === selecting) return
    was.current = selecting
    const active = document.activeElement
    // A re-flowed row's checkbox hides as Select mode ends, focus and all.
    if (active === null || active === document.body || hiddenByStyle(active))
      toggleRef.current?.focus()
  })

  const pageIds = records.rows.map((row) => row.id)
  const allShown = pageState(records.selection, pageIds) === true
  return (
    <div
      role={selecting ? 'group' : undefined}
      aria-label={selecting ? 'Select mode' : undefined}
      data-slot='records-select'
      onKeyDown={leaveSelect}
      className={cn('flex shrink-0 items-center gap-2', className)}
    >
      {selecting && (
        <Button
          disabled={pageIds.length === 0}
          // Clears every page too, as after the bulk bar's Select all N.
          onClick={() =>
            allShown ? records.clearSelection() : records.selectPage(true)
          }
        >
          {allShown ? 'Deselect all' : 'Select all'}
        </Button>
      )}
      {/* One element for Select and Done, so focus stays on it across the switch. */}
      <Button
        ref={toggleRef}
        {...survivor}
        onClick={() => records.setSelecting(!selecting)}
      >
        {selecting ? 'Done' : 'Select'}
      </Button>
    </div>
  )
}
