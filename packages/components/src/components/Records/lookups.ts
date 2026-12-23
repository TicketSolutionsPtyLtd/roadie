'use client'

import {
  createContext,
  use,
  useEffect,
  useLayoutEffect,
  useState,
  useSyncExternalStore
} from 'react'

import type { RecordFilter, RecordOption } from '@oztix/roadie-core/records'

import type { RecordsField } from './types'

/** Whether the field's values are ids named elsewhere, looked up as they're needed. */
export const looksUp = (field: RecordsField) =>
  !!(field.loadOptions || field.resolveLabels)

/** What the lookups know: a new object each time they learn more. */
export type LookupLabels = {
  /** The value's label, "Loading" while it's on its way, or undefined when there's none to find. */
  labelOf: (field: string, value: string) => string | undefined
  /** Whether the value's label is on its way. False once it can't be found. */
  isLoading: (field: string, value: string) => boolean
}

export type RecordLookups = {
  subscribe: (onChange: () => void) => () => void
  snapshot: () => LookupLabels
  /** With no labels, as a server renders and the browser hydrates. */
  serverSnapshot: () => LookupLabels
  setFields: (fields: readonly RecordsField[]) => void
  /** Asks for the labels not yet known. Everything asked for together goes in one call per field. */
  request: (field: string, values: readonly string[]) => void
  /** Keeps the labels of options loaded some other way, such as by a search. */
  learn: (field: string, options: readonly RecordOption[]) => void
  /** Drops the calls in flight. Requests made after it still run. */
  cancel: () => void
}

// Labels last the session for a resolver that keeps its identity. One written
// inline is new each render, so its labels last while its list is mounted.
const sessionLabels = new WeakMap<object, Map<string, string>>()

function labelsFor(field: RecordsField): Map<string, string> {
  const loader = field.resolveLabels ?? field.loadOptions
  if (!loader) return new Map()
  const held = sessionLabels.get(loader)
  if (held) return held
  const labels = new Map<string, string>()
  sessionLabels.set(loader, labels)
  return labels
}

type FieldLookup = {
  field: RecordsField
  labels: Map<string, string>
  /** Values with no label to find, which read as their ids. */
  missing: Set<string>
  waiting: Set<string>
  loading: Set<string>
}

const newLookup = (field: RecordsField): FieldLookup => ({
  field,
  labels: labelsFor(field),
  missing: new Set(),
  waiting: new Set(),
  loading: new Set()
})

const LOADING = 'Loading'

const NO_LABELS: LookupLabels = {
  labelOf: () => undefined,
  isLoading: () => false
}

export function createLookups(
  initialFields: readonly RecordsField[]
): RecordLookups {
  const lookups = new Map<string, FieldLookup>()
  const listeners = new Set<() => void>()
  let calls = new AbortController()
  let flushing = false

  const isLoading = (field: string, value: string) => {
    const lookup = lookups.get(field)
    return (
      !!lookup?.field.resolveLabels &&
      !lookup.labels.has(value) &&
      !lookup.missing.has(value)
    )
  }
  const read = (): LookupLabels => ({
    labelOf: (field, value) =>
      lookups.get(field)?.labels.get(value) ??
      (isLoading(field, value) ? LOADING : undefined),
    isLoading
  })
  let known = read()
  // Counted, as another list's lookups can fill the labels they share.
  const countLabels = () => {
    let count = 0
    for (const { labels } of lookups.values()) count += labels.size
    return count
  }
  let counted = 0
  const changed = () => {
    known = read()
    counted = countLabels()
    for (const listener of listeners) listener()
  }

  const keep = (lookup: FieldLookup, options: readonly RecordOption[]) => {
    for (const { value, label } of options) {
      lookup.labels.set(value, label)
      lookup.missing.delete(value)
    }
  }

  async function resolve(lookup: FieldLookup, values: string[]) {
    const { signal } = calls
    for (const value of values) lookup.loading.add(value)
    let options: readonly RecordOption[] = []
    try {
      options = (await lookup.field.resolveLabels?.(values, { signal })) ?? []
    } catch {
      // Each value reads as its id.
    }
    if (signal.aborted) return
    keep(lookup, options)
    for (const value of values) {
      lookup.loading.delete(value)
      if (!lookup.labels.has(value)) lookup.missing.add(value)
    }
    changed()
  }

  function flush() {
    flushing = false
    for (const lookup of lookups.values()) {
      const values = [...lookup.waiting].filter(
        (value) => !lookup.labels.has(value)
      )
      lookup.waiting.clear()
      if (values.length > 0) void resolve(lookup, values)
    }
    if (countLabels() !== counted) changed()
  }

  const resolves = (field: string) => !!lookups.get(field)?.field.resolveLabels
  const unnamed: LookupLabels = {
    labelOf: (field) => (resolves(field) ? LOADING : undefined),
    isLoading: resolves
  }

  /** Whether a field new to the lookups came with them. */
  function addFields(fields: readonly RecordsField[]): boolean {
    let more = false
    for (const field of fields) {
      if (!looksUp(field)) continue
      const lookup = lookups.get(field.key)
      if (lookup) {
        lookup.field = field
        continue
      }
      lookups.set(field.key, newLookup(field))
      more = true
    }
    return more
  }
  addFields(initialFields)
  counted = countLabels()

  return {
    subscribe(onChange) {
      listeners.add(onChange)
      return () => listeners.delete(onChange)
    },
    snapshot: () => known,
    serverSnapshot: () => unnamed,
    setFields(fields) {
      if (addFields(fields)) changed()
    },
    request(key, values) {
      const lookup = lookups.get(key)
      if (!lookup) return
      for (const value of values) {
        if (
          lookup.field.resolveLabels &&
          !lookup.labels.has(value) &&
          !lookup.missing.has(value) &&
          !lookup.loading.has(value)
        )
          lookup.waiting.add(value)
      }
      if (flushing) return
      flushing = true
      // Once every value on the page has asked.
      queueMicrotask(() => queueMicrotask(flush))
    },
    learn(key, options) {
      let lookup = lookups.get(key)
      if (!lookup) {
        // A field with no lookups still keeps names a server gave its values.
        lookup = newLookup({ key, label: key, type: 'option' })
        lookups.set(key, lookup)
      }
      const { labels } = lookup
      if (options.every(({ value, label }) => labels.get(value) === label))
        return
      keep(lookup, options)
      changed()
    },
    cancel() {
      calls.abort()
      calls = new AbortController()
      for (const lookup of lookups.values()) {
        lookup.loading.clear()
        lookup.waiting.clear()
      }
    }
  }
}

