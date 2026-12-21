import type { JSONContent } from '@tiptap/core'

/**
 * How an app locks a block of an email. `remove`: the block stays where it
 * is, and can't be deleted, moved, duplicated, or turned into another block,
 * nor its Show to rule changed, while its content stays editable. `all`: as
 * `remove`, and its content is frozen too.
 */
export type EditorLock = 'remove' | 'all'

export const LOCKS: readonly EditorLock[] = ['remove', 'all']

export const lockOf = (value: unknown): EditorLock | undefined =>
  LOCKS.includes(value as EditorLock) ? (value as EditorLock) : undefined

/** The email preset's nodes that take a lock. */
export const LOCKABLE = [
  'paragraph',
  'heading',
  'bulletList',
  'orderedList',
  'section',
  'columns',
  'column',
  'button',
  'image',
  'spacer',
  'horizontalRule'
] as const

function withoutLock(node: JSONContent): JSONContent {
  if (node.attrs?.lock === undefined) return node
  const attrs = { ...node.attrs }
  delete attrs.lock
  const kept = { ...node }
  delete kept.attrs
  return Object.keys(attrs).length > 0 ? { ...kept, attrs } : kept
}

/**
 * Where a block sits, for whether its lock holds: at the top level, inside a
 * top-level `remove` block with no frozen block between, or anywhere else.
 */
export type LockPlace = 'top' | 'inRemove' | 'elsewhere'

/**
 * Whether a lock holds where it sits: any lock on a top-level block, and
 * `all` on a block inside a top-level `remove` block. A lock inside an
 * unlocked or frozen block could be lost or hidden by a change to that block.
 */
export const lockHolds = (
  lock: EditorLock | undefined,
  place: LockPlace
): boolean =>
  lock !== undefined &&
  (place === 'top' || (place === 'inRemove' && lock === 'all'))

/** Where the children of a block with `lock`, sitting at `place`, sit. */
export function childPlace(
  place: LockPlace,
  lock: EditorLock | undefined
): LockPlace {
  if (place === 'top') return lock === 'remove' ? 'inRemove' : 'elsewhere'
  if (place === 'inRemove') return lock === 'all' ? 'elsewhere' : 'inRemove'
  return 'elsewhere'
}

function placed(node: JSONContent, place: LockPlace): JSONContent {
  const lock = lockOf(node.attrs?.lock)
  const kept = lockHolds(lock, place) ? node : withoutLock(node)
  const inside = childPlace(place, lock)
  return node.content
    ? { ...kept, content: node.content.map((child) => placed(child, inside)) }
    : kept
}

/** Keeps a lock only where it holds, as `lockHolds` says. */
export function placedLocks(doc: JSONContent): JSONContent {
  return {
    ...doc,
    content: doc.content?.map((block) => placed(block, 'top'))
  }
}
