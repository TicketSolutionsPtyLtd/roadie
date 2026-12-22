import type { RecordOption } from '@oztix/roadie-core/records'

import type { RecordsField } from './types'

const TYPING_PAUSE = 250
const MIN_BARE_TEXT = 3

export type OptionQuery = { field: RecordsField; text: string }

/** Options found for the whole field's text, by field key, as each search answers. */
export type FoundOptions = {
  text: string
  options: ReadonlyMap<string, readonly RecordOption[]>
}

const escape = (text: string) => text.replace(/[\\^$.*+?()[\]{}|]/g, '\\$&')

/**
 * What typed text asks of each looked-up field: `event:ochre` asks Event
 * alone for "ochre", `event ochre` asks it for the rest, and any other text of
 * three characters or more asks every one for all of it.
 */
export function optionQueries(
  text: string,
  fields: readonly RecordsField[]
): OptionQuery[] {
  const typed = text.trim()
  const named = fields.flatMap((field) => {
    if (!field.loadOptions || field.filterable === false) return []
    const names = [field.label, field.key].map(escape).join('|')
    const is = field.type === 'location' ? 'is(?:\\s+in)?' : 'is'
    const [, joint, rest] =
      new RegExp(
        `^(?:${names})(\\s*:\\s*|\\s+(?:${is}\\s+)?)(\\S.*)$`,
        'i'
      ).exec(typed) ?? []
    return [{ field, rest, only: !!joint?.includes(':') }]
  })
  const only = named.find((each) => each.only)
  if (only) return [{ field: only.field, text: only.rest! }]
  return named.flatMap(({ field, rest }) => {
    if (rest) return [{ field, text: rest }]
    return typed.length >= MIN_BARE_TEXT ? [{ field, text: typed }] : []
  })
}

export type OptionSearch = {
  /** Searches the fields once typing pauses, telling `onFound` as each answers. The same text isn't asked twice. */
  ask: (
    text: string,
    queries: readonly OptionQuery[],
    onFound: (found: FoundOptions) => void
  ) => void
  /** One field's options for a value step: at once when they're held, or a promise. */
  options: (
    field: RecordsField,
    text: string
  ) => readonly RecordOption[] | Promise<readonly RecordOption[]>
  cancel: () => void
}

/** Searches one list's looked-up fields, the last one asked for only. */
export function createOptionSearch(): OptionSearch {
  let asked: string | undefined
  let result: readonly RecordOption[] | Promise<readonly RecordOption[]> = []
  let calls = new AbortController()

  const start = (key: string | undefined) => {
    calls.abort()
    calls = new AbortController()
    asked = key
    return calls.signal
  }
  const load = async (
    { field, text }: OptionQuery,
    wait: number,
    signal: AbortSignal
  ) => {
    if (wait > 0) await new Promise((done) => setTimeout(done, wait))
    signal.throwIfAborted()
    const options = (await field.loadOptions?.(text, { signal })) ?? []
    signal.throwIfAborted()
    return options
  }

  return {
    ask(text, queries, onFound) {
      const key = `*\u0000${text}`
      if (asked === key) return
      const signal = start(key)
      let options: FoundOptions['options'] = new Map()
      for (const query of queries)
        load(query, TYPING_PAUSE, signal).then(
          (found) => {
            options = new Map(options).set(query.field.key, found)
            onFound({ text, options })
          },
          // A field that can't answer lists nothing, and the rest still do.
          () => {}
        )
    },
    options(field, text) {
      const key = `${field.key}\u0000${text}`
      if (asked === key) return result
      const signal = start(key)
      // What a field offers before anything is typed shows at once.
      const loading = load({ field, text }, text ? TYPING_PAUSE : 0, signal)
      result = loading
      loading.then(
        (options) => {
          if (asked === key) result = options
        },
        () => {
          // Asked again, it tries again.
          if (asked === key) asked = undefined
        }
      )
      return loading
    },
    cancel: () => void start(undefined)
  }
}
