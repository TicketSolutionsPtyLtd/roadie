import type { Node as PMNode } from '@tiptap/pm/model'
import {
  Plugin,
  PluginKey,
  Selection,
  type Transaction
} from '@tiptap/pm/state'

/** A section on the page colour, outside the card, as a footer sits. */
export const isPageSection = (node: PMNode | null | undefined) =>
  node?.type.name === 'section' && node.attrs.look === 'page'

// Where the page section that ended the email before `trs` sits after them,
// if it's still a top-level page section.
function footerAfter(
  before: PMNode,
  after: PMNode,
  trs: readonly Transaction[]
) {
  const last = before.lastChild
  if (!isPageSection(last)) return undefined
  let pos = before.content.size - last!.nodeSize
  for (const tr of trs) {
    const mapped = tr.mapping.mapResult(pos, 1)
    // Moved or removed by the author, so where it went is their call.
    if (mapped.deleted) return undefined
    pos = mapped.pos
  }
  const $pos = after.resolve(pos)
  return $pos.depth === 0 && isPageSection(after.nodeAt(pos)) ? pos : undefined
}

// The selection's positions moved by `offset`, for one inside the blocks
// that move up.
function shifted(selection: Selection, doc: PMNode, offset: number) {
  const json = selection.toJSON() as Record<string, unknown>
  for (const field of ['anchor', 'head', 'pos']) {
    if (typeof json[field] === 'number') {
      json[field] = (json[field] as number) + offset
    }
  }
  return Selection.fromJSON(doc, json)
}

/**
 * Keeps a page section that ends the email last, as a footer stays at the
 * bottom: a block added or moved after it goes just above it instead. One the
 * author moves up stays where they put it, and one mid-email splits the card
 * as before.
 */
export const footerStaysLast = () =>
  new Plugin({
    key: new PluginKey('roadieEmailFooter'),
    appendTransaction: (trs, oldState, newState) => {
      if (!trs.some((tr) => tr.docChanged)) return null
      const { doc } = newState
      const pos = footerAfter(oldState.doc, doc, trs)
      if (pos === undefined) return null
      const end = pos + doc.nodeAt(pos)!.nodeSize
      const size = doc.content.size
      if (end === size) return null
      const tail = doc.slice(end, size).content
      const tr = newState.tr.delete(end, size).insert(pos, tail)
      const { selection } = newState
      if (selection.from >= end) {
        tr.setSelection(shifted(selection, tr.doc, pos - end))
      }
      return tr
    }
  })
