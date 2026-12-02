import { describe, expect, it } from 'vitest'

import { formatCurrency } from './currency'

// showCountry reads International English (en-001) data, which each engine
// ships with its own copy of CLDR.
describe('formatCurrency in each engine', () => {
  it('names the country of each dollar', () => {
    const read = (amount: number, currency?: string) =>
      formatCurrency(amount, { currency, showCountry: true })
    expect(read(344.9)).toBe('A$344.90')
    expect(read(-344.9)).toBe('-A$344.90')
    expect(read(50, 'NZD')).toBe('NZ$50.00')
    expect(read(20, 'USD')).toBe('US$20.00')
  })

  it('keeps the house symbol by default', () => {
    expect(formatCurrency(344.9)).toBe('$344.90')
  })
})
