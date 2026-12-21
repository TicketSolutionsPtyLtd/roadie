import type { Command, JSONContent } from '@tiptap/core'
import type { Node as PMNode } from '@tiptap/pm/model'
import { Plugin, PluginKey } from '@tiptap/pm/state'
import { Decoration, DecorationSet } from '@tiptap/pm/view'

import { Lock } from '../schema/emailPreset'
import {
  type EditorLock,
  type LockPlace,
  childPlace,
  lockHolds,
  lockOf
} from '../schema/lock'

/**
 * Set on a transaction that loads a whole value, such as a new `value` from
 * the app, which may hold other locks or none.
 */
export const LOAD_VALUE = 'roadieLoadValue'

export const lockAt = (
  node: PMNode | null | undefined
): EditorLock | undefined => lockOf(node?.attrs.lock)

/** Whether a block or anything in it is locked, so it must stay put. */
export function holdsLock(node: PMNode | null | undefined): boolean {
  if (!node) return false
  if (lockAt(node)) return true
  let held = false
  node.descendants((child) => {
    if (lockAt(child)) held = true
    return !held
  })
  return held
}

/** Whether a block holding `pos` is frozen. */
export function insideFrozen(doc: PMNode, pos: number): boolean {
  const $pos = doc.resolve(Math.max(0, Math.min(pos, doc.content.size)))
  for (let depth = $pos.depth; depth > 0; depth--) {
    if (lockAt($pos.node(depth)) === 'all') return true
  }
  return false
}

/**
 * Whether the blocks from `from` to `to` must stay where they are: one is
 * locked or holds a lock, or a frozen block holds them.
 */
export function pinnedBetween(doc: PMNode, from: number, to: number) {
  let pinned = insideFrozen(doc, from)
  doc.nodesBetween(from, to, (node, pos) => {
    if (pinned) return false
    if (pos >= from && pos + node.nodeSize <= to && lockAt(node)) pinned = true
    return !pinned
  })
  return pinned
}

/** Whether the block starting at `pos`, or one holding it, is frozen. */
export const frozenAt = (doc: PMNode, pos: number) =>
  lockAt(doc.nodeAt(pos)) === 'all' || insideFrozen(doc, pos)

function lockedBlocks(doc: PMNode) {
  const blocks: PMNode[] = []
  doc.descendants((node) => {
    if (lockAt(node)) blocks.push(node)
    // Nothing inside a frozen block can change, so it needn't be read.
    return lockAt(node) !== 'all'
  })
  return blocks
}

const sameRule = (a: PMNode, b: PMNode) =>
  JSON.stringify(a.attrs.showWhen ?? null) ===
  JSON.stringify(b.attrs.showWhen ?? null)

/**
 * Whether every lock sits where it holds (`lockHolds`). One anywhere else
 * would be dropped when the value next loads. Nothing inside a frozen block
 * can change, so it isn't read.
 */
function locksPlaced(doc: PMNode) {
  const placedIn = (node: PMNode, place: LockPlace): boolean => {
    const lock = lockAt(node)
    if (lock && !lockHolds(lock, place)) return false
    if (lock === 'all') return true
    const inside = childPlace(place, lock)
    let placed = true
    node.forEach((child) => {
      placed &&= placedIn(child, inside)
    })
    return placed
  }
  let placed = true
  doc.forEach((block) => {
    placed &&= placedIn(block, 'top')
  })
  return placed
}

/**
 * Whether `after` keeps every locked block of `before`: as many, in the same
 * order, each with its type, lock, and Show to rule, each frozen one whole,
 * and each where its lock holds. A command needn't check locks itself, as
 * one that breaks them is refused.
 */
export function keepsLocks(before: PMNode, after: PMNode) {
  const was = lockedBlocks(before)
  const now = lockedBlocks(after)
  return (
    was.length === now.length &&
    (locksPlaced(after) || !locksPlaced(before)) &&
    was.every((block, i) => {
      const next = now[i]!
      if (next.type !== block.type || lockAt(next) !== lockAt(block)) {
        return false
      }
      return lockAt(block) === 'all' ? block.eq(next) : sameRule(block, next)
    })
  )
}

function frozenDecorations(doc: PMNode) {
  const decorations: Decoration[] = []
  doc.descendants((node, pos) => {
    if (lockAt(node) !== 'all') return true
    decorations.push(
      Decoration.node(pos, pos + node.nodeSize, {
        contenteditable: 'false',
        'data-locked': ''
      })
    )
    return false
  })
  return DecorationSet.create(doc, decorations)
}

const key = new PluginKey<DecorationSet>('roadieEmailLocks')

/**
 * Enter inside a locked text block that stays: the block keeps its lock and
 * the line's start, and the rest goes to an ordinary block after it, or at
 * its start an empty line goes before it. A split would copy the lock to
 * both halves, which the lock guard refuses. A selection that runs on into
 * the next block goes first, as with the usual Enter. At the end of the
 * line or selection, the usual Enter already leaves the lock behind.
 */
const splitLocked: Command = ({ tr, dispatch }) => {
  const { $from, $to } = tr.selection
  const block = $from.parent
  if (
    !block.isTextblock ||
    lockAt(block) !== 'remove' ||
    $to.parentOffset === $to.parent.content.size
  ) {
    return false
  }
  if (dispatch) {
    tr.deleteSelection()
    const { $from: $at } = tr.selection
    if ($at.parentOffset === 0) {
      // At its start, an ordinary empty line goes before it instead.
      const line = $at.node(-1).contentMatchAt($at.index(-1)).defaultType
      if (line) tr.insert($at.before(), line.create())
    } else {
      const attrs = { ...$at.parent.attrs, lock: undefined }
      tr.split($at.pos, 1, [{ type: $at.parent.type, attrs }])
    }
    tr.scrollIntoView()
  }
  return true
}

/** The email preset's lock, enforced while editing. */
export const LockEditing = Lock.extend({
  addKeyboardShortcuts() {
    return { Enter: () => this.editor.commands.command(splitLocked) }
  },
  addProseMirrorPlugins: () => [
    new Plugin<DecorationSet>({
      key,
      filterTransaction: (tr, state) =>
        !tr.docChanged ||
        tr.getMeta(LOAD_VALUE) === true ||
        keepsLocks(state.doc, tr.doc),
      state: {
        init: (_, { doc }) => frozenDecorations(doc),
        apply: (tr, set) => (tr.docChanged ? frozenDecorations(tr.doc) : set)
      },
      props: {
        decorations: (state) => key.getState(state)
      }
    })
  ]
})

/**
 * `content` in place of the email, keeping its locked top-level blocks: those
 * leading it stay first, and the rest go last.
 */
export function withLockedBlocks(
  doc: PMNode,
  content: readonly JSONContent[]
): JSONContent[] {
  const leading: JSONContent[] = []
  const trailing: JSONContent[] = []
  let led = true
  doc.forEach((block) => {
    if (!lockAt(block)) {
      led = false
      return
    }
    ;(led ? leading : trailing).push(block.toJSON() as JSONContent)
  })
  return [...leading, ...content, ...trailing]
}
