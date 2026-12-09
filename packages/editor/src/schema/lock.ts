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

// `inside` is the lock of the top-level block holding the node.
function placed(node: JSONContent, inside: EditorLock | 'none'): JSONContent {
  const lock = lockOf(node.attrs?.lock)
  const keeps = inside === 'remove' ? lock === 'all' : false
  const kept = keeps ? node : withoutLock(node)
  const within = keeps ? 'all' : inside === 'remove' ? 'remove' : 'none'
  return node.content
    ? { ...kept, content: node.content.map((child) => placed(child, within)) }
    : kept
}

/**
 * Keeps a lock only where it holds: on a top-level block, and `all` on a
 * block inside a top-level `remove` block. A lock inside an unlocked block
 * could be lost or hidden by a change to that block, so it's dropped.
 */
export function placedLocks(doc: JSONContent): JSONContent {
  return {
    ...doc,
    content: doc.content?.map((block) => {
      const lock = lockOf(block.attrs?.lock)
      const kept = lock ? block : withoutLock(block)
      return kept.content
        ? {
            ...kept,
            content: kept.content.map((child) =>
              placed(child, lock === 'remove' ? 'remove' : 'none')
            )
          }
        : kept
    })
  }
}
