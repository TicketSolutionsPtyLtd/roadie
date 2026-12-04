import { afterEach, describe, expect, it, vi } from 'vitest'

import { priceFormat } from './price'

describe('priceFormat', () => {
  afterEach(() => vi.restoreAllMocks())

  it('warns once in development about a code Intl rejects', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    priceFormat('EURO')
    priceFormat('EURO')
    expect(warn).toHaveBeenCalledTimes(1)
    expect(warn.mock.calls[0]![0]).toMatch(/EURO/)
  })

  it('stays quiet for a code Intl knows', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    priceFormat('AUD')
    priceFormat('NZD')
    expect(warn).not.toHaveBeenCalled()
  })
})
