import {
  type RecordQuery,
  type RecordSelection,
  recordFilterKey
} from '@oztix/roadie-core/records'

export const EMPTY_SELECTION: RecordSelection = { ids: [] }

const isAll = (
  selection: RecordSelection
): selection is Extract<RecordSelection, { allMatching: true }> =>
  'allMatching' in selection

// Selections are immutable, so one Set per object keeps lookups O(1).
const idSets = new WeakMap<RecordSelection, Set<string>>()
function idSet(selection: RecordSelection) {
  let ids = idSets.get(selection)
  if (!ids) {
    ids = new Set(isAll(selection) ? selection.except : selection.ids)
    idSets.set(selection, ids)
  }
  return ids
}

const sameIds = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && a.every((id, index) => id === b[index])

/** By value, so a parent passing a new object each render isn't a new choice. */
export const sameSelection = (a: RecordSelection, b: RecordSelection) =>
  a === b ||
  (isAll(a)
    ? isAll(b) && sameIds(a.except, b.except)
    : !isAll(b) && sameIds(a.ids, b.ids))

export const isSelected = (selection: RecordSelection, id: string) =>
  isAll(selection) ? !idSet(selection).has(id) : idSet(selection).has(id)

export const selectedCount = (
  selection: RecordSelection,
  matching: readonly string[]
) => matching.filter((id) => isSelected(selection, id)).length

const setMany = (
  selection: RecordSelection,
  ids: readonly string[],
  value: boolean
): RecordSelection => {
  if (isAll(selection)) {
    const except = new Set(selection.except)
    for (const id of ids) {
      if (value) except.delete(id)
      else except.add(id)
    }
    return { allMatching: true, except: [...except] }
  }
  const picked = new Set(selection.ids)
  for (const id of ids) {
    if (value) picked.add(id)
    else picked.delete(id)
  }
  return { ids: [...picked] }
}

export const toggle = (
  selection: RecordSelection,
  id: string,
  value = !isSelected(selection, id)
) => setMany(selection, [id], value)

export function toggleRange(
  selection: RecordSelection,
  order: readonly string[],
  anchor: string | undefined,
  id: string,
  value: boolean
) {
  const from = anchor === undefined ? -1 : order.indexOf(anchor)
  const to = order.indexOf(id)
  if (from === -1 || to === -1) return toggle(selection, id, value)
  const [start, end] = from < to ? [from, to] : [to, from]
  return setMany(selection, order.slice(start, end + 1), value)
}

/**
 * Ids from `anchor` to `id` in `order`, in the direction picked, so a capped
 * range fills from where it started. Just `id` when either isn't in `order`.
 */
export function rangeIds(
  order: readonly string[],
  anchor: string | undefined,
  id: string
): readonly string[] {
  const from = anchor === undefined ? -1 : order.indexOf(anchor)
  const to = order.indexOf(id)
  if (from === -1 || to === -1) return [id]
  return from <= to
    ? order.slice(from, to + 1)
    : order.slice(to, from + 1).reverse()
}

/** Adds `ids` in order until the selection holds `limit` records. */
export function pickUpTo(
  selection: RecordSelection,
  ids: readonly string[],
  limit: number
): RecordSelection {
  if (isAll(selection)) return selection
  const picked = new Set(selection.ids)
  for (const id of ids) {
    if (picked.size >= limit) break
    picked.add(id)
  }
  return picked.size === selection.ids.length ? selection : { ids: [...picked] }
}

/** How many ids a selection of ids holds, or undefined for every match. */
export const pickedCount = (selection: RecordSelection) =>
  isAll(selection) ? undefined : idSet(selection).size

export const deselect = (selection: RecordSelection, ids: readonly string[]) =>
  setMany(selection, ids, false)

/** Picked ids narrowed to the rows that still match, so a hidden row is never acted on. */
export function withinMatching(
  selection: RecordSelection,
  matching: readonly string[]
): RecordSelection {
  if (isAll(selection)) return selection
  const kept = new Set(matching)
  const ids = selection.ids.filter((id) => kept.has(id))
  return ids.length === selection.ids.length ? selection : { ids }
}

/** A selection and the query it belongs to, as `reconcileSelection` holds them between renders. */
export type TakenSelection = {
  /** The selection held when it was taken, by the parent or the records' own state. */
  held: RecordSelection
  /** The `matchKey` of the query it belongs to. */
  key: string
  /** The `entityKey` of the entity and scope it was taken under. */
  scope?: string
  /** What it narrowed to, or `held` itself. */
  selection: RecordSelection
}

export type SelectionInputs = {
  held: RecordSelection
  /** The last pick made on screen, keyed to the query applied then. */
  picked: { selection: RecordSelection; key: string } | null
  /** The `matchKey` of the query as set, which may run ahead of the rows. */
  key: string
  /** The `entityKey` of the entity and scope; a new one drops the ids it hides, as `keep` never keeps them. */
  scope?: string
  /** The query as set has applied, so its matches exist. */
  applied: boolean
  /** Only the server knows what a new search matches. */
  server: boolean
  /**
   * What a search, filter or page that hides selected records keeps: `'all'`
   * keeps any selection (`selectable: 'always'`), and `'ids'` keeps the ids
   * but drops a select all, which named the search it was taken on.
   */
  keep?: 'all' | 'ids'
  matching: readonly string[]
}

/**
 * The selection to show, holding that a pick belongs to the query it was made
 * against. `taken` comes back as the same object while nothing changed;
 * `pickRead` says `picked` was used, so a later outside selection that equals
 * it isn't read as ours.
 */
export function reconcileSelection(
  taken: TakenSelection,
  { held, picked, key, scope, applied, server, keep, matching }: SelectionInputs
): { selection: RecordSelection; taken: TakenSelection; pickRead: boolean } {
  // A selection set with its query, like one restored from the URL, keeps it.
  if (!sameSelection(taken.held, held)) {
    const own = picked !== null && sameSelection(picked.selection, held)
    return {
      selection: held,
      taken: { held, key: own ? picked.key : key, scope, selection: held },
      pickRead: picked !== null
    }
  }
  if (applied && (taken.key !== key || taken.scope !== scope)) {
    const empty = 'ids' in held && held.ids.length === 0
    const scoped = taken.scope === scope
    const selection =
      empty || keep === 'all' || (keep === 'ids' && scoped && !isAll(held))
        ? held
        : server || isAll(held)
          ? EMPTY_SELECTION
          : withinMatching(held, matching)
    return {
      selection,
      taken: { held, key, scope, selection },
      pickRead: false
    }
  }
  return {
    selection: taken.selection === taken.held ? held : taken.selection,
    taken,
    pickRead: false
  }
}

export const selectPage = (
  selection: RecordSelection,
  pageIds: readonly string[],
  value: boolean
) => setMany(selection, pageIds, value)

export function pageState(
  selection: RecordSelection,
  pageIds: readonly string[]
): boolean | 'mixed' {
  const count = pageIds.filter((id) => isSelected(selection, id)).length
  if (count === 0) return false
  return count === pageIds.length ? true : 'mixed'
}

/**
 * What a selection was taken against: the search and the unresolved filters,
 * chips and their values in any order, so "today" rolling over doesn't drop it.
 */
export const matchKey = ({
  search,
  filters
}: Pick<RecordQuery, 'search' | 'filters'>) =>
  JSON.stringify([search.trim(), filters.map(recordFilterKey).sort()])

/** `matchKey` for one entity's records, as another's can share its search and ids. */
export const entityKey = (
  entity: string | undefined,
  query: Pick<RecordQuery, 'search' | 'filters'>
) => JSON.stringify([entity || null, matchKey(query)])
