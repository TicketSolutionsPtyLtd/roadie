'use client'

import { type KeyboardEvent, useLayoutEffect, useRef, useState } from 'react'

import { Toolbar } from '@base-ui/react/toolbar'
import { CaretDownIcon, DotsThreeIcon } from '@phosphor-icons/react'
import { flushSync } from 'react-dom'

import { Button, IconButton } from '../Button'
import { Menu } from '../Menu'
import {
  RecordsActionReason,
  RecordsMenuActionLabel
} from './RecordsActionReason'
import { SelectionMenu, SelectionNoteInline } from './RecordsSelectionCount'
import type { RecordName, RecordsBulkAction } from './types'
import { useBulkActions } from './useBulkActions'
import { useSelectionNote } from './useSelectionNote'

const MORE = 'More actions'
// The narrowest a cut-short action button gets, in px.
const MIN_ACTION = 72

const width = (element: Element | null | undefined) =>
  element?.getBoundingClientRect().width ?? 0

/** How many actions show as buttons; the rest go in More, which needs its own room. */
export function fittingActions({
  available,
  count,
  actions,
  more,
  gap
}: {
  available: number
  count: number
  actions: readonly number[]
  more: number
  gap: number
}) {
  const used = (shown: number) =>
    actions.slice(0, shown).reduce((sum, action) => sum + gap + action, count)
  if (used(actions.length) <= available) return actions.length
  for (let shown = actions.length - 1; shown > 0; shown--)
    if (used(shown) + gap + more <= available) return shown
  return 0
}

export type RecordsSelectionBarProps = {
  actions: readonly RecordsBulkAction[]
  recordName?: RecordName
}

