import {
  type RecordField,
  type RecordFilter,
  type RecordQuery,
  type RecordQueryOptions,
  type RecordView,
  type RecordsRequest,
  type ResolvedRecordQuery,
  recordFilterFits,
  resolveRecordQuery
} from '@oztix/roadie-core/records'

import type { RecordViewDefaults } from './types'

export const EMPTY_QUERY: RecordQuery = { search: '', filters: [], sort: [] }

export function toView(defaults: RecordViewDefaults = {}): RecordView {
  return {
    ...defaults,
    query: { ...EMPTY_QUERY, ...defaults.query },
    layout: defaults.layout ?? { type: 'table' }
  }
}

export type AppliedQuery = {
  resolved: ResolvedRecordQuery
  /** What the view asks for that these fields can't apply, for a dev warning. */
  skipped: string[]
  skippedFilters: number[]
}

/**
 * The field with every operator its type takes, to read what the page
 * filters by: `operators` narrows only what people may use.
 */
export const anyOperator = ({
  operators: _operators,
  ...field
}: RecordField): RecordField => field

function describe(filter: RecordFilter) {
  return `filter on "${filter.field}" (${filter.operator})`
}

/**
 * Resolves what it can of a query: a filter or sort naming an unknown field,
 * or a filter its field can't read, is skipped rather than failing the list.
 */
export function applyQuery(
  query: RecordQuery,
  fields: readonly RecordField[],
  options: RecordQueryOptions
): AppliedQuery {
  const skipped: string[] = []
  const skippedFilters: number[] = []
  const sortable = new Set(
    fields.filter((field) => field.sortable !== false).map((field) => field.key)
  )
  const keys = new Set(fields.map((field) => field.key))
  const filters = query.filters.flatMap((filter, index) => {
    // An unknown field falls through to resolveRecordQuery's error.
    if (keys.has(filter.field) && !recordFilterFits(filter, fields)) {
      skipped.push(`${describe(filter)}: its field can’t filter this way`)
      skippedFilters.push(index)
      return []
    }
    try {
      const [resolved] = resolveRecordQuery(
        { search: '', filters: [filter], sort: [] },
        fields,
        options
      ).filters
      return [resolved!]
    } catch (error) {
      skipped.push(`${describe(filter)}: ${(error as Error).message}`)
      skippedFilters.push(index)
      return []
    }
  })
  const sort = query.sort.filter(({ field }) => {
    if (sortable.has(field)) return true
    skipped.push(`sort on "${field}", which no sortable field has`)
    return false
  })
  return {
    resolved: {
      search: query.search,
      filters,
      sort,
      timeZone: options.timeZone
    },
    skipped,
    skippedFilters
  }
}

/** A request with no paging and no picked ids, as an action on every match gets it. */
export const matchingRequest = ({
  version,
  entity,
  query
}: RecordsRequest): RecordsRequest => ({
  version,
  ...(entity && { entity }),
  query
})

export const isFiltered = (query: ResolvedRecordQuery) =>
  query.search.trim() !== '' || query.filters.length > 0
