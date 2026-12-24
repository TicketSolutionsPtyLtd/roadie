import {
  type RecordField,
  recordFieldOptions
} from '@oztix/roadie-core/records'

import type { RecordsField, RecordsRow } from './types'

export type RecordGroup<Row = object> = {
  /** The option's value, or null for records with none. */
  key: string | null
  label: string
  /** Every record in the group, at any depth. */
  rows: RecordsRow<Row>[]
  /** Records in the whole group, when `rows` holds only the ones on this page. */
  count?: number
  /** How many of the group's records come before this page's. */
  before?: number
  /** The field the group's level groups by. */
  field?: RecordsField
  /** The next level's groups, when the view groups by another field. */
  groups?: RecordGroup<Row>[]
}

/** Fields a layout can group by: one value per record, from a set of options. Core's `validateRecordView` holds `groupBy` to the same rule. */
export const groupableFields = (fields: readonly RecordField[]) =>
  fields.filter(
    (field) => !field.multiple && recordFieldOptions(field).length > 0
  )

/** The group for records with no value, as in "No status". */
export const noneLabel = (field: RecordField) =>
  // Mid-sentence, so "Venue ID" reads "No venue ID".
  `No ${field.label.replace(/^[A-Z](?=[a-z])/, (first) => first.toLowerCase())}`

const isBlank = (value: unknown) =>
  value === undefined || value === null || value === ''

/**
 * Records by their value of a field, one group per option in option order,
 * empty ones included, keeping the rows' order inside each. Values that
 * aren't options follow, then a "No <field>" group when any record has none.
 */
export function groupRecords<Row>(
  rows: readonly RecordsRow<Row>[],
  field: RecordField
): RecordGroup<Row>[] {
  const groups = new Map<string | null, RecordGroup<Row>>(
    recordFieldOptions(field).map(({ value, label }) => [
      value,
      { key: value, label, rows: [] }
    ])
  )
  const none: RecordGroup<Row> = {
    key: null,
    label: noneLabel(field),
    rows: []
  }
  for (const record of rows) {
    const value = (record.row as Record<string, unknown>)[field.key]
    if (isBlank(value)) {
      none.rows.push(record)
      continue
    }
    const key = String(value)
    let group = groups.get(key)
    if (!group) {
      group = { key, label: key, rows: [] }
      groups.set(key, group)
    }
    group.rows.push(record)
  }
  return none.rows.length ? [...groups.values(), none] : [...groups.values()]
}

/** The group a record's value of a field puts it in, without its records. */
function groupOf(row: unknown, field: RecordsField) {
  const value = (row as Record<string, unknown>)[field.key]
  if (isBlank(value)) return { key: null, label: noneLabel(field) }
  const key = String(value)
  const option = recordFieldOptions(field).find((one) => one.value === key)
  return { key, label: option?.label ?? key }
}

/**
 * The groups that start at `index` in records already sorted by `fields`,
 * outermost first: from the first field whose value differs from the record
 * above. None while either record is still loading. A group whose field draws a
 * `groupHeading` holds its records loaded so far, up to the next gap.
 */
export function runsStartingAt<Row>(
  rowAt: (index: number) => RecordsRow<Row> | undefined,
  index: number,
  fields: readonly RecordsField[]
): RecordGroup<Row>[] {
  const record = rowAt(index)
  const above = index > 0 ? rowAt(index - 1) : undefined
  if (!record || (index > 0 && !above)) return []
  const groups = fields.map((field) => ({
    field,
    ...groupOf(record.row, field)
  }))
  const first = above
    ? groups.findIndex(
        ({ field, key }) => groupOf(above.row, field).key !== key
      )
    : 0
  if (first === -1) return []
  return groups.slice(first).map((group, offset) => {
    const rows: RecordsRow<Row>[] = []
    if (!group.field.groupHeading) return { ...group, rows }
    const outer = groups.slice(0, first + offset + 1)
    for (let at = index, one = rowAt(at); one; one = rowAt(++at)) {
      const { row } = one
      if (outer.some(({ field, key }) => groupOf(row, field).key !== key)) break
      rows.push(one)
    }
    return { ...group, rows }
  })
}

/**
 * Records grouped by each field in turn, outermost first: each group holds its
 * records and, below the last level, the next field's groups of them. Every
 * level keeps empty groups, as `groupRecords` does.
 */
export function groupRecordsBy<Row>(
  rows: readonly RecordsRow<Row>[],
  fields: readonly RecordsField[]
): RecordGroup<Row>[] {
  const [field, ...inner] = fields
  if (!field) return []
  return groupRecords(rows, field).map((group) => ({
    ...group,
    field,
    ...(inner.length > 0 && { groups: groupRecordsBy(group.rows, inner) })
  }))
}

/** Every record in the order its groups show it, so a group's records sit together. */
export const groupedRows = <Row>(
  groups: readonly RecordGroup<Row>[]
): RecordsRow<Row>[] =>
  groups.flatMap((group) =>
    group.groups ? groupedRows(group.groups) : group.rows
  )

/**
 * The groups with records on the page of `size` from `start`, counting in the
 * order `groupedRows` gives. Each holds only its records on the page, with its
 * whole `count`, so a group that runs over a page shows its title on both.
 */
export function groupsOnPage<Row>(
  groups: readonly RecordGroup<Row>[],
  start: number,
  size: number
): RecordGroup<Row>[] {
  const shown: RecordGroup<Row>[] = []
  let first = 0
  for (const group of groups) {
    const count = group.rows.length
    // Where the page starts and ends within this group.
    const from = Math.max(0, start - first)
    const to = Math.min(count, start + size - first)
    first += count
    if (from >= to) continue
    const inner = group.groups && groupsOnPage(group.groups, from, to - from)
    shown.push({
      ...group,
      count,
      before: from,
      rows: inner ? groupedRows(inner) : group.rows.slice(from, to),
      ...(inner && { groups: inner })
    })
  }
  return shown
}
