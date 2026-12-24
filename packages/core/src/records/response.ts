import type { TableTotals } from '../dashboard/totals'
import type { RecordFacets } from './types'

/**
 * What a server answers a `RecordsRequest` with: the rows, and how many match.
 * `loadRange` resolves with one, and a paged list takes `rows` as `data` and
 * the rest as props. Leave out a key with no value, never null.
 */
export type RecordsResponse<Row = object> = {
  /** The page's or range's rows, in order. Fewer than a range asked for ends a list with no count. */
  rows: readonly Row[]
  /** Every match, not just these rows. A list loaded by range can leave it out when unknown, and keeps the last one, or grows a range at a time. */
  rowCount?: number
  /** False when `rowCount` is a floor the server stopped counting at. @default true */
  rowCountExact?: boolean
  /** Totals over every match, such as the server's sums. */
  totals?: Exclude<TableTotals, 'sum'>
  /** The values of the fields the request's `facets` names, with counts. The list keeps the latest for the search, so its later answers can leave them out. */
  facets?: RecordFacets
}
