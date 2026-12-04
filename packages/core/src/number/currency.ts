import { intlFormatter } from '../utils/intlCache'
import {
  type TrailingZeroDisplay,
  decimalPlaces,
  fractionDigits
} from './places'

export type CurrencyFormatOptions = {
  /** An ISO 4217 code. Dollars read as `$`; in `en-AU`, any other code names itself. @default 'AUD' */
  currency?: string
  /** Decimal places, from none to four. @default the currency's own, 2 for dollars */
  decimals?: number
  /** `stripIfInteger` drops the decimals from a whole amount: $1,200 instead of $1,200.00. @default 'auto' */
  trailingZeroDisplay?: TrailingZeroDisplay
  /** Short form with at most one decimal place. Intl capitalises the suffix: $1.2M, not formatValue's $1.2m. */
  compact?: boolean
}

// A finished amount is never compact: Intl's $118.4K isn't the house $118.4k,
// which formatValue writes.
export type FormatCurrencyOptions = Omit<CurrencyFormatOptions, 'compact'> & {
  /** Names Australian dollars as A$344.90 rather than $344.90. Any other currency already names itself (NZD 50.00) and is unchanged. For the total of a tax invoice, receipt, or order email, or of a page where the event or the buyer is outside Australia. @default false */
  showCountry?: boolean
}

// NumberFlow's format prop rejects scientific and engineering notation.
type CurrencyFormat = Intl.NumberFormatOptions & {
  notation?: 'standard' | 'compact'
}

export const HOUSE_CURRENCY = 'AUD'

// Firefox before 116 and Safari before 15.4 throw on 'negative'; there an
// amount that rounds to zero keeps its minus.
const zeroWithoutMinus: Pick<Intl.NumberFormatOptions, 'signDisplay'> = (() => {
  try {
    new Intl.NumberFormat('en-AU', { signDisplay: 'negative' })
    return { signDisplay: 'negative' }
  } catch {
    return {}
  }
})()

// The shared cache is bounded, and a code Intl rejects throws before it's
// cached, so codes read from row data can't grow it.
function currencyMinorUnits(code: string) {
  try {
    return (
      intlFormatter(Intl.NumberFormat, 'en-AU', {
        style: 'currency',
        currency: code
      }).resolvedOptions().maximumFractionDigits ?? null
    )
  } catch {
    return null
  }
}

/**
 * How money reads, as options for `Intl.NumberFormat` or NumberFlow's
 * `format`, in the caller's locale: the symbol, decimal places, trimmed
 * whole amounts, and the compact form. A code that isn't three letters
 * reads as dollars. For a finished string, use `formatCurrency`.
 */
export function currencyFormat(
  options: CurrencyFormatOptions = {}
): CurrencyFormat {
  return moneyOptions(options, false)
}

function moneyOptions(
  {
    currency = HOUSE_CURRENCY,
    decimals,
    trailingZeroDisplay = 'auto',
    compact = false
  }: CurrencyFormatOptions,
  showCountry: boolean
): CurrencyFormat {
  const requested =
    typeof currency === 'string' ? currency.toUpperCase() : HOUSE_CURRENCY
  const units = currencyMinorUnits(requested)
  const code = units === null ? HOUSE_CURRENCY : requested
  const symbol: CurrencyFormat = {
    style: 'currency',
    currency: code,
    currencyDisplay:
      code === HOUSE_CURRENCY && !showCountry ? 'narrowSymbol' : 'symbol',
    ...zeroWithoutMinus
  }
  // Older Safari throws when the maximum is under the currency's minimum.
  if (compact)
    return {
      ...symbol,
      notation: 'compact',
      minimumFractionDigits: 0,
      maximumFractionDigits: 1
    }
  const places = decimalPlaces(decimals) ?? units ?? 2
  return { ...symbol, ...fractionDigits(places, trailingZeroDisplay) }
}

// International English writes Australian dollars as A$, as the Australian
// Government Style Manual does; en-AU has no form that writes A$.
const HOUSE_LOCALE = 'en-AU'
const COUNTRY_LOCALE = 'en-001'

/**
 * An amount as the house writes it: $344.90 by default, or A$344.90 with
 * `showCountry`. Any other currency names itself either way (NZD 50.00). An
 * amount that isn't a finite number reads "Not available".
 */
export function formatCurrency(
  amount: number,
  {
    showCountry = false,
    currency,
    decimals,
    trailingZeroDisplay
  }: FormatCurrencyOptions = {}
): string {
  if (!Number.isFinite(amount)) return 'Not available'
  const money = { currency, decimals, trailingZeroDisplay }
  const house = moneyOptions(money, false)
  // Every other currency already names itself on every amount (NZD 50.00),
  // so the country only changes Australian dollars.
  const country = showCountry === true && house.currency === HOUSE_CURRENCY
  return intlFormatter(
    Intl.NumberFormat,
    country ? COUNTRY_LOCALE : HOUSE_LOCALE,
    country ? moneyOptions(money, true) : house
  ).format(amount)
}

export const isHouseCurrency = (code: string) =>
  currencyFormat({ currency: code }).currency === HOUSE_CURRENCY
