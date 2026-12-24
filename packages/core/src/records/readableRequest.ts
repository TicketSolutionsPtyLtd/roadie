import type {
  RecordsPageRequest,
  RecordsRangeRequest,
  RecordsRequest
} from './request'
import { READABLE_REQUEST_VERSIONS, VERSION_2_OPERATORS } from './versions'

type InAnyVersion<Request> = Request extends RecordsRequest
  ? Omit<Request, 'version'> & {
      version: (typeof READABLE_REQUEST_VERSIONS)[number]
    }
  : never

/** A request from this release, or from an app on an older one. */
export type ReadableRequest = InAnyVersion<
  RecordsRequest | RecordsPageRequest | RecordsRangeRequest
>

const newOperators: ReadonlySet<string> = new Set(VERSION_2_OPERATORS)

/** Throws on a version this release can't read, or a filter its version doesn't have. */
export function checkRequestVersion({ version, query }: ReadableRequest) {
  if (!READABLE_REQUEST_VERSIONS.includes(version)) {
    throw new RangeError(
      `Unsupported records request version ${JSON.stringify(version)}`
    )
  }
  if (version !== 1) return
  for (const { operator } of query.filters) {
    if (newOperators.has(operator)) {
      throw new RangeError(
        `A version 1 records request can't filter by "${operator}"`
      )
    }
  }
}
