import { Extension } from '@tiptap/core'
import { closeHistory } from '@tiptap/pm/history'
import type { Node as PMNode } from '@tiptap/pm/model'
import { Plugin, PluginKey } from '@tiptap/pm/state'
import type { EditorView } from '@tiptap/pm/view'

import {
  type BlockContainers,
  blockAt,
  blockDropTarget,
  moveBlockTo
} from './blockActions'

type DraggedBlock = { from: number; containers: BlockContainers }

/** The block being dragged by its handle, per editor. */
export const draggedBlocks = new WeakMap<EditorView, DraggedBlock>()

type Pointer = { clientX: number; clientY: number }

// Columns sit side by side, so a block that can't go in one is refused there
// rather than put before or after them all.
const SIDE_BY_SIDE = new Set(['column', 'columns'])

/**
 * The block at `pos`, or, where its parent can't hold `dragged`, as a section
 * can't hold a section, the nearest block around it whose parent can, so a
 * section dropped on a line in another goes before or after that one.
 */
function outerFit(doc: PMNode, pos: number | null, dragged: PMNode | null) {
  if (pos === null || !dragged) return pos
  let at = pos
  for (;;) {
    const $at = doc.resolve(at)
    const index = $at.index()
    if ($at.depth === 0 || SIDE_BY_SIDE.has($at.parent.type.name)) return at
    if ($at.parent.canReplaceWith(index, index, dragged.type)) return at
    at = $at.before()
  }
}

/**
 * Where the dragged block would go: before the block under the pointer, or
 * after it once the pointer is past its middle. Undefined when no block is
 * being dragged by its handle, and null where it can't go.
 */
function dropTarget(view: EditorView, { clientX, clientY }: Pointer) {
  const dragged = draggedBlocks.get(view)
  if (!dragged) return undefined
  const hit = view.posAtCoords({ left: clientX, top: clientY })
  if (!hit) return null
  const { state } = view
  // Past a section's or a column's last block: its end, as ProseMirror finds.
  const inside = hit.inside >= 0 ? state.doc.nodeAt(hit.inside) : null
  if (inside && dragged.containers.has(inside.type.name)) {
    return blockDropTarget(state.doc, dragged.from, hit.pos, dragged.containers)
  }
  const under = outerFit(
    state.doc,
    blockAt(state, hit.inside >= 0 ? hit.inside : hit.pos, dragged.containers),
    state.doc.nodeAt(dragged.from)
  )
  const dom = under === null ? null : view.nodeDOM(under)
  if (under === null || !(dom instanceof HTMLElement)) return null
  const { top, bottom } = dom.getBoundingClientRect()
  const after = clientY > (top + bottom) / 2
  const at = after ? under + state.doc.nodeAt(under)!.nodeSize : under
  return blockDropTarget(state.doc, dragged.from, at, dragged.containers)
}

// A disabled drop cursor keeps its last line, and leaving the editor clears it.
const clearDropLine = (view: EditorView) =>
  view.dom.dispatchEvent(new DragEvent('dragleave'))

/**
 * Drops a block dragged by its handle before or after the block under the
 * pointer, by which half it's over, as one undo step, and refuses a drop
 * there that can't hold it.
 */
export const BlockDrag = Extension.create({
  name: 'blockDrag',

  // The drop line reads this from the node under the pointer. It runs with
  // each node's own options, so the drag carries the containers.
  extendNodeSchema() {
    return {
      disableDropCursor: (
        view: EditorView,
        hit: { pos: number },
        event: DragEvent
      ) => {
        const target = dropTarget(view, event)
        if (target === undefined) return false
        if (target === null) return true
        // The line goes where `hit` says once this returns, so it moves to
        // the edge the drop will land on.
        hit.pos = target
        return false
      }
    }
  },

  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: new PluginKey('blockDrag'),
        props: {
          handleDOMEvents: {
            dragover: (view, event) => {
              if (dropTarget(view, event) === null) {
                event.dataTransfer!.dropEffect = 'none'
                clearDropLine(view)
              }
              return false
            }
          },
          handleDrop: (view, event) => {
            const dragged = draggedBlocks.get(view)
            if (!dragged) return false
            const to = dropTarget(view, event)
            draggedBlocks.delete(view)
            const tr =
              to == null ? null : moveBlockTo(view.state, dragged.from, to)
            if (tr) view.dispatch(closeHistory(tr))
            view.focus()
            return true
          }
        }
      })
    ]
  }
})
