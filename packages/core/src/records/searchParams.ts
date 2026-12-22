import {
  decodeNear,
  decodeRange,
  decodeSort,
  encodeFilter,
  encodeSort,
  joinItems,
  splitItems,
  toNumber,
  unescape
} from './encoding'
import { fieldIndex } from './fields'
import { isRecordOperator, recordOperatorSpec } from './operators'
import type {
  RecordField,
  RecordLayout,
  RecordPosition,
  RecordView,
  RecordViewProblem
} from './types'
import { validateRecordView } from './validate'
import { RECORD_URL_VERSION } from './versions'

export type RecordSearchParamsInput =
  | URLSearchParams
  | string
  | Record<string, string | readonly string[] | undefined>

export type RecordSearchParamsResult = {
  view: RecordView
  position: RecordPosition
  /** `fallback` when the URL held no view, or one that failed validation. */
  source: 'url' | 'fallback'
  problems: RecordViewProblem[]
}

function emptyView(): RecordView {
  return {
    query: { search: '', filters: [], sort: [] },
    layout: { type: 'table' }
  }
}

type Decoded = { filter: unknown } | { problem: string; at?: string }

function decodeFilter(text: string, byKey: Map<string, RecordField>): Decoded {
  const first = text.indexOf(':')
  if (first < 0) {
    return {
      problem: `Write each filter as field:operator[:value], not "${text}"`
    }
  }
  const field = unescape(text.slice(0, first))
  const rest = text.slice(first + 1)
  const second = rest.indexOf(':')
  const operator = second < 0 ? rest : rest.slice(0, second)
  const payload = second < 0 ? '' : rest.slice(second + 1)
  const type = byKey.get(field)?.type
  // An unknown operator decodes as it is, for validation to name.
  if (!isRecordOperator(operator)) return { filter: { field, operator } }
  switch (recordOperatorSpec(operator).value) {
    case 'values':
      return { filter: { field, operator, values: splitItems(payload) } }
    case 'range': {
      const items = splitItems(payload)
      if (items.length !== 2) {
        return {
          problem: 'Between takes two values, like 100,500',
          at: '.value'
        }
      }
      const value = type === 'date' ? items : items.map(toNumber)
      return { filter: { field, operator, value } }
    }
    case 'relative':
      return { filter: { field, operator, value: decodeRange(payload) } }
    case 'near': {
      const value = decodeNear(payload)
      return value
        ? { filter: { field, operator, value } }
        : {
            problem:
              'Near takes a latitude, longitude, distance in metres and name, like -27.4698,153.0251,10000,Brisbane',
            at: '.value'
          }
    }
    case 'number':
      return { filter: { field, operator, value: toNumber(payload) } }
    case 'text':
    case 'day':
      return { filter: { field, operator, value: payload } }
    case 'none':
      return payload
        ? { problem: `"${operator}" takes no value`, at: '.value' }
        : { filter: { field, operator } }
  }
}

function listEntry(key: string, items?: readonly string[]): [string, string][] {
  return items?.length ? [[key, joinItems(items)]] : []
}

function layoutEntries(layout: RecordLayout): [string, string][] {
  switch (layout.type) {
    case 'table': {
      const entries = [
        ...listEntry('columns', layout.columns?.order),
        ...listEntry('hidden', layout.columns?.hidden),
        ...listEntry('groupBy', layout.groupBy)
      ]
      return entries.length ? [['layout', 'table'], ...entries] : []
    }
    case 'grid':
    case 'list':
      return [
        ['layout', layout.type],
        ...listEntry('fields', layout.fields),
        ...listEntry('groupBy', layout.groupBy)
      ]
    case 'board':
      return [['layout', 'board'], ...listEntry('groupBy', layout.groupBy)]
    case 'calendar':
      return [
        ['layout', 'calendar'],
        ['dateField', layout.dateField]
      ]
    case 'map':
      return [['layout', 'map']]
    // A view from a newer release keeps its type, so a reader rejects it
    // rather than reading it as a table.
    default:
      return [['layout', String((layout as { type: unknown }).type)]]
  }
}

/**
 * A view, and optionally where the reader is in it, as URL search params in
 * the `RECORD_URL_VERSION` format. Keys come in a fixed order and empty parts are left out, so the
 * same view always gives the same URL. The name stays out: a URL view has
 * none. Merge the result into your own params to keep theirs.
 */
export function recordViewToSearchParams(
  view: RecordView,
  position: RecordPosition = {}
): URLSearchParams {
  const params = new URLSearchParams()
  params.set('v', String(RECORD_URL_VERSION))
  if (view.id) params.set('view', view.id)
  if (view.entity) params.set('entity', view.entity)
  if (view.query.search) params.set('q', view.query.search)
  for (const filter of view.query.filters) {
    params.append('f', encodeFilter(filter))
  }
  if (view.query.sort.length) params.set('sort', encodeSort(view.query.sort))
  for (const [key, value] of layoutEntries(view.layout)) params.set(key, value)
  if (position.page !== undefined) params.set('page', String(position.page + 1))
  if (position.pageSize !== undefined) {
    params.set('size', String(position.pageSize))
  }
  if (position.row !== undefined) params.set('row', String(position.row))
  return params
}

