import { Editor, Node } from '@tiptap/core'
import { describe, expect, it } from 'vitest'

import { presets } from './presets'

const VIDEO = { provider: 'youtube', id: 'exampleVid1' }

const text = (value: string) => [{ type: 'text', text: value }]
const paragraph = (value: string) => ({
  type: 'paragraph',
  content: text(value)
})

// An app's own block that Backspace and paste stay inside, with text only.
const notice = Node.create({
  name: 'notice',
  group: 'block',
  content: 'inline*',
  isolating: true,
  renderHTML: () => ['div', 0]
})

function editorAt(value: string, block: object) {
  const editor = new Editor({
    element: null,
    extensions: [...presets.rich, notice],
    content: { type: 'doc', content: [block] }
  })
  let end = 0
  editor.state.doc.descendants((node, pos) => {
    if (node.text === value) end = pos + node.nodeSize
  })
  editor.commands.setTextSelection(end)
  return editor
}

describe('setEmbed', () => {
  it.each([
    ['a list item', { type: 'listItem', content: [paragraph('Doors 7pm')] }],
    ['a quote', { type: 'blockquote', content: [paragraph('Doors 7pm')] }],
    ['an app’s isolating block', { type: 'notice', content: text('Doors 7pm') }]
  ])('embeds from %s', (_name, block) => {
    const editor = editorAt(
      'Doors 7pm',
      block.type === 'listItem'
        ? { type: 'bulletList', content: [block] }
        : block
    )

    expect(editor.can().setEmbed(VIDEO)).toBe(true)
    expect(editor.commands.setEmbed(VIDEO)).toBe(true)
    expect(JSON.stringify(editor.getJSON())).toContain('"type":"embed"')
  })

  it('leaves a table as it is from one of its cells', () => {
    const editor = editorAt('9pm', {
      type: 'table',
      content: [
        {
          type: 'tableRow',
          content: [
            { type: 'tableHeader', content: [paragraph('Set')] },
            { type: 'tableCell', content: [paragraph('9pm')] }
          ]
        }
      ]
    })
    const before = editor.getJSON()

    expect(editor.can().setEmbed(VIDEO)).toBe(false)
    expect(editor.commands.setEmbed(VIDEO)).toBe(false)
    expect(editor.getJSON()).toEqual(before)
  })
})
