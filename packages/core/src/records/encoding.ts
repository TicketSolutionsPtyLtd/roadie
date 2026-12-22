import { type RelativeRange, canonicalDateRange } from '../datetime/ranges'
import { isRecordOperator, recordOperatorSpec } from './operators'
import type { RecordFilter, RecordNear, RecordSort } from './types'

const NUMBER = /^-?\d+(?:\.\d+)?(?:e[+-]?\d+)?$/i
const ROLLING = /^(next|past)-(\d+)-(hour|day|week|month)$/
const PERIOD =
  /^(day|week|month|quarter|year)\.(-?\d+)((?:\.fiscal)?)((?:\.to-date)?)$/

// Meilisearch, inside quotes, pairs each backslash with the next character and
// then unescapes only \", so an odd run of backslashes before a quote or at
// the end has no faithful encoding there.
const ODD_BACKSLASHES = /(?:^|[^\\])(?:\\\\)*\\(?:"|$)/

/** Whether text holds a backslash a search index can't read back. */
export function hasUnquotableBackslash(text: string): boolean {
  return ODD_BACKSLASHES.test(text)
}

export function escapeItem(text: string): string {
  return text.replace(/%/g, '%25').replace(/,/g, '%2C')
}

export function escapeKey(text: string): string {
  return escapeItem(text).replace(/:/g, '%3A').replace(/^-/, '%2D')
}

export function unescape(text: string): string {
  return text.replace(/%(25|2C|3A|2D)/gi, (_, code: string) =>
    String.fromCharCode(parseInt(code, 16))
  )
}

export function joinItems(items: readonly string[]): string {
  return items.map(escapeItem).join(',')
}

export function splitItems(text: string): string[] {
  return text === '' ? [] : text.split(',').map(unescape)
}

// In its one form, so the same meaning always writes the same text.
function encodeRange(value: RelativeRange): string {
  const range = canonicalDateRange(value)
  if (typeof range === 'string') return range
  if ('direction' in range) {
    return `${range.direction}-${range.amount}-${range.unit}`
  }
  return [
    range.period,
    range.offset,
    range.fiscal && 'fiscal',
    range.toDate && 'to-date'
  ]
    .filter((part) => part !== undefined && part !== false)
    .join('.')
}

export function decodeRange(text: string): RelativeRange | string {
  let m = ROLLING.exec(text)
  if (m) {
    return {
      direction: m[1] as 'next' | 'past',
      amount: Number(m[2]),
      unit: m[3] as 'hour' | 'day' | 'week' | 'month'
    }
  }
  m = PERIOD.exec(text)
  if (m) {
    return {
      period: m[1] as 'day' | 'week' | 'month' | 'quarter' | 'year',
      offset: Number(m[2]),
      ...(m[3] && { fiscal: true }),
      ...(m[4] && { toDate: true })
    }
  }
  return text
}

// Four places is about 11 metres, finer than a place is.
function degrees(value: number) {
  const rounded = Number(value.toFixed(4))
  return rounded === 0 ? 0 : rounded
}

/** A `near` value at the precision a URL keeps, so a link reads back the same. */
export function canonicalNear(value: RecordNear): RecordNear {
  return { ...value, lat: degrees(value.lat), lng: degrees(value.lng) }
}

function isNear(value: unknown): value is RecordNear {
  const near = (value ?? {}) as Partial<RecordNear>
  return typeof near.lat === 'number' && typeof near.lng === 'number'
}

/** Reads `lat,lng,meters,label`, or null when it isn't four parts. */
export function decodeNear(text: string): RecordNear | null {
  const [lat, lng, meters, label, ...rest] = splitItems(text)
  if (label === undefined || rest.length) return null
  return {
    lat: toNumber(lat!),
    lng: toNumber(lng!),
    meters: toNumber(meters!),
    label
  }
}

/** One chip as `field:operator[:value]`. */
export function encodeFilter(filter: RecordFilter): string {
  const head = `${escapeKey(filter.field)}:${filter.operator}`
  // A stored or hand-written filter may carry a stray value, which reads as none.
  if (
    !isRecordOperator(filter.operator) ||
    recordOperatorSpec(filter.operator).value === 'none'
  )
    return head
  if (filter.operator === 'near') {
    if (!isNear(filter.value)) return head
    const { lat, lng, meters, label } = canonicalNear(filter.value)
    return `${head}:${joinItems([lat, lng, meters, label].map(String))}`
  }
  if ('values' in filter) return `${head}:${joinItems(filter.values)}`
  if (!('value' in filter) || filter.value == null) return head
  const { value } = filter
  if (Array.isArray(value)) return `${head}:${joinItems(value.map(String))}`
  if (typeof value === 'object') return `${head}:${encodeRange(value)}`
  return `${head}:${value}`
}

export function toNumber(text: string): number {
  return NUMBER.test(text) ? Number(text) : NaN
}

export function encodeSort(sort: readonly RecordSort[]): string {
  return sort
    .map(
      ({ field, direction }) =>
        `${direction === 'descending' ? '-' : ''}${escapeKey(field)}`
    )
    .join(',')
}

export function decodeSort(text: string): RecordSort[] {
  return text
    .split(',')
    .filter(Boolean)
    .map((part) => {
      const descending = part.startsWith('-')
      return {
        field: unescape(descending ? part.slice(1) : part),
        direction: descending ? 'descending' : 'ascending'
      }
    })
}
