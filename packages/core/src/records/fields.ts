import { humaniseStatus } from '../dashboard/cells'
import type {
  RecordField,
  RecordFilter,
  RecordFilterOperator,
  RecordMoment,
  RecordOption
} from './types'

const EMPTINESS: RecordFilterOperator[] = ['is-set', 'is-not-set']

/** Every operator a field's type takes. */
function typeOperators(field: RecordField): RecordFilterOperator[] {
  switch (field.type) {
    case 'text':
      return ['contains', 'not-contains', 'is', 'is-not', ...EMPTINESS]
    // A place is in every place around it, so "has all of" reads oddly.
    case 'location':
      return field.coordinatesKey === undefined
        ? ['is', 'is-not', ...EMPTINESS]
        : ['is', 'is-not', 'near', ...EMPTINESS]
    case 'option':
      return field.multiple
        ? ['is', 'is-not', 'has-all', ...EMPTINESS]
        : ['is', 'is-not', ...EMPTINESS]
    case 'number':
    case 'money':
      return ['eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'between', ...EMPTINESS]
    case 'date':
      return isDateList(field)
        ? []
        : ['on', 'before', 'after', 'between', 'within', ...EMPTINESS]
    case 'boolean':
      return ['is-true', 'is-false', ...EMPTINESS]
  }
}

/**
 * The operators a field's filters may use, in the order an editor lists them:
 * those its type takes, or the ones of them its `operators` names.
 */
export function recordFilterOperators(
  field: RecordField
): RecordFilterOperator[] {
  const { operators } = field
  const all = typeOperators(field)
  return operators ? all.filter((each) => operators.includes(each)) : all
}

/** A field's values: its `options`, or its `status` keys in status order. */
export function recordFieldOptions(field: RecordField): RecordOption[] {
  if (field.options) return field.options
  if (!field.status) return []
  return Object.entries(field.status)
    .map(([value, status], index) => ({ value, status, index }))
    .sort(
      (a, b) =>
        (a.status.order ?? Infinity) - (b.status.order ?? Infinity) ||
        a.index - b.index
    )
    .map(({ value, status }) => ({
      value,
      label: status.label ?? humaniseStatus(value)
    }))
}

/** Option and location fields pick from values the same way. */
export function isRecordOptionField(field: RecordField): boolean {
  return field.type === 'option' || field.type === 'location'
}

/**
 * A record's places, to index once: its location value or values, then each
 * one's ancestors by the options' `parent`, so "is in" stays a plain term.
 * Places are found without case and listed by their options' values, as a
 * filter holds them. A parent the options don't hold ends the
 * line, and a value they don't hold, or any value of a field without
 * options, stands alone. To index many records, use `recordPlaceReader`.
 */
export function recordPlaces(field: RecordField, value: unknown): string[] {
  return isPlaceValue(value) ? recordPlaceReader(field)(value) : []
}

/**
 * `recordPlaces` for one field, reading its options once. An indexer calls
 * the reader per record, so build it once per field:
 *
 * ```ts
 * const placesOf = recordPlaceReader(locationField)
 * const documents = rows.map((row) => ({ ...row, location: placesOf(row.location) }))
 * ```
 */
export function recordPlaceReader(
  field: RecordField
): (value: string | readonly string[]) => string[] {
  const options = field.type === 'location' ? (field.options ?? []) : []
  const byKey = new Map(
    options.map((option) => [option.value.toLowerCase(), option])
  )
  return (value) => {
    const places = new Set<string>()
    for (const start of typeof value === 'string' ? [value] : value) {
      if (typeof start !== 'string' || start === '') continue
      let place = byKey.get(start.toLowerCase())
      places.add(place?.value ?? start)
      while (place?.parent !== undefined) {
        const parent = byKey.get(place.parent.toLowerCase())
        if (!parent || places.has(parent.value)) break
        places.add(parent.value)
        place = parent
      }
    }
    return [...places]
  }
}

/** A cell a place reader takes: a place or a list of places. */
export function isPlaceValue(value: unknown): value is string | string[] {
  return typeof value === 'string' || Array.isArray(value)
}

export function momentOf(field: RecordField): RecordMoment {
  return field.moment ?? 'timestamp'
}

/** Filters cannot read a list of dates yet. */
export function isDateList(field: RecordField): boolean {
  return field.type === 'date' && field.multiple === true
}

export function isFilterable(field: RecordField): boolean {
  return field.filterable !== false && recordFilterOperators(field).length > 0
}

export function isSortable(field: RecordField): boolean {
  return field.sortable !== false
}

export function isSearchable(field: RecordField): boolean {
  return field.searchable ?? field.type === 'text'
}

export function fieldIndex(
  fields: readonly RecordField[]
): Map<string, RecordField> {
  return new Map(fields.map((field) => [field.key, field]))
}

/**
 * Whether these fields can apply a filter: its field exists, filters, and
 * takes its operator. `validateRecordView` checks the value too, and says why.
 */
export function recordFilterFits(
  filter: RecordFilter,
  fields: readonly RecordField[]
): boolean {
  const field = fieldIndex(fields).get(filter.field)
  return (
    field !== undefined &&
    isFilterable(field) &&
    recordFilterOperators(field).includes(filter.operator)
  )
}
