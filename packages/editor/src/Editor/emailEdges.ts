import type { Node as PMNode } from '@tiptap/pm/model'
import { Plugin } from '@tiptap/pm/state'
import { Decoration, DecorationSet } from '@tiptap/pm/view'

import { sectionLook } from '../schema/emailAttrs'
import { isPageSection } from './emailFooter'

const units = (count: number) => `calc(var(--spacing) * ${count})`

// The space between a block and the card's edge, as renderEmail sends it. 8px
// of the card's 32px is a text block's own, which a spacer has none of and a
// band holds inside it. A band that always sends stops at the card's corners.
function edgeSpace(block: PMNode) {
  if (block.type.name === 'spacer') return units(6)
  if (!sectionLook(block.attrs).look) return units(8)
  return block.attrs.showWhen ? units(6) : 'var(--radius-md)'
}

// The canvas pads its first and last block 32px, so each gives back what it
// doesn't need. A page section keeps the 24px of page outside it.
const inset = (block: PMNode) =>
  isPageSection(block) ? units(-2) : `calc(${edgeSpace(block)} - ${units(8)})`

function edges(doc: PMNode) {
  const marks: Decoration[] = []
  doc.forEach((block, pos, index) => {
    const before = index > 0 ? doc.child(index - 1) : undefined
    const after = doc.maybeChild(index + 1)
    const isPage = isPageSection(block)
    const style: string[] = []
    if (!before) style.push(`margin-block-start: ${inset(block)}`)
    else if (isPage && isPageSection(before)) {
      style.push('margin-block-start: 0')
    } else if (isPage || isPageSection(before)) {
      const card = isPage ? before : block
      style.push(`margin-block-start: ${edgeSpace(card)}`)
    }
    if (!after) style.push(`margin-block-end: ${inset(block)}`)
    const attrs = {
      ...(style.length > 0 && { style: style.join('; ') }),
      ...(isPage && {
        ...(!before && { 'data-starts': '' }),
        ...(!after && { 'data-ends': '' }),
        ...(before && !isPageSection(before) && { 'data-card-above': '' }),
        ...(after && !isPageSection(after) && { 'data-card-below': '' })
      })
    }
    if (Object.keys(attrs).length > 0) {
      marks.push(Decoration.node(pos, pos + block.nodeSize, attrs))
    }
  })
  return DecorationSet.create(doc, marks)
}

/**
 * Spaces the blocks at the card's edges, and marks where a page section meets
 * the card. It reads the doc, not the page's elements, as the gap cursor is an
 * element there too and mustn't move the block beside it.
 */
export function emailEdges() {
  const plugin: Plugin<DecorationSet> = new Plugin({
    state: {
      init: (_, { doc }) => edges(doc),
      apply: (tr, previous) => (tr.docChanged ? edges(tr.doc) : previous)
    },
    props: { decorations: (state) => plugin.getState(state) }
  })
  return plugin
}
