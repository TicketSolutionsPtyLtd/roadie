'use client'

import {
  type PointerEvent,
  type ReactElement,
  cloneElement,
  useId,
  useState
} from 'react'

import { Tooltip } from '../Tooltip'

/**
 * Why a bulk action's button is disabled: a tooltip on hover, focus and tap,
 * and the button's description.
 */
export function RecordsActionReason({
  reason,
  children
}: {
  reason?: string
  /** The action's button, focusable while disabled. */
  children: ReactElement<{ 'aria-describedby'?: string }>
}) {
  const id = useId()
  const [open, setOpen] = useState(false)
  return (
    <>
      <Tooltip
        open={open && reason !== undefined}
        onOpenChange={(next) => setOpen(next)}
      >
        <Tooltip.Trigger
          closeOnClick={false}
          // A tap has no hover to open it.
          onPointerUp={(event: PointerEvent) => {
            if (reason !== undefined && event.pointerType === 'touch')
              setOpen(true)
          }}
          // Around the button, as a disabled one takes no pointer. It's there
          // with no reason too, so the button keeps its place and its focus.
          render={<span className='flex min-w-0' />}
        >
          {cloneElement(children, {
            'aria-describedby': reason === undefined ? undefined : id
          })}
        </Tooltip.Trigger>
        <Tooltip.Content>{reason}</Tooltip.Content>
      </Tooltip>
      {reason !== undefined && (
        <span id={id} hidden>
          {reason}
        </span>
      )}
    </>
  )
}

/** A disabled action in the More menu, which has room to say why. */
export function RecordsMenuActionLabel({
  label,
  reason
}: {
  label: string
  reason?: string
}) {
  if (reason === undefined) return label
  return (
    <span className='grid'>
      {/* The space keeps them apart in the item's name. */}
      <span>{label} </span>
      {/* Wraps, as the menu is as wide as its longest line. */}
      <span className='max-w-64 text-xs whitespace-normal'>{reason}</span>
    </span>
  )
}