function toParams(input: RecordSearchParamsInput): URLSearchParams {
  if (input instanceof URLSearchParams || typeof input === 'string') {
    return new URLSearchParams(input)
  }
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(input)) {
    if (value === undefined) continue
    for (const item of typeof value === 'string' ? [value] : value) {
      params.append(key, item)
    }
  }
  return params
}

function whole(text: string | null, min: number): number | undefined {
  if (text === null || !/^\d+$/.test(text)) return undefined
  const n = Number(text)
  return Number.isSafeInteger(n) && n >= min ? n : undefined
}

function readPosition(params: URLSearchParams): RecordPosition {
  const page = whole(params.get('page'), 1)
  const pageSize = whole(params.get('size'), 1)
  const row = whole(params.get('row'), 0)
  return {
    ...(page !== undefined && { page: page - 1 }),
    ...(pageSize !== undefined && { pageSize }),
    ...(row !== undefined && { row })
  }
}

type ReadLayout = { problem: string } | { type: string; [key: string]: unknown }

// A missing key is left out for validation to name, never read as empty.
function readLayout(params: URLSearchParams): ReadLayout {
  const items = (key: string) => {
    const list = splitItems(params.get(key) ?? '')
    return list.length ? list : undefined
  }
  const one = (key: string) => params.get(key) || undefined
  const type = params.get('layout') ?? 'table'
  switch (type) {
    case 'table': {
      const order = items('columns')
      const hidden = items('hidden')
      const groupBy = items('groupBy')
      return {
        type,
        ...((order || hidden) && {
          columns: { ...(order && { order }), ...(hidden && { hidden }) }
        }),
        ...(groupBy && { groupBy })
      }
    }
    case 'grid':
    case 'list': {
      const fields = items('fields')
      const groupBy = items('groupBy')
      return { type, ...(fields && { fields }), ...(groupBy && { groupBy }) }
    }
    case 'board': {
      const groupBy = items('groupBy')
      return { type, ...(groupBy && { groupBy }) }
    }
    case 'calendar': {
      const dateField = one('dateField')
      return { type, ...(dateField && { dateField }) }
    }
    case 'map':
      return { type }
    default:
      return { problem: `Unknown layout "${type}"` }
  }
}

function problem(path: string, message: string): RecordViewProblem {
  return { path, message, severity: 'error' }
}

/**
 * Reads a view and position written by `recordViewToSearchParams`. Unknown keys are
 * ignored. A URL with no view, a format it does not know, or a view that
 * fails `validateRecordView` gives `fallback` (an empty table view by
 * default) with the problems that caused it; the position is read either way.
 */
export function recordViewFromSearchParams(
  input: RecordSearchParamsInput,
  fields: readonly RecordField[],
  { fallback = emptyView() }: { fallback?: RecordView } = {}
): RecordSearchParamsResult {
  const params = toParams(input)
  const position = readPosition(params)
  const fail = (problems: RecordViewProblem[]): RecordSearchParamsResult => ({
    view: fallback,
    position,
    source: 'fallback',
    problems
  })
  const version = params.get('v')
  if (version === null) return fail([])
  if (version !== String(RECORD_URL_VERSION)) {
    return fail([problem('v', `Unsupported view format "${version}"`)])
  }

  const byKey = fieldIndex(fields)
  const filters: unknown[] = []
  const decodeProblems: RecordViewProblem[] = []
  params.getAll('f').forEach((text, i) => {
    const decoded = decodeFilter(text, byKey)
    if ('problem' in decoded) {
      decodeProblems.push(
        problem(`query.filters[${i}]${decoded.at ?? ''}`, decoded.problem)
      )
    }
    filters.push('filter' in decoded ? decoded.filter : null)
  })
  const layout = readLayout(params)
  if (typeof layout.problem === 'string') {
    decodeProblems.push(problem('layout', layout.problem))
  }
  if (decodeProblems.length) return fail(decodeProblems)

  const view = {
    ...(params.get('view') && { id: params.get('view')! }),
    ...(params.get('entity') && { entity: params.get('entity')! }),
    query: {
      search: params.get('q') ?? '',
      filters,
      sort: decodeSort(params.get('sort') ?? '')
    },
    layout
  }
  const result = validateRecordView(view, fields)
  if (!result.ok) return fail(result.problems)
  return {
    view: result.view,
    position,
    source: 'url',
    problems: result.problems
  }
}
