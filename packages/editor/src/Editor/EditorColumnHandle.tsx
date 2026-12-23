'use client'

import { type CSSProperties, useLayoutEffect, useRef, useState } from 'react'

import {
  ArrowDownIcon,
  ArrowLeftIcon,
  ArrowRightIcon,
  ArrowUpIcon,
  CopySimpleIcon,
  DotsSixIcon,
  TrashIcon
} from '@phosphor-icons/react'
import { closeHistory } from '@tiptap/pm/history'
import type { Transaction } from '@tiptap/pm/state'
import type { Editor as TiptapEditor } from '@tiptap/react'

import { IconButton } from '@oztix/roadie-components/button'
import { Menu } from '@oztix/roadie-components/menu'
import { cn } from '@oztix/roadie-core/utils'

import {
  canAddColumn,
  canMoveColumn,
  canRemoveColumn,
  deleteColumn,
  duplicateColumn,
  moveColumn,
  moveColumnTo
} from './blockActions'
import { pinnedBetween } from './emailLocks'
import { focusEditor } from './focusEditor'

const HANDLE_SIZE = 24
// How far a press moves before it's a drag rather than a click.
const DRAG_START = 4
// Room kept between the grip and the section's toolbar.
const CLEAR = 4
// A thumb's target, on a phone or a coarse pointer.
const TARGET_SIZE = 44

type Flow = 'row' | 'stacked' | 'stacked-reversed'

// How the row lays its columns out on screen: side by side, or stacked on a
// phone, from the last column up when it stacks right first.
function flowOf(column: HTMLElement): Flow {
  const [first, second] = Array.from(
    column.parentElement?.children ?? [],
    (child) => child.getBoundingClientRect()
  )
  if (!first || !second) return 'row'
  if (second.top >= first.bottom - 1) return 'stacked'
  return first.top >= second.bottom - 1 ? 'stacked-reversed' : 'row'
}

const MOVES = {
  row: [
    { label: 'Move left', icon: ArrowLeftIcon, step: -1 },
    { label: 'Move right', icon: ArrowRightIcon, step: 1 }
  ],
  stacked: [
    { label: 'Move up', icon: ArrowUpIcon, step: -1 },
    { label: 'Move down', icon: ArrowDownIcon, step: 1 }
  ],
  'stacked-reversed': [
    { label: 'Move up', icon: ArrowUpIcon, step: 1 },
    { label: 'Move down', icon: ArrowDownIcon, step: -1 }
  ]
} as const

type EditorColumnHandleProps = {
  editor: TiptapEditor
  wrapper: HTMLElement
  /** Where the column the block handle's block sits in starts. */
  column: number | null
  /** The column its menu is open on, kept by the block handle through edits. */
  menuAt: number | null
  onMenuAtChange: (pos: number | null) => void
  /** The column being dragged, and where its drop line is. */
  drag: ColumnDrag | null
  onDragChange: (drag: ColumnDrag | null) => void
}

const overlaps = (a: DOMRect, b: DOMRect) =>
  a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom

/** The visible toolbar on the section's top edge, if the column is in one. */
function sectionToolbar(column: HTMLElement) {
  const box = column
    .closest('[data-type="section"]')
    ?.querySelector(':scope > [data-slot="editor-section-toolbar"] > *')
    ?.getBoundingClientRect()
  return box && box.width > 0 ? box : undefined
}

/**
 * Where the grip goes so the toolbar on its section's top edge doesn't cover
 * it: centred on the column's edge, else before the toolbar, else at the
 * column's start, else just under the toolbar, where a long rule's badge
 * spans the column.
 */
function clearOfSection(column: HTMLElement, grip: DOMRect, box: DOMRect) {
  const taken = sectionToolbar(column)
  if (!taken || !overlaps(taken, grip)) return grip
  const at = (left: number, top = grip.top) =>
    new DOMRect(left, top, HANDLE_SIZE, HANDLE_SIZE)
  return (
    [at(taken.left - CLEAR - HANDLE_SIZE), at(box.left)].find(
      (place) => place.left >= box.left && !overlaps(taken, place)
    ) ?? at(grip.left, taken.bottom + CLEAR)
  )
}

