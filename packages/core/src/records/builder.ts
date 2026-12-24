import type { ValueFormat, ValueFormatOptions } from '../dataviz/format'
import { identifierPattern } from './pattern'
import type {
  RecordField,
  RecordFilterOperator,
  RecordMoment,
  RecordOption,
  StatusDefinition
} from './types'

type Common = {
  label: string
  filterable?: boolean
  /** The operators people may filter by, of those the type takes. Defaults to all of them. */
  operators?: readonly RecordFilterOperator[]
  sortable?: boolean
  searchable?: boolean
}

type KeyOf<Row> = keyof Row & string

export type TextFieldOptions = Common & { match?: string; multiple?: boolean }
export type OptionFieldOptions = Common & {
  multiple?: boolean
  status?: Record<string, StatusDefinition>
  options?: RecordOption[]
}
/**
 * Places are stable ids that nest by `parent`, so a record is in its places'
 * ancestors too.
 */
export type LocationFieldOptions<Row = Record<string, unknown>> = Common & {
  options?: RecordOption[]
  /** The key holding the record's `{ lat, lng }`, or a list of them, for `near`. */
  coordinatesKey?: KeyOf<Row>
}
export type NumberFieldOptions = Common & {
  format?: ValueFormat
} & ValueFormatOptions
export type MoneyFieldOptions<Row> = NumberFieldOptions & {
  currency?: string
  currencyKey?: KeyOf<Row>
}
export type DateFieldOptions<Row> = Common & {
  /** A list of dates. Filters can't read one yet. */
  multiple?: boolean
  end?: KeyOf<Row>
  moment?: RecordMoment
  timeZoneKey?: KeyOf<Row>
  localDateKey?: KeyOf<Row>
  endLocalDateKey?: KeyOf<Row>
}
export type BooleanFieldOptions = Common

type Built<Key extends string> = RecordField & { key: Key }

/**
 * Typed builders for an entity's `RecordField`s: each takes a key of `Row`,
 * and so does every option that names another row key.
 */
export function recordFields<Row extends object = Record<string, unknown>>() {
  return {
    text: <Key extends KeyOf<Row>>(
      key: Key,
      options: TextFieldOptions
    ): Built<Key> => {
      identifierPattern(options)
      return { key, type: 'text', ...options }
    },
    option: <Key extends KeyOf<Row>>(
      key: Key,
      options: OptionFieldOptions
    ): Built<Key> => ({ key, type: 'option', ...options }),
    location: <Key extends KeyOf<Row>>(
      key: Key,
      options: LocationFieldOptions<Row>
    ): Built<Key> => ({ key, type: 'location', ...options }),
    number: <Key extends KeyOf<Row>>(
      key: Key,
      options: NumberFieldOptions
    ): Built<Key> => ({ key, type: 'number', ...options }),
    money: <Key extends KeyOf<Row>>(
      key: Key,
      options: MoneyFieldOptions<Row>
    ): Built<Key> => ({ key, type: 'money', ...options }),
    date: <Key extends KeyOf<Row>>(
      key: Key,
      options: DateFieldOptions<Row>
    ): Built<Key> => ({ key, type: 'date', ...options }),
    boolean: <Key extends KeyOf<Row>>(
      key: Key,
      options: BooleanFieldOptions
    ): Built<Key> => ({ key, type: 'boolean', ...options })
  }
}
