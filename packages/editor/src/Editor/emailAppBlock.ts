import type { NodeType, Node as PMNode } from '@tiptap/pm/model'
import { Plugin } from '@tiptap/pm/state'
import { Decoration, DecorationSet } from '@tiptap/pm/view'

import type { EditorBlock } from '../extensions'
import { EMAIL_BLOCK } from '../schema/emailPreset'

function marked(doc: PMNode, type: NodeType) {
  const marks: Decoration[] = []
  doc.descendants((node, pos) => {
    if (node.type === type) {
      marks.push(
        Decoration.node(pos, pos + node.nodeSize, { 'data-app-block': '' })
      )
    }
    return !node.isTextblock
  })
  return DecorationSet.create(doc, marks)
}

/**
 * An app's block as an email takes it: where the email's own blocks can sit,
 * so never in a list item or a quote. It's marked with `data-app-block`,
 * whatever draws it, so the canvas spaces what follows it as the email does.
 */
export const asEmailBlock = (block: EditorBlock): EditorBlock => ({
  ...block,
  node: block.node.extend({
    group: EMAIL_BLOCK,
    addProseMirrorPlugins() {
      const { type } = this
      const plugin: Plugin<DecorationSet> = new Plugin({
        state: {
          init: (_, { doc }) => marked(doc, type),
          apply: (tr, previous) =>
            tr.docChanged ? marked(tr.doc, type) : previous
        },
        props: { decorations: (state) => plugin.getState(state) }
      })
      return [...(this.parent?.() ?? []), plugin]
    }
  })
})
