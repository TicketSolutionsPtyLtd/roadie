import { describe, expect, it } from 'vitest'

import { formatCurrency } from './currency'

// showCountry reads Australian dollars in International English (en-001),
// which each engine ships with its own copy of CLDR.
describe('formatCurrency in each engine', () => {
  it('names the country of Australian dollars only', () => {
    const read = (amount: number, currency?: string) =>
      formatCurrency(amount, { currency, showCountry: true })
    expect(read(344.9)).toBe('A$344.90')
    expect(read(-344.9)).toBe('-A$344.90')
    expect(read(50, 'NZD').replace(/\u00a0/g, ' ')).toBe('NZD 50.00')
    expect(read(20, 'USD').replace(/\u00a0/g, ' ')).toBe('USD 20.00')
  })

  it('keeps the house symbol by default', () => {
    expect(formatCurrency(344.9)).toBe('$344.90')
  })
})