/** The bulk actions in a layout's header row, such as in place of a wide table's column headers. */
export function RecordsSelectionBar({
  actions,
  recordName
}: RecordsSelectionBarProps) {
  const barRef = useRef<HTMLDivElement>(null)
  const measureRef = useRef<HTMLDivElement>(null)
  const {
    records,
    running,
    start,
    reasonFor,
    confirm,
    clearSelection,
    offerAll,
    selectedLabel,
    allLabel
  } = useBulkActions({ actions, recordName, barRef })
  const [shown, setShown] = useState(actions.length)
  // Where the note fits: beside the count, or at the top of its menu.
  const [noteInline, setNoteInline] = useState(true)
  const { note } = useSelectionNote()
  const labels = actions.map((action) => action.label).join('\n')

  useLayoutEffect(() => {
    const bar = barRef.current
    const measure = measureRef.current
    if (!bar || !measure) return
    const fit = (sync: boolean) => {
      const part = (slot: string) =>
        measure.querySelectorAll(`[data-slot="${slot}"]`)
      const available =
        width(bar) - (parseFloat(getComputedStyle(bar).paddingInlineEnd) || 0)
      const count = width(part('records-bulk-count')[0])
      const noteWidth = width(part('records-bulk-note')[0])
      const more = width(part('records-bulk-more')[0])
      const gap = parseFloat(getComputedStyle(bar).columnGap) || 0
      const actionWidths = [...part('records-bulk-action')].map(width)
      const fits = (fixed: number) =>
        fittingActions({
          available,
          count: fixed,
          actions: actionWidths,
          more,
          gap
        })
      // The note stays beside the count while the first action fits too;
      // otherwise it moves into the count's menu, so the action keeps its label.
      const withNote =
        noteWidth > 0 ? fits(count + gap + noteWidth) : fits(count)
      const inlineNext =
        noteWidth === 0 || actionWidths.length === 0 || withNote > 0
      const next = inlineNext ? withNote : fits(count)
      // The first action stays, cut short, wherever a short button still fits.
      const shownNext =
        next > 0 ||
        actionWidths.length === 0 ||
        count + 2 * gap + more + MIN_ACTION > available
          ? next
          : 1
      const apply = () => {
        setShown(shownNext)
        setNoteInline(inlineNext)
      }
      // Synchronously, so a resize never paints a frame of overflowing buttons.
      if (sync) flushSync(apply)
      else apply()
    }
    // A layout effect's own update already lands before paint.
    fit(false)
    const observer = new ResizeObserver(() => fit(true))
    observer.observe(bar)
    observer.observe(measure)
    return () => observer.disconnect()
  }, [labels])

  const busy = { disabled: running !== null, focusableWhenDisabled: true }
  const inline = actions.slice(0, shown)
  const overflow = actions.slice(shown)
  const count = (
    <>
      {selectedLabel}
      <CaretDownIcon weight='bold' className='size-4' aria-hidden />
    </>
  )
  const actionContent = (action: RecordsBulkAction) => (
    <>
      {action.icon}
      {action.label}
    </>
  )

  return (
    <Toolbar.Root
      ref={barRef}
      aria-label='Bulk actions'
      data-slot='records-bulk-actions'
      onKeyDown={(event: KeyboardEvent<HTMLDivElement>) => {
        if (event.key !== 'Escape' || event.defaultPrevented) return
        // A portalled menu's keys bubble here through React; its Escape is its own.
        if (!event.currentTarget.contains(event.target as Node)) return
        // Always selecting has no mode to leave, and keeps its selection.
        if (records.alwaysSelecting) return
        event.preventDefault()
        // In Select mode, as a re-flowed table's bar is, Escape leaves it, as the floating bar's does.
        if (records.selecting) records.setSelecting(false)
        else clearSelection()
      }}
      className='relative flex h-full min-w-0 flex-1 items-center gap-2 pe-2 text-sm font-normal'
    >
      <SelectionMenu
        label={selectedLabel}
        offerAll={offerAll}
        allLabel={allLabel}
        onClear={clearSelection}
        renderTrigger={(button) => <Toolbar.Button render={button} />}
        note={noteInline ? undefined : note}
      />
      {noteInline && <SelectionNoteInline />}
      {inline.map((action, index) => {
        const reason = reasonFor(action)
        return (
          <RecordsActionReason key={`${action.label}-${index}`} reason={reason}>
            <Toolbar.Button
              disabled={running !== null || reason !== undefined}
              focusableWhenDisabled
              aria-busy={running === index || undefined}
              onClick={() => start(index)}
              render={
                // A first action kept in a tight bar shrinks, its label cut short.
                <Button
                  size='sm'
                  emphasis='subtle'
                  intent={action.intent}
                  className='min-w-0'
                >
                  {action.icon}
                  <span className='truncate'>{action.label}</span>
                </Button>
              }
            />
          </RecordsActionReason>
        )
      })}
      {overflow.length > 0 && (
        <Menu>
          <Menu.Trigger
            render={
              <Toolbar.Button
                {...busy}
                aria-busy={(running !== null && running >= shown) || undefined}
                render={
                  <IconButton size='sm' emphasis='subtler' aria-label={MORE}>
                    <DotsThreeIcon
                      weight='bold'
                      className='size-4'
                      aria-hidden
                    />
                  </IconButton>
                }
              />
            }
          />
          <Menu.Content align='start'>
            {overflow.map((action, offset) => {
              const reason = reasonFor(action)
              return (
                <Menu.Item
                  key={`${action.label}-${shown + offset}`}
                  icon={action.icon}
                  intent={action.intent}
                  disabled={reason !== undefined}
                  onClick={() => start(shown + offset)}
                >
                  <RecordsMenuActionLabel
                    label={action.label}
                    reason={reason}
                  />
                </Menu.Item>
              )
            })}
          </Menu.Content>
        </Menu>
      )}
      {/* Every part at its natural width, to decide what fits; clipped, so it adds no scrollable overflow. */}
      <div
        aria-hidden
        inert
        className='invisible absolute inset-0 overflow-hidden'
      >
        <div ref={measureRef} className='flex w-max gap-2'>
          <span
            data-slot='records-bulk-count'
            className='flex items-center gap-2'
          >
            <Button
              size='sm'
              emphasis='subtler'
              tabIndex={-1}
              className='shrink-0 text-strong tabular-nums'
            >
              {count}
            </Button>
          </span>
          {note && (
            <span
              data-slot='records-bulk-note'
              className='text-xs whitespace-nowrap'
            >
              {note}
            </span>
          )}
          {actions.map((action, index) => (
            <span
              key={`${action.label}-${index}`}
              data-slot='records-bulk-action'
              className='flex'
            >
              <Button size='sm' emphasis='subtle' tabIndex={-1}>
                {actionContent(action)}
              </Button>
            </span>
          ))}
          <span data-slot='records-bulk-more' className='flex'>
            <IconButton
              size='sm'
              emphasis='subtler'
              aria-label={MORE}
              tabIndex={-1}
            >
              <DotsThreeIcon weight='bold' className='size-4' aria-hidden />
            </IconButton>
          </span>
        </div>
      </div>
      {confirm}
    </Toolbar.Root>
  )
}
RecordsSelectionBar.displayName = 'RecordsSelectionBar'
