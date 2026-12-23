import { describe, expect, it } from 'vitest'

import { rowsNearScreen } from './groupedWindow'

// A hundred rows of 50px, on a 500px screen.
const at = (top: number, count = 100) =>
  rowsNearScreen({ top, bottom: top + count * 50 }, 500, count)

describe('rowsNearScreen', () => {
  it('covers the rows on screen and ten past each edge, in steps of five', () => {
    expect(at(-2000)).toEqual({ start: 30, end: 60 })
    expect(at(-2010)).toEqual({ start: 30, end: 65 })
  })

  it("stops at the group's first and last rows", () => {
    expect(at(0)).toEqual({ start: 0, end: 20 })
    expect(at(-4500)).toEqual({ start: 80, end: 100 })
    expect(at(0, 3)).toEqual({ start: 0, end: 3 })
  })

  it('gives none for a group far above or below the screen', () => {
    expect(at(-9000)).toEqual({ start: 0, end: 0 })
    expect(at(4000)).toEqual({ start: 0, end: 0 })
  })
})
