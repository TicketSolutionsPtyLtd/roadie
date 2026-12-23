import { type ResolvedRecordQuery, resolveRecordQuery } from './resolve'
import type {
  RecordField,
  RecordFilter,
  RecordQuery,
  RecordQueryOptions
} from './types'
import { RECORDS_REQUEST_VERSION } from './versions'

export { RECORDS_REQUEST_VERSION }

/** A page, zero-based, or rows `start` to `end`, `end` exclusive. */
export type RecordsRequestPaging =
  | { page: number; pageSize: number }
  | { start: number; end: number }

/**
 * What a server reads to search, filter, sort, export or act on records: the
 * resolved query, never the view. Field keys are logical names an adapter
 * maps to its index. Without paging it means every record that matches.
 */
export type RecordsRequest = {
  version: typeof RECORDS_REQUEST_VERSION
  /**
   * The view's `entity`, such as `'events'`, for one endpoint that serves
   * several. Left out when the view names none.
   */
  entity?: string
  query: ResolvedRecordQuery
  /**
   * Only the records with these ids, which the query then searches, filters
   * and sorts, such as the picked records a Chosen view shows. Left out, the
   * query reads every record.
   */
  ids?: readonly string[]
  /**
   * The fields whose values to count, for `facets` in the answer. Leave a
   * field's own filters out of its counts, as the adapters' `except` does. A
   * server that doesn't count can ignore it.
   */
  facets?: readonly string[]
}

/** One page of a paged list. */
export type RecordsPageRequest = RecordsRequest & {
  page: number
  pageSize: number
}

/** One range of a list loaded by range. */
export type RecordsRangeRequest = RecordsRequest & {
  start: number
  end: number
}

export type RecordsRequestOptions = RecordQueryOptions & {
  /** The page's own filters, which go before the query's. */
  scope?: readonly RecordFilter[]
  /** What the records are, such as `view.entity`. */
  entity?: string
}

const isWhole = (value: number, min: number) =>
  Number.isSafeInteger(value) && value >= min

/** Only the paging keys, so a position's `row` stays out of the request. */
function readPaging(paging: RecordsRequestPaging): RecordsRequestPaging {
  if ('page' in paging) {
    const { page, pageSize } = paging
    if (isWhole(page, 0) && isWhole(pageSize, 1)) return { page, pageSize }
  } else {
    const { start, end } = paging
    if (isWhole(start, 0) && isWhole(end, start + 1)) return { start, end }
  }
  throw new RangeError(`Paging reads no rows: ${JSON.stringify(paging)}`)
}

type Built<Paging> = Paging extends { page: number }
  ? RecordsPageRequest
  : Paging extends { start: number }
    ? RecordsRangeRequest
    : RecordsRequest

/**
 * Builds the versioned request a server reads, with relative dates fixed at
 * `now` and the scope first.
 */
export function toRecordsRequest<
  Paging extends RecordsRequestPaging | undefined = undefined
>(
  query: RecordQuery,
  fields: readonly RecordField[],
  { scope = [], entity, ...options }: RecordsRequestOptions,
  paging?: Paging
): Built<Paging> {
  const scoped = scope.length
    ? { ...query, filters: [...scope, ...query.filters] }
    : query
  return {
    version: RECORDS_REQUEST_VERSION,
    ...(entity && { entity }),
    query: resolveRecordQuery(scoped, fields, options),
    ...(paging && readPaging(paging))
  } as Built<Paging>
}
