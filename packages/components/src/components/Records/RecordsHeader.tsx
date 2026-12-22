'use client'

import {
  type ReactNode,
  type RefObject,
  useLayoutEffect,
  useRef,
  useState
} from 'react'

import { cn } from '@oztix/roadie-core/utils'

import { useStickyPart } from '../../utils/stickyStack'
import { surfaceClass, useSurface } from '../../utils/surface'
import { RecordsActionsMenu } from './RecordsActions'
import { RecordsSearch } from './RecordsSearch'
import { SelectControls, useSelectMode } from './RecordsSelect'
import { RecordsView } from './RecordsView'
import { RecordsViewChanges } from './RecordsViewChanges'
import { isSelecting, useRecordsContext, useRecordsStable } from './context'
import { SearchFocusContext } from './searchFocus'
import { useLeaveSelectOnEscape } from './selectMode'
import { hiddenByStyle } from './tableFocus'
import type { RecordsAction } from './types'
import { findSurvivor } from './useBulkActions'
import type { RecordsViewHandlers } from './viewHandlers'

export type RecordsHeaderProps<Row extends object = object> = {
  /** Replaces the standard controls: the search, the view and the actions on one row, and the strip for unsaved changes. */
  children?: ReactNode
  /** The standard search's placeholder. @default 'Search and filter' */
  searchPlaceholder?: string
  /** Names the standard search when its placeholder doesn't. */
  searchLabel?: string
  /** The key that focuses the standard search, a `KeyboardEvent.key` value such as `/`, or `false` for none. @default '/' */
  searchFocusShortcut?: string | false
  /** The standard controls' actions on every matching record, at the end as `Records.Actions`, after Select where the layout selects through Select mode. */
  actions?: readonly RecordsAction<Row>[]
  /** What the app does with a saved view: `Records.ViewChanges` saves changes under the row, and `Records.View` manages the view. */
  viewActions?: RecordsViewHandlers & {
    /** Styles `Records.ViewChanges`. */
    className?: string
  }
  className?: string
}

/** The records' controls, sticking above the content as it scrolls. */
export function RecordsHeader<Row extends object>({
  children,
  searchPlaceholder,
  searchLabel,
  searchFocusShortcut,
  actions,
  viewActions,
  className
}: RecordsHeaderProps<Row>) {
  const { scope } = useRecordsStable()
  const leaveSelect = useLeaveSelectOnEscape()
  const ref = useRef<HTMLDivElement>(null)
  // The content's sticky parts stack under it while both are stuck.
  const top = useStickyPart(ref, {
    tier: 1,
    stack: scope,
    publishOn: '[data-slot="records"]'
  })
  useSurface(ref)
  const [searchFocused, setSearchFocused] = useState(false)

  return (
    <div
      ref={ref}
      data-slot='records-header'
      data-search-focused={searchFocused ? '' : undefined}
      style={{ top }}
      onKeyDown={leaveSelect}
      className={cn(
        // Its padding takes the place of the gap below, so the surface reaches the content while stuck.
        'sticky z-docked mb-[calc(var(--records-gap,0px)*-1)] flex flex-wrap items-start gap-2 pb-3',
        // Its controls fold by its room; 20rem stands in for their width, which containment drops.
        '@container/records-header [contain-intrinsic-inline-size:20rem]',
        // A narrow toolbar gives a focused search the row, the rest hidden from Tab and screen readers too.
        '@max-[40rem]:data-search-focused:*:not-data-[slot=records-search]:hidden',
        surfaceClass,
        className
      )}
    >
      <SearchFocusContext value={setSearchFocused}>
        {children ?? (
          <>
            <RecordsSearch
              placeholder={searchPlaceholder}
              aria-label={searchLabel}
              focusShortcut={searchFocusShortcut}
              // Room for Deselect all and Done beside it at 375px.
              className='min-w-28 grow basis-0'
            />
            <StandardControls actions={actions} viewActions={viewActions} />
          </>
        )}
      </SearchFocusContext>
    </div>
  )
}
RecordsHeader.displayName = 'Records.Header'

// Out here, so each render doesn't hand the parts new ones.
const NO_ACTIONS: readonly never[] = []
const NO_HANDLERS = {}
// Select mode's own controls take the room of these on a narrow toolbar.
const GIVES_WAY =
  '@max-[40rem]/records-header:peer-data-[slot=records-select]/select:hidden'

/** Everything after the search. Select is in the actions menu until it starts. */
function StandardControls<Row extends object>({
  actions = NO_ACTIONS,
  viewActions = NO_HANDLERS
}: Pick<RecordsHeaderProps<Row>, 'actions' | 'viewActions'>) {
  const mode = useSelectMode()
  const doneRef = useRef<HTMLButtonElement>(null)
  const { className, onSave, ...manage } = viewActions

  return (
    <>
      {mode && <Selecting narrow={mode === 'narrow'} doneRef={doneRef} />}
      <RecordsView {...manage} className={GIVES_WAY} />
      <RecordsActionsMenu
        actions={actions}
        select={
          mode ? { narrow: mode === 'narrow', focusRef: doneRef } : undefined
        }
        className={cn(
          'ms-auto',
          // With only Select in it, the menu has nothing to offer until Select mode ends.
          actions.length === 0
            ? 'peer-data-[slot=records-select]/select:hidden'
            : GIVES_WAY,
          actions.length === 1 &&
            'peer-data-[slot=records-select]/select:*:data-[slot=records-actions-menu]:hidden',
          // Empty above the fold, it would still take a gap.
          actions.length === 0 &&
            mode === 'narrow' &&
            '@min-[40rem]/records-header:hidden'
        )}
      />
      <RecordsViewChanges
        onSave={onSave}
        onSaveAs={manage.onSaveAs}
        className={className}
      />
    </>
  )
}

/** Select all and Done, once Select mode starts. It reads the selection, so a tick renders it alone. */
function Selecting({
  narrow,
  doneRef
}: {
  narrow: boolean
  doneRef: RefObject<HTMLButtonElement | null>
}) {
  const { records, scope } = useRecordsContext()
  const selecting = isSelecting(records, true)

  // Done goes as Select mode ends, so focus on it, or on a record's checkbox, moves to the menu.
  const was = useRef(selecting)
  useLayoutEffect(() => {
    if (was.current === selecting) return
    was.current = selecting
    // A wide table's checkboxes stay, so there's no focus to rescue.
    if (selecting || narrow) return
    const active = document.activeElement
    if (active === null || active === document.body || hiddenByStyle(active))
      findSurvivor(scope, 'selection')?.focus()
  })

  return (
    selecting && (
      <SelectControls
        toggleRef={doneRef}
        className={cn(
          'peer/select',
          narrow && '@min-[40rem]/records-header:hidden'
        )}
      />
    )
  )
}
