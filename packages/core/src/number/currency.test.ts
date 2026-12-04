import { afterEach, describe, expect, expectTypeOf, it, vi } from 'vitest'

import { normalizeMinusSign } from '../dataviz/format'
import {
  type CurrencyFormatOptions,
  type FormatCurrencyOptions,
  currencyFormat,
  formatCurrency
} from './currency'

describe('currencyFormat', () => {
  afterEach(() => vi.restoreAllMocks())

  it.each<[CurrencyFormatOptions, number, string]>([
    [{}, 1200, '$1,200.00'],
    [{}, 19.95, '$19.95'],
    [{}, 19.5, '$19.50'],
    [{}, -1200, '-$1,200.00'],
    [{}, -0.001, '$0.00'],
    [{}, -0, '$0.00'],
    [{ trailingZeroDisplay: 'stripIfInteger' }, 1200, '$1,200'],
    [{ decimals: 0 }, 19.95, '$20'],
    [{ decimals: 3, trailingZeroDisplay: 'auto' }, 1.5, '$1.500'],
    [{ decimals: Number.NaN }, 19.95, '$19.95'],
    [{ decimals: -1 }, 19.95, '$20'],
    [{ decimals: 1.6, trailingZeroDisplay: 'auto' }, 1.5, '$1.50'],
    [{ decimals: 150 }, 1.5, '$1.5000'],
    [{ decimals: Infinity }, 19.95, '$19.95'],
    [{ currency: 'aud' }, 1200, '$1,200.00'],
    [{ currency: 'NZD' }, 12_500, 'NZD 12,500.00'],
    [{ currency: 'NZD' }, -1234.5, '-NZD 1,234.50'],
    [{ currency: 'JPY' }, 1234.5, 'JPY 1,235'],
    [{ currency: 'KWD' }, 1.5, 'KWD 1.500'],
    [{ currency: 'XYZ' }, 1200, 'XYZ 1,200.00'],
    [{ currency: 'NZD', compact: true }, 1_234_567, 'NZD 1.2M'],
    [{ currency: 'NZD', compact: true }, 12_000, 'NZD 12K'],
    [{ currency: 'NZD' }, -0.001, 'NZD 0.00'],
    [{ compact: true }, -0.01, '$0']
  ])('reads %o %s as %s', (options, value, expected) => {
    const text = new Intl.NumberFormat('en-AU', currencyFormat(options))
      .format(value)
      .replace(/\u00a0/g, ' ')
    expect(normalizeMinusSign(text)).toBe(expected)
  })

  it('reads dollars as $ in any locale', () => {
    const read = (options: CurrencyFormatOptions) =>
      new Intl.NumberFormat('en-US', currencyFormat(options)).format(1200)
    expect(read({})).toBe('$1,200.00')
    expect(read({ currency: 'aud' })).toBe('$1,200.00')
    expect(read({ currency: 'NZD' })).toBe('NZ$1,200.00')
  })

  it('lets older Safari build a compact format for any currency', () => {
    // Older Safari throws when the maximum is under the currency's minimum;
    // current engines don't, so only the options can show it.
    expect(currencyFormat({ currency: 'KWD', compact: true })).toMatchObject({
      minimumFractionDigits: 0,
      maximumFractionDigits: 1
    })
  })

  it("returns options NumberFlow's format prop accepts", () => {
    // number-flow's Format type: no scientific or engineering notation.
    type NumberFlowFormat = Omit<Intl.NumberFormatOptions, 'notation'> & {
      notation?: 'standard' | 'compact'
    }
    expectTypeOf(currencyFormat()).toExtend<NumberFlowFormat>()
  })

  it('builds a formatter where Intl rejects signDisplay negative', async () => {
    const { NumberFormat } = Intl
    vi.spyOn(Intl, 'NumberFormat').mockImplementation(
      function (locales, options) {
        if (options?.signDisplay === 'negative')
          throw new RangeError('signDisplay')
        return new NumberFormat(locales, options)
      }
    )
    vi.resetModules()
    const { currencyFormat: fresh } = await import('./currency')
    const read = (value: number) =>
      new Intl.NumberFormat('en-AU', fresh()).format(value)
    expect(read(1200)).toBe('$1,200.00')
    expect(normalizeMinusSign(read(-1200))).toBe('-$1,200.00')
  })

  it('falls back to dollars for a code Intl does not know', () => {
    expect(currencyFormat({ currency: 'not-a-code' })).toEqual(currencyFormat())
    // Untyped callers can pass null from a record.
    const untyped = { currency: null } as unknown as CurrencyFormatOptions
    expect(currencyFormat(untyped)).toEqual(currencyFormat())
  })
})

describe('formatCurrency', () => {
  it.each<[FormatCurrencyOptions, number, string]>([
    [{}, 344.9, '$344.90'],
    [{}, -344.9, '-$344.90'],
    [{ currency: 'NZD' }, 50, 'NZD 50.00'],
    [{ showCountry: false }, 344.9, '$344.90'],
    [{ showCountry: true }, 344.9, 'A$344.90'],
    [{ showCountry: true }, -344.9, '-A$344.90'],
    [{ showCountry: true }, -0.001, 'A$0.00'],
    [{ showCountry: true }, 1_234_567.5, 'A$1,234,567.50'],
    [{ showCountry: true, trailingZeroDisplay: 'stripIfInteger' }, 50, 'A$50'],
    [{ showCountry: true, decimals: 0 }, 19.95, 'A$20'],
    [{ showCountry: true, currency: 'nzd' }, 50, 'NZD 50.00'],
    [{ showCountry: true, currency: 'USD' }, 20, 'USD 20.00'],
    [{ showCountry: true, currency: 'GBP' }, 12, 'GBP 12.00'],
    [{ showCountry: true, currency: 'EUR' }, 12, 'EUR 12.00'],
    [{ showCountry: true, currency: 'JPY' }, 1234.5, 'JPY 1,235'],
    [{ showCountry: true, currency: 'dollars' }, 50, 'A$50.00']
  ])('reads %o %s as %s', (options, value, expected) => {
    expect(formatCurrency(value, options).replace(/\u00a0/g, ' ')).toBe(
      expected
    )
  })

  it('keeps the house symbol when an untyped caller passes a truthy string', () => {
    const untyped = { showCountry: 'yes' } as unknown as FormatCurrencyOptions
    expect(formatCurrency(344.9, untyped)).toBe('$344.90')
  })

  it('never writes a compact amount', () => {
    const untyped = { compact: true } as unknown as FormatCurrencyOptions
    expect(formatCurrency(118_400, untyped)).toBe('$118,400.00')
  })

  it('reads an amount that is not a finite number as not available', () => {
    expect(formatCurrency(Number.NaN)).toBe('Not available')
    expect(formatCurrency(Infinity, { showCountry: true })).toBe(
      'Not available'
    )
  })
})

describe('currency formatter reuse', () => {
  afterEach(() => vi.restoreAllMocks())

  it('reads each currency’s decimals once', () => {
    const NumberFormat = vi.spyOn(Intl, 'NumberFormat')
    currencyFormat({ currency: 'JPY' })
    const built = NumberFormat.mock.calls.length
    currencyFormat({ currency: 'JPY' })
    expect(NumberFormat.mock.calls.length).toBe(built)
  })

  it('keeps no entry for a code Intl rejects', () => {
    const NumberFormat = vi.spyOn(Intl, 'NumberFormat')
    currencyFormat({ currency: 'dollars' })
    const tried = NumberFormat.mock.calls.length
    currencyFormat({ currency: 'dollars' })
    expect(NumberFormat.mock.calls.length).toBe(tried * 2)
  })
})