/**
 * How far a thumb's target reaches past the grip, as a CSS inset. It grows up
 * and out, never down over the column's first line, and stops short of the
 * section's toolbar and of a column stacked above.
 */
function targetInset(column: HTMLElement, grip: DOMRect) {
  const side = (TARGET_SIZE - HANDLE_SIZE) / 2
  const reach = { up: side * 2, left: side, right: side }
  const above = othersOf(column)
    .map((other) => other.getBoundingClientRect())
    .filter(
      (other) =>
        other.bottom <= grip.bottom &&
        other.left < grip.right &&
        other.right > grip.left
    )
  for (const other of above) {
    reach.up = Math.min(reach.up, Math.max(0, grip.top - other.bottom))
  }
  const pill = sectionToolbar(column)
  if (pill && pill.bottom > grip.top - reach.up && pill.top < grip.bottom) {
    if (pill.left >= grip.right) {
      reach.right = Math.min(side, pill.left - grip.right)
    } else if (pill.right <= grip.left) {
      reach.left = Math.min(side, grip.left - pill.right)
    } else {
      reach.up = Math.min(reach.up, Math.max(0, grip.top - pill.bottom))
    }
  }
  return `${-reach.up}px ${-reach.right}px 0 ${-reach.left}px`
}

/** The row's other columns, in order, with their boxes. */
function othersOf(column: HTMLElement) {
  return Array.from(column.parentElement?.children ?? []).filter(
    (child): child is HTMLElement =>
      child !== column && child instanceof HTMLElement
  )
}

/**
 * Where the column lands among the others for a pointer at (x, y): how many
 * of them come before it, along the way the row runs on screen.
 */
function landingIndex(column: HTMLElement, flow: Flow, x: number, y: number) {
  const across = flow === 'row'
  const middle = (element: Element) => {
    const box = element.getBoundingClientRect()
    return across ? box.left + box.width / 2 : box.top + box.height / 2
  }
  const all = Array.from(column.parentElement?.children ?? [])
  // Which way the document runs on screen: right to left in RTL, up the
  // screen when a phone stacks the last column first.
  const forward = Math.sign(middle(all.at(-1)!) - middle(all[0]!)) || 1
  const pointer = across ? x : y
  return othersOf(column).filter(
    (other) => (middle(other) - pointer) * forward < 0
  ).length
}

/** The drop line: in the gap before the column it lands ahead of. */
function dropLine(
  column: HTMLElement,
  flow: Flow,
  index: number,
  frame: DOMRect
) {
  const others = othersOf(column)
  const all = Array.from(column.parentElement?.children ?? [])
  const target = others[Math.min(index, others.length - 1)]!
  const box = target.getBoundingClientRect()
  const first = all[0]!.getBoundingClientRect()
  const last = all.at(-1)!.getBoundingClientRect()
  const afterLast = index >= others.length
  if (flow === 'row') {
    const leftToRight = last.left >= first.left
    const atStart = afterLast !== leftToRight
    const x = (atStart ? box.left : box.right) + (atStart ? -6 : 4)
    return {
      top: box.top - frame.top,
      left: x - frame.left,
      width: 2,
      height: box.height
    }
  }
  const downward = last.top >= first.top
  const above = afterLast !== downward
  const y = (above ? box.top : box.bottom) + (above ? -6 : 4)
  return {
    top: y - frame.top,
    left: box.left - frame.left,
    width: box.width,
    height: 2
  }
}

type DropLine = ReturnType<typeof dropLine>

export type ColumnDrag = { at: number; line: DropLine }

/**
 * A grip on the top edge of the column holding the hovered or caret's
 * block. Dragging it moves the column along its row; clicking it opens a menu
 * that moves, copies or deletes the whole column.
 */
