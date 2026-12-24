import {
  type RecordFacet,
  type RecordFacets,
  type RecordField,
  type RecordOption,
  type ResolvedRecordFilter,
  type ResolvedRecordQuery,
  compileRecordQuery,
  isRecordOptionField,
  recordFieldOptions,
  recordPlaceReader
} from '@oztix/roadie-core/records'

/** What a list knows of its fields' values and how many records hold each. */
export type FacetCounts = {
  /** False with `facets={false}`, which shows none, wherever they come from. */
  shown: boolean
  /** The values a server gave, by field. */
  given: RecordFacets | undefined
  /** Counts a field's values in the browser, over the records every other filter and `search` match. */
  count:
    | ((field: RecordField, search: string) => ReadonlyMap<string, number>)
    | undefined
}

/** Filters match values in any case, so counts are held under one. */
export const facetKey = (value: string) => value.toLowerCase()

/** The values a server gave for a field. */
export const facetsOf = (given: RecordFacets | undefined, key: string) =>
  given && Object.hasOwn(given, key) ? given[key] : undefined

const MAX_COUNTS = 50

/**
 * Counts in the browser, once per field and search, when first asked for. A
 * field's own filters are left out, so ticking one value doesn't empty the
 * rest, but the page's `scope` always holds.
 */
export function createFacetCounter({
  rows,
  fields,
  query,
  scope
}: {
  rows: readonly object[]
  fields: readonly RecordField[]
  query: Pick<ResolvedRecordQuery, 'filters' | 'timeZone'>
  scope: readonly ResolvedRecordFilter[]
}): NonNullable<FacetCounts['count']> {
  const counted = new Map<string, ReadonlyMap<string, number>>()
  return (field, search) => {
    const key = `${field.key}\u0000${search}`
    const held = counted.get(key)
    if (held) return held
    const matches = compileRecordQuery(
      {
        ...query,
        search,
        sort: [],
        filters: [
          ...scope,
          ...query.filters.filter((filter) => filter.field !== field.key)
        ]
      },
      fields
    )
    const placesOf =
      field.type === 'location' ? recordPlaceReader(field) : undefined
    const counts = new Map<string, number>()
    for (const row of rows) {
      const raw = (row as Record<string, unknown>)[field.key]
      if (raw === null || raw === undefined || !matches(row)) continue
      const values = (Array.isArray(raw) ? raw : [raw]).map(String)
      // A record counts once towards a value, however often it holds it.
      const own = new Set((placesOf?.(values) ?? values).map(facetKey))
      for (const value of own) counts.set(value, (counts.get(value) ?? 0) + 1)
    }
    if (counted.size >= MAX_COUNTS) counted.clear()
    counted.set(key, counts)
    return counts
  }
}

/** The fields a server is asked to count: those that list values, less any the scope filters, as its counts would reach past the scope. */
export function facetFields(
  fields: readonly RecordField[],
  scope: readonly { field: string }[]
): string[] {
  return fields
    .filter(
      (field) =>
        field.filterable !== false &&
        isRecordOptionField(field) &&
        !scope.some((filter) => filter.field === field.key)
    )
    .map((field) => field.key)
}

/** A field's options with the values given for it: the field's own first, in their order, then the rest as given. */
export function withFacets(
  field: RecordField,
  facets: readonly RecordFacet[],
  labelOf: (value: string) => string | undefined = () => undefined
): RecordOption[] {
  const given = new Map(facets.map((facet) => [facetKey(facet.value), facet]))
  const options = recordFieldOptions(field).map((option) => {
    const facet = given.get(facetKey(option.value))
    given.delete(facetKey(option.value))
    return facet?.label === undefined
      ? option
      : { ...option, label: facet.label }
  })
  return [
    ...options,
    ...[...given.values()].map(({ value, label }) => ({
      value,
      label: label ?? labelOf(value) ?? value
    }))
  ]
}
