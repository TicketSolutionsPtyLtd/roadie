'use client'

import { type KeyboardEvent, type MouseEvent, use, useRef } from 'react'

import { cn } from '@oztix/roadie-core/utils'

import { Checkbox } from '../Checkbox'
import { RecordsLayoutContext, RecordsStableContext } from './context'
import { useKeepFocusOnLeave } from './useBulkActions'

/** A record's own checkbox, named by its title. */
export function RecordsRowCheckbox({
  id,
  title,
  selected,
  onToggle,
  rowTarget = false
}: {
  id: string
  title: string
  selected: boolean
  onToggle: (id: string, range: boolean) => void
  /** Covers its record, so a tap anywhere on it toggles. */
  rowTarget?: boolean
}) {
  // The toggle comes from the hidden input's change, which carries no
  // modifiers, so Shift is read from the real key and mouse events. Focus
  // can leave mid-chord (Shift+Tab) and the keyup lands elsewhere, so
  // leaving resets it.
  const shiftHeld = useRef(false)
  const trackShift = (event: KeyboardEvent | MouseEvent) => {
    shiftHeld.current = event.shiftKey
  }
  const box = useRef<HTMLElement>(null)
  // At a limit, a record not selected stays reachable but says it's off.
  const blocked =
    (use(RecordsLayoutContext)?.selectBlocked ?? false) && !selected
  const setRefusals = use(RecordsStableContext)?.setRefusals
  return (
    // A press on the label's padding, or one that slips off the box as the
    // page moves, clicks the label. Firefox skips a label's activation while
    // Shift is held, so the label's click is forwarded to the box instead.
    <span
      className='contents'
      onMouseDownCapture={trackShift}
      onKeyDownCapture={trackShift}
      onKeyUpCapture={trackShift}
      onBlurCapture={() => {
        shiftHeld.current = false
      }}
      onClick={(event: MouseEvent) => {
        if (!box.current || box.current.contains(event.target as Node)) return
        event.preventDefault()
        trackShift(event)
        box.current.focus()
        box.current.click()
      }}
    >
      <Checkbox
        ref={box}
        aria-label={`Select ${title}`}
        aria-disabled={blocked || undefined}
        checked={selected}
        data-interactive-target={rowTarget ? '' : undefined}
        className={cn(
          // The record shows hover and press; a scaling box would shrink the overlay mid-tap.
          rowTarget && 'transform-none! bg-transparent!',
          blocked && 'opacity-50'
        )}
        onCheckedChange={() => {
          // A refused tap tells the selection bar, which says why.
          if (blocked) setRefusals?.((count) => count + 1)
          else onToggle(id, shiftHeld.current)
        }}
      />
    </span>
  )
}

/** Select mode's checkbox in a record's leading slot, at a thumbnail's size when one leads, so titles don't shift. */
export function RecordsSelectModeCheckbox({
  thumbnail,
  ...props
}: Parameters<typeof RecordsRowCheckbox>[0] & { thumbnail: boolean }) {
  const ref = useRef<HTMLSpanElement>(null)
  // Leaving Select mode unmounts it; focus goes to Select, or the records.
  useKeepFocusOnLeave(ref)
  return (
    <span
      ref={ref}
      className={cn('grid shrink-0 place-items-center', thumbnail && 'size-10')}
    >
      <RecordsRowCheckbox {...props} rowTarget />
    </span>
  )
}
