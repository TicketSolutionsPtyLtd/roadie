import type { JSONContent } from '@tiptap/core'
import { describe, expect, it } from 'vitest'

import {
  type EditorLock,
  type LockPlace,
  childPlace,
  lockHolds,
  placedLocks
} from './lock'

describe('lockHolds', () => {
  it.each<[EditorLock | undefined, LockPlace, boolean]>([
    ['remove', 'top', true],
    ['all', 'top', true],
    [undefined, 'top', false],
    ['all', 'inRemove', true],
    ['remove', 'inRemove', false],
    [undefined, 'inRemove', false],
    ['all', 'elsewhere', false],
    ['remove', 'elsewhere', false],
    [undefined, 'elsewhere', false]
  ])('%s at %s holds: %s', (lock, place, holds) => {
    expect(lockHolds(lock, place)).toBe(holds)
  })
})

describe('childPlace', () => {
  it.each<[LockPlace, EditorLock | undefined, LockPlace]>([
    ['top', 'remove', 'inRemove'],
    ['top', 'all', 'elsewhere'],
    ['top', undefined, 'elsewhere'],
    ['inRemove', 'all', 'elsewhere'],
    ['inRemove', 'remove', 'inRemove'],
    ['inRemove', undefined, 'inRemove'],
    ['elsewhere', 'all', 'elsewhere'],
    ['elsewhere', 'remove', 'elsewhere'],
    ['elsewhere', undefined, 'elsewhere']
  ])('inside %s with %s is %s', (place, lock, inside) => {
    expect(childPlace(place, lock)).toBe(inside)
  })
})

const block = (lock?: string, ...content: JSONContent[]): JSONContent => ({
  type: 'section',
  ...(lock && { attrs: { lock } }),
  ...(content.length > 0 && { content })
})
const doc = (...content: JSONContent[]): JSONContent => ({
  type: 'doc',
  content
})

describe('placedLocks', () => {
  it.each<[string, JSONContent, JSONContent]>([
    [
      'keeps any lock on a top-level block',
      doc(block('remove'), block('all')),
      doc(block('remove'), block('all'))
    ],
    ['drops a lock that is not a lock', doc(block('freeze')), doc(block())],
    [
      'keeps `all` inside a top-level `remove` block',
      doc(block('remove', block('all'))),
      doc(block('remove', block('all')))
    ],
    [
      'drops `remove` inside a top-level `remove` block, and keeps `all` below it',
      doc(block('remove', block('remove', block('all')))),
      doc(block('remove', block(undefined, block('all'))))
    ],
    [
      'drops any lock inside a kept nested `all` block',
      doc(block('remove', block('all', block('all')))),
      doc(block('remove', block('all', block())))
    ],
    [
      'drops any lock inside an unlocked block',
      doc(block(undefined, block('all'), block('remove'))),
      doc(block(undefined, block(), block()))
    ],
    [
      'drops any lock inside a top-level `all` block',
      doc(block('all', block('all'))),
      doc(block('all', block()))
    ]
  ])('%s', (_name, value, placed) => {
    expect(placedLocks(value)).toEqual(placed)
  })

  it('keeps a block’s other attributes when it drops the lock', () => {
    const value = doc(
      block(undefined, {
        type: 'section',
        attrs: { lock: 'all', showWhen: null }
      })
    )
    expect(placedLocks(value)).toEqual(
      doc(block(undefined, { type: 'section', attrs: { showWhen: null } }))
    )
  })
})
