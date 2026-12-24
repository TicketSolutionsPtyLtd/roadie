/** The `RecordView` format. `validateRecordView` reads a view without one as this. */
export const RECORD_VIEW_VERSION = 1

/** The URL format `recordViewToSearchParams` writes as `v`. */
export const RECORD_URL_VERSION = 1

/**
 * The `RecordsRequest` format. Every request sends the current version, whatever
 * its filters. Bumped when an existing key's meaning changes, or when filters
 * gain an operator, as a server built for the version before would refuse it.
 * A new key at the top or in `query` keeps the version, so a server ignores
 * keys it doesn't know.
 *
 * Version 2 added `gte` and `lte`.
 */
export const RECORDS_REQUEST_VERSION = 2

/** The `RecordsRequest` formats a server reads: the current one, and any an older app still sends. */
export const READABLE_REQUEST_VERSIONS = [1, RECORDS_REQUEST_VERSION] as const

/** The filter operators version 1 doesn't have. */
export const VERSION_2_OPERATORS = ['gte', 'lte'] as const
