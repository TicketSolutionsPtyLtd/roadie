import { currencyFormat } from '@oztix/roadie-core/number'

const warned = new Set<string>()

/** How a cart price reads, as text or in NumberFlow: whole amounts keep their decimals. */
export const priceFormat = (currency: string) => {
  const format = currencyFormat({ currency, trailingZeroDisplay: 'auto' })
  // A code Intl rejects falls back to Australian dollars, so say so once.
  if (
    typeof process !== 'undefined' &&
    process.env.NODE_ENV !== 'production' &&
    format.currency !== currency.toUpperCase() &&
    !warned.has(currency)
  ) {
    warned.add(currency)
    console.warn(
      `Roadie cart: "${currency}" isn't a currency code Intl knows, so prices show in ${format.currency}. Pass an ISO 4217 code, such as "NZD".`
    )
  }
  return format
}
