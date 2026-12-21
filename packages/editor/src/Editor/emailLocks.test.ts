import { getSchema } from '@tiptap/core'
import { Node } from '@tiptap/pm/model'
import { describe, expect, it } from 'vitest'

import { type JSONContent, presets } from '../schema'
import { keepsLocks } from './emailLocks'

const schema = getSchema(presets.email)

const p = (text: string, attrs?: JSONContent['attrs']): JSONContent => ({
  type: 'paragraph',
  ...(attrs && { attrs }),
  content: [{ type: 'text', text }]
})
const section = (
  attrs: JSONContent['attrs'],
  ...content: JSONContent[]
): JSONContent => ({ type: 'section', attrs, content })
const doc = (...content: JSONContent[]) =>
  Node.fromJSON(schema, { type: 'doc', content })

const footer = (attrs: JSONContent['attrs'] = {}) =>
  section({ lock: 'remove', ...attrs }, p('Address'))
const vip = { showWhen: { key: 'tier', op: 'equals', value: 'VIP' } }

describe('keepsLocks', () => {
  it.each([
    [
      'an edit inside a block that stays',
      footer(),
      section({ lock: 'remove' }, p('Address, QLD'))
    ],
    [
      'a change to an unlocked section’s Show to',
      section({}, p('a')),
      section(vip, p('a'))
    ]
  ])('keeps %s', (_name, before, after) => {
    expect(keepsLocks(doc(p('Hi'), before), doc(p('Hi'), after))).toBe(true)
  })

  it.each([
    ['a Show to rule set on a block that stays', footer(), footer(vip)],
    ['a Show to rule taken off a block that stays', footer(vip), footer()]
  ])('refuses %s', (_name, before, after) => {
    expect(keepsLocks(doc(before), doc(after))).toBe(false)
  })

  it.each([
    [
      'a block that stays moved into another',
      [footer(), p('Hi', { lock: 'remove' })],
      [section({ lock: 'remove' }, p('Address'), p('Hi', { lock: 'remove' }))]
    ],
    [
      'a frozen block moved into an open section',
      [p('Legal', { lock: 'all' }), section({}, p('a'))],
      [section({}, p('Legal', { lock: 'all' }), p('a'))]
    ]
  ])('refuses %s, where migrate drops its lock', (_name, before, after) => {
    expect(keepsLocks(doc(...before), doc(...after))).toBe(false)
  })

  it('refuses a misplaced lock beside a frozen block that holds a lock', () => {
    const frozen = section({ lock: 'all' }, p('Legal', { lock: 'all' }))
    expect(
      keepsLocks(
        doc(frozen, p('Hi', { lock: 'remove' }), section({}, p('a'))),
        doc(frozen, section({}, p('Hi', { lock: 'remove' }), p('a')))
      )
    ).toBe(false)
  })

  it('lets a doc whose locks were already misplaced change', () => {
    const misplaced = section({}, p('a', { lock: 'all' }))
    expect(
      keepsLocks(doc(misplaced, p('Hi')), doc(misplaced, p('Hi there')))
    ).toBe(true)
  })
})
