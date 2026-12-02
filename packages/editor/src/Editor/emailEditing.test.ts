import { getSchema } from '@tiptap/core'
import { AllSelection, EditorState, NodeSelection } from '@tiptap/pm/state'
import { describe, expect, it } from 'vitest'

import { presets } from '../schema'
import { selectedColumns } from './emailEditing'

const schema = getSchema(presets.email)
const doc = schema.nodeFromJSON({
  type: 'doc',
  content: [
    {
      type: 'columns',
      content: ['Velvet', 'Saltbush'].map((text) => ({
        type: 'column',
        content: [{ type: 'paragraph', content: [{ type: 'text', text }] }]
      }))
    }
  ]
})

describe('selectedColumns', () => {
  it('finds a row selected whole', () => {
    const selection = NodeSelection.create(doc, 0)
    expect(selectedColumns({ selection })?.pos).toBe(0)
  })

  it('leaves a select-all to the document, even when the row is all of it', () => {
    const { selection } = EditorState.create({
      doc,
      selection: new AllSelection(doc)
    })
    expect(selectedColumns({ selection })).toBeUndefined()
  })
})