export const RecordLookupsContext = createContext<RecordLookups | null>(null)

/** The lookups for one list's fields, for its Root to share. */
export function useCreateLookups(
  fields: readonly RecordsField[]
): RecordLookups {
  const [lookups] = useState(() => createLookups(fields))
  useLayoutEffect(() => {
    lookups.setFields(fields)
  }, [lookups, fields])
  useEffect(() => () => lookups.cancel(), [lookups])
  return lookups
}

const noSubscription = () => () => {}
const noLabels = () => NO_LABELS

/** What's known of the fields' labels, which renders again as more arrive. */
export function useLookupLabels(): LookupLabels {
  const lookups = use(RecordLookupsContext)
  return useSyncExternalStore(
    lookups?.subscribe ?? noSubscription,
    lookups?.snapshot ?? noLabels,
    lookups?.serverSnapshot ?? noLabels
  )
}

type Asked = readonly (readonly [field: string, values: readonly string[]])[]

/** Asks for these values' labels, once shown. */
function useRequestLabels(asked: Asked) {
  const lookups = use(RecordLookupsContext)
  const key = JSON.stringify(asked)
  useEffect(() => {
    for (const [field, values] of JSON.parse(key) as Asked)
      lookups?.request(field, values)
  }, [lookups, key])
}

/** What's known of the fields' labels, asking for those these filters hold. */
export function useFilterLabels(
  filters: readonly RecordFilter[]
): LookupLabels {
  useRequestLabels(
    filters.flatMap((filter) =>
      'values' in filter ? [[filter.field, filter.values] as const] : []
    )
  )
  return useLookupLabels()
}

/** The ids a looked-up field holds. */
const idsOf = (raw: unknown) => (Array.isArray(raw) ? raw : [raw]).map(String)

/** Ids by the names they're looked up by, or as they are when none is found. Null while one loads. */
function namesOf(
  { labelOf, isLoading }: LookupLabels,
  field: string,
  ids: readonly string[]
): string | null {
  return ids.some((id) => isLoading(field, id))
    ? null
    : ids.map((id) => labelOf(field, id) ?? id).join(', ')
}

/** The names a row's looked-up field shows, or null while they load or for any other field. */
export function rowNames(
  labels: LookupLabels,
  field: RecordsField | undefined,
  row: object
): string | null {
  const raw = field && (row as Record<string, unknown>)[field.key]
  if (
    !field ||
    field.status ||
    !looksUp(field) ||
    raw == null ||
    raw === '' ||
    (Array.isArray(raw) && raw.length === 0)
  )
    return null
  return namesOf(labels, field.key, idsOf(raw))
}

// Text, not the labels, so only what a label changes renders again.
function useLookupText(read: (labels: LookupLabels) => string | null) {
  const lookups = use(RecordLookupsContext)
  return useSyncExternalStore(
    lookups?.subscribe ?? noSubscription,
    () => read(lookups?.snapshot() ?? NO_LABELS),
    () => read(lookups?.serverSnapshot() ?? NO_LABELS)
  )
}

/** A looked-up value's names, asked for once shown. Null while one loads. */
export function useValueNames(field: string, raw: unknown): string | null {
  const ids = idsOf(raw)
  useRequestLabels([[field, ids]])
  return useLookupText((labels) => namesOf(labels, field, ids))
}

/** `rowNames`, as they're found. The value itself asks for them. */
export function useRowNames(
  field: RecordsField | undefined,
  row: object
): string | null {
  return useLookupText((labels) => rowNames(labels, field, row))
}
