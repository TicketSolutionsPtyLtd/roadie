'use client'

import type { ReactNode } from 'react'

import { SlidersHorizontalIcon } from '@phosphor-icons/react'

import { Button } from '@oztix/roadie-components/button'
import { cn } from '@oztix/roadie-core/utils'

type EditorBlockLabelProps = {
  /** The block's name, beside Settings. */
  label: string
  /** A Badge before the name, such as a status. */
  badge?: ReactNode
  /** Opens the block's settings, or undefined for a block without them. */
  onSettings?: () => void
  /**
   * The slot the editor's sheet hides until the block is hovered or active:
   * the whole pill, or beside a badge, only the name and Settings.
   */
  hidingSlot?: string
}

/**
 * An editor-only pill on a block's top edge: a badge, its name, and
 * Settings. It's drawn only in the editor, so it's never saved or sent.
 */
export function EditorBlockLabel({
  label,
  badge,
  onSettings,
  hidingSlot
}: EditorBlockLabelProps) {
  return (
    // Its own floating surface, and neutral intent, so it reads on a canvas
    // that sets its own colours as well as on the app's dark one.
    <div
      data-slot={badge ? undefined : hidingSlot}
      className='flex items-center gap-1 rounded-full emphasis-floating p-0.5 intent-neutral'
    >
      {badge}
      {/* Beside a badge, its unstyled wrapper is what hides, taking no room. */}
      <span data-slot={badge ? hidingSlot : undefined}>
        <span className='flex items-center gap-1'>
          <span
            className={cn(
              'ps-2 text-xs font-medium text-subtle',
              !onSettings && 'pe-2'
            )}
          >
            {label}
          </span>
          {onSettings ? (
            <Button
              size='xs'
              emphasis='subtler'
              aria-label={`${label} settings`}
              tabIndex={-1}
              // A press would otherwise move the caret before the click.
              onMouseDown={(event) => event.preventDefault()}
              onClick={onSettings}
            >
              <SlidersHorizontalIcon
                weight='bold'
                className='size-4'
                aria-hidden
              />
              Settings
            </Button>
          ) : null}
        </span>
      </span>
    </div>
  )
}
