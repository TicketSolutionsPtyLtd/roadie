import { getSchema } from '@tiptap/core'
import { Node } from '@tiptap/pm/model'
import { EditorState, TextSelection, type Transaction } from '@tiptap/pm/state'
import { describe, expect, it } from 'vitest'

import { type JSONContent, presets } from '../schema'
import { footerStaysLast } from './emailFooter'

const schema = getSchema(presets.email)

const p = (text: string): JSONContent => ({
  type: 'paragraph',
  content: [{ type: 'text', text }]
})
const section = (
  attrs: JSONContent['attrs'],
  ...content: JSONContent[]
): JSONContent => ({ type: 'section', attrs, content })
const footer = (attrs: JSONContent['attrs'] = {}) =>
  section({ look: 'page', ...attrs }, p('Unsubscribe'))
const node = (content: JSONContent) => schema.nodeFromJSON(content)

const stateOf = (...content: JSONContent[]) =>
  EditorState.create({
    doc: Node.fromJSON(schema, { type: 'doc', content }),
    plugins: [footerStaysLast()]
  })
// As a view dispatches it, so each plugin's appended transaction runs too.
const run = (state: EditorState, tr: Transaction) =>
  state.applyTransaction(tr).state
const blocks = (state: EditorState) => state.doc.toJSON().content
const docOf = (...content: JSONContent[]) =>
  Node.fromJSON(schema, { type: 'doc', content }).toJSON().content

describe('footerStaysLast', () => {
  it('puts a block added after a page section at the end above it', () => {
    const state = stateOf(p('Hi'), footer())
    const next = run(
      state,
      state.tr.insert(state.doc.content.size, node(p('Late')))
    )
    expect(blocks(next)).toEqual(docOf(p('Hi'), p('Late'), footer()))
  })

  it('keeps the caret in the block it moves', () => {
    const state = stateOf(p('Hi'), footer())
    const end = state.doc.content.size
    const tr = state.tr.insert(end, node(p('Late')))
    tr.setSelection(TextSelection.create(tr.doc, end + 3))
    const next = run(state, tr)
    const { $from } = next.selection
    expect([$from.parent.textContent, $from.parentOffset]).toEqual(['Late', 2])
  })

  it('keeps a locked footer last too', () => {
    const locked = footer({ lock: 'remove' })
    const state = stateOf(p('Hi'), locked)
    const next = run(
      state,
      state.tr.insert(state.doc.content.size, node(p('Late')))
    )
    expect(blocks(next)).toEqual(docOf(p('Hi'), p('Late'), locked))
  })

  it('lets the page section itself move up', () => {
    const state = stateOf(p('Hi'), footer())
    const at = state.doc.child(0).nodeSize
    const tr = state.tr.delete(at, state.doc.content.size)
    tr.insert(0, node(footer()))
    expect(blocks(run(state, tr))).toEqual(docOf(footer(), p('Hi')))
  })

  it.each([
    ['a page section mid-email', [p('Hi'), footer(), p('Bye')]],
    [
      'a tinted section at the end',
      [p('Hi'), section({ look: 'tint' }, p('a'))]
    ]
  ])('leaves a block added after %s', (_name, content) => {
    const state = stateOf(...content)
    const next = run(
      state,
      state.tr.insert(state.doc.content.size, node(p('Late')))
    )
    expect(blocks(next)).toEqual(docOf(...content, p('Late')))
  })
})