export function EditorColumnHandle({
  editor,
  wrapper,
  column,
  menuAt,
  onMenuAtChange: setMenuAt,
  drag,
  onDragChange
}: EditorColumnHandleProps) {
  const [place, setPlace] = useState<{
    top: number
    left: number
    flow: Flow
    target: string
  } | null>(null)
  // The click a drag ends with isn't one that opens the menu.
  const dragged = useRef(false)
  const shown = menuAt ?? drag?.at ?? column
  const line = drag?.line

  useLayoutEffect(() => {
    const dom = shown === null ? null : editor.view.nodeDOM(shown)
    if (!(dom instanceof HTMLElement)) {
      setPlace(null)
      return
    }
    const box = dom.getBoundingClientRect()
    const frame = wrapper.getBoundingClientRect()
    // Across the column's outline, so it reads as the column's own.
    const edge =
      box.top - (parseFloat(getComputedStyle(dom).outlineOffset) || 0)
    const grip = new DOMRect(
      box.left + (box.width - HANDLE_SIZE) / 2,
      edge - HANDLE_SIZE / 2,
      HANDLE_SIZE,
      HANDLE_SIZE
    )
    const clear = clearOfSection(dom, grip, box)
    const top = clear.top - frame.top
    const left = clear.left - frame.left
    const flow = flowOf(dom)
    const target = targetInset(dom, clear)
    // After every render, as an edit anywhere above can move the column.
    setPlace((last) =>
      last?.top === top &&
      last.left === left &&
      last.flow === flow &&
      last.target === target
        ? last
        : { top, left, flow, target }
    )
  })

  if (shown === null || !place) return null
  const { doc } = editor.state
  const node = doc.nodeAt(shown)
  if (node?.type.name !== 'column') return null
  // A locked column, or one in a frozen block, stays where it is as it is.
  const pinned = pinnedBetween(doc, shown, shown + node.nodeSize)

  const run = (action: () => Transaction | null) => {
    const tr = action()
    if (tr) editor.view.dispatch(closeHistory(tr))
  }
  // The menu stays open on the column where it lands.
  const move = (step: -1 | 1) => {
    run(() => moveColumn(editor.state, shown, step))
    const { $from } = editor.state.selection
    for (let depth = $from.depth; depth > 0; depth--) {
      if ($from.node(depth).type.name === 'column') {
        setMenuAt($from.before(depth))
        return
      }
    }
  }

  const columnDom = (at: number) => {
    const dom = editor.view.nodeDOM(at)
    return dom instanceof HTMLElement ? dom : null
  }

  // Followed on the window from the press, so a drag that leaves the grip
  // still lands, and the grip needs no pointer capture.
  const onPointerDown = (event: React.PointerEvent<HTMLElement>) => {
    if (event.button !== 0 || !editor.isEditable || pinned) return
    dragged.current = false
    const { pointerId, clientX: startX, clientY: startY } = event
    const { flow } = place
    // The column, followed through edits made while it's dragged.
    let at = shown
    let index: number | undefined
    const follow = (moved: PointerEvent) => {
      if (moved.pointerId !== pointerId) return
      const far =
        index !== undefined ||
        Math.hypot(moved.clientX - startX, moved.clientY - startY) >= DRAG_START
      const dom = columnDom(at)
      if (!far || !dom || othersOf(dom).length === 0) return
      index = landingIndex(dom, flow, moved.clientX, moved.clientY)
      onDragChange({
        at,
        line: dropLine(dom, flow, index, wrapper.getBoundingClientRect())
      })
    }
    const remap = ({ transaction }: { transaction: Transaction }) => {
      if (!transaction.docChanged) return
      const mapped = transaction.mapping.mapResult(at)
      if (mapped.deleted) stop()
      else at = mapped.pos
    }
    const stop = () => {
      window.removeEventListener('pointermove', follow)
      window.removeEventListener('pointerup', drop)
      window.removeEventListener('pointercancel', cancel)
      editor.off('transaction', remap)
      editor.off('destroy', stop)
      onDragChange(null)
    }
    const cancel = (cancelled: PointerEvent) => {
      if (cancelled.pointerId === pointerId) stop()
    }
    const drop = (released: PointerEvent) => {
      if (released.pointerId !== pointerId) return
      stop()
      // A drag the editor turned read-only, or left the page, during lands
      // nowhere.
      if (
        index === undefined ||
        !editor.isEditable ||
        !editor.view.dom.isConnected
      ) {
        return
      }
      dragged.current = true
      const dom = columnDom(at)
      const to = dom
        ? landingIndex(dom, flow, released.clientX, released.clientY)
        : index
      run(() => moveColumnTo(editor.state, at, to))
      focusEditor(editor)
    }
    window.addEventListener('pointermove', follow)
    window.addEventListener('pointerup', drop)
    window.addEventListener('pointercancel', cancel)
    editor.on('transaction', remap)
    // The editor going takes the drag with it.
    editor.on('destroy', stop)
  }

  return (
    <>
      {line ? (
        <div
          aria-hidden
          data-slot='editor-column-drop'
          className='pointer-events-none absolute z-2 rounded-full bg-strong forced-color-adjust-none intent-accent forced-colors:bg-[Highlight]'
          style={line}
        />
      ) : null}
      <Menu
        open={menuAt !== null}
        onOpenChange={(open) => {
          if (!open) setMenuAt(null)
        }}
      >
        <Menu.Trigger
          render={
            <IconButton
              size='xs'
              // A tab on the column's outline, solid so the line doesn't
              // run through it.
              emphasis='normal'
              aria-label='Column actions'
              // As the block grip: shown only by its column, so no Tab stop.
              tabIndex={-1}
              data-slot='editor-column-handle'
              // Over the section's toolbar where they meet, so it's always
              // the grip a press lands on.
              className={cn(
                'absolute z-2 cursor-grab touch-none active:cursor-grabbing',
                'max-sm:before:absolute max-sm:before:inset-(--column-grip-target)',
                'pointer-coarse:before:absolute pointer-coarse:before:inset-(--column-grip-target)'
              )}
              style={
                {
                  top: place.top,
                  left: place.left,
                  '--column-grip-target': place.target
                } as CSSProperties
              }
              onPointerDown={onPointerDown}
              // Keeps the editor's focus, and with it the grip and its
              // column, through a drag.
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => {
                if (dragged.current) {
                  dragged.current = false
                  return
                }
                setMenuAt(shown)
              }}
            >
              <DotsSixIcon weight='bold' className='size-4' aria-hidden />
            </IconButton>
          }
        />
        <Menu.Content
          side='top'
          align='center'
          finalFocus={() => {
            focusEditor(editor)
            return false
          }}
        >
          <Menu.Group>
            <Menu.GroupLabel>Column</Menu.GroupLabel>
            {MOVES[place.flow].map(({ label, icon: Icon, step }) => (
              <Menu.Item
                key={label}
                icon={<Icon weight='bold' />}
                disabled={pinned || !canMoveColumn(doc, shown, step)}
                closeOnClick={false}
                onClick={() => move(step)}
              >
                {label}
              </Menu.Item>
            ))}
            <Menu.Item
              icon={<CopySimpleIcon weight='bold' />}
              disabled={pinned || !canAddColumn(doc, shown)}
              onClick={() => run(() => duplicateColumn(editor.state, shown))}
            >
              Duplicate
            </Menu.Item>
            <Menu.Separator />
            <Menu.Item
              icon={<TrashIcon weight='bold' />}
              intent='danger'
              disabled={pinned || !canRemoveColumn(doc, shown)}
              onClick={() => run(() => deleteColumn(editor.state, shown))}
            >
              Delete
            </Menu.Item>
          </Menu.Group>
        </Menu.Content>
      </Menu>
    </>
  )
}
