import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { checkNodeLts } from './node-lts.mjs'

const DAY = 24 * 60 * 60 * 1000
const NOW = Date.parse('2026-12-14')
const RELEASES = [
  { version: 'v27.0.0', date: '2026-12-09', lts: false },
  { version: 'v26.15.0', date: '2026-12-07', lts: 'Lithium' },
  { version: 'v26.14.0', date: '2026-11-20', lts: 'Lithium' },
  { version: 'v24.24.0', date: '2026-12-01', lts: 'Krypton' }
]
const check = (input) =>
  checkNodeLts({ typesMajor: 26, releases: RELEASES, now: NOW, ...input })

describe('checkNodeLts', () => {
  it('passes on the latest LTS, with or without the v', () => {
    assert.equal(check({ pinned: 'v26.15.0\n' }).ok, true)
    assert.equal(check({ pinned: '26.15.0' }).ok, true)
  })

  it('fails on an older release of the same line', () => {
    const { ok, message } = check({ pinned: 'v26.14.0' })
    assert.equal(ok, false)
    assert.match(message, /latest LTS is 26\.15\.0 \(Lithium\)/)
    assert.doesNotMatch(message, /@types\/node/)
  })

  it('fails on an older LTS line and asks for the types too', () => {
    const { ok, message } = check({ pinned: 'v24.24.0', typesMajor: 24 })
    assert.equal(ok, false)
    assert.match(message, /move @types\/node to 26/)
  })

  it('never asks for a release that is not LTS', () => {
    assert.doesNotMatch(check({ pinned: 'v26.14.0' }).message, /27/)
  })

  it('waits out the cooldown before asking for a release', () => {
    const now = Date.parse('2026-12-07') + 2 * DAY
    assert.equal(check({ pinned: 'v26.14.0', now }).ok, true)
  })

  it('compares versions as numbers', () => {
    const releases = [
      { version: 'v26.9.0', date: '2026-06-01', lts: 'Lithium' }
    ]
    assert.equal(check({ pinned: 'v26.10.0', releases }).ok, true)
  })

  it('fails when the types are on another major', () => {
    const { ok, message } = check({ pinned: 'v26.15.0', typesMajor: 24 })
    assert.equal(ok, false)
    assert.match(message, /Move @types\/node to 26/)
  })
})
