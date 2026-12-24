'use client'

import {
  type ReactNode,
  useCallback,
  useDeferredValue,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore
} from 'react'

import { totalsLabel } from '@oztix/roadie-core/dashboard-layout'
import { type Instantish, viewerTimeZone } from '@oztix/roadie-core/datetime'
import {
  RECORDS_REQUEST_VERSION,
  type RecordFacets,
  type RecordFilter,
  type RecordLayout,
  type RecordPosition,
  type RecordQuery,
  type RecordSelection,
  type RecordSort,
  type RecordView,
  type RecordsRangeRequest,
  type RecordsRequest,
  type ResolvedRecordQuery,
  compileRecordQuery,
  equalRecordViews,
  sortRecords
} from '@oztix/roadie-core/records'

import { isDev } from '../../utils/isDev'
import { type FacetCounts, createFacetCounter, facetFields } from './facets'
import { groupFields, runFields, sortByRuns } from './groupBy'
import { groupRecordsBy, groupedRows } from './groups'
import {
  identifyRows,
  loadedRows,
  paging,
  rowIndexes,
  setupWarnings,
  whole
} from './listState'
import { anyOperator, applyQuery, isFiltered, toView } from './query'
import { MAX_RANGE_ROWS } from './ranges'
import { sameData } from './sameData'
import { heldSearch, searchDraft, startSearchDraft } from './searchDraft'
import {
  EMPTY_SELECTION,
  type TakenSelection,
  selectedCount as countSelected,
  entityKey,
  isSelected,
  matchKey,
  pickUpTo,
  pickedCount,
  rangeIds,
  reconcileSelection,
  selectPage as selectPageIds,
  toggle,
  toggleRange
} from './selection'
import {
  type RecordsResolvedTotals,
  type RecordsTotals,
  sumRecords
} from './totals'
import type {
  RecordName,
  RecordViewDefaults,
  RecordsField,
  RecordsRangeState,
  RecordsRow
} from './types'
import { type RecordsRangeResult, useRangeLoading } from './useRangeLoading'

export type UseRecordsOptions<Row extends object> = {
  /** Every record, which Records filters, sorts and pages in the browser. With `rowCount`, the page the server returned. Leave it out with `loadRange`, which holds the records it loads. */
  data?: readonly Row[]
  /**
   * How many records the search and filters match on the server. Giving it turns on server mode: `data` is one page, already searched, filtered, sorted and paged, and the search waits for a pause in typing. Fetch the `request` that `onRequestChange` hears. Once given, server mode stays: an `undefined` count keeps the last one. Pass 0 until the first count arrives. With `loadRange`, each range's result carries the count instead.
   */
  rowCount?: number
  /** False when `rowCount` is a floor the server stopped counting at, such as a search index's 10,000: counts read "10,000+" and paging stops at the last page the server can reach. With `loadRange`, each range's result carries it instead. @default true */
  rowCountExact?: boolean
  /** What each record holds. Keep the array stable (module scope or `useMemo`). */
  fields: readonly RecordsField[]
  /** Defaults to the record's index in `data`. Selecting in server or range mode needs it, as index ids repeat on every page and a refetch. */
  getRowId?: (row: Row, index: number) => string
  view?: RecordView
  defaultView?: RecordViewDefaults
  /** Gets the position too: a change to the search, filters or sort returns to the first page, and `onPositionChange` hears that first. */
  onViewChange?: (view: RecordView, position: Required<RecordPosition>) => void
  /**
   * The saved or preset view the screen opened, so `modified` can tell when
   * the view moves away from it and `resetView` can go back. Leave it out
   * when no saved view is open.
   */
  baseline?: RecordView
  /** Page, page size and, in range mode, the first row on screen: session state, never part of a view. */
  position?: RecordPosition
  defaultPosition?: RecordPosition
  onPositionChange?: (position: Required<RecordPosition>) => void
  /** @default { one: 'record', other: 'records' } */
  recordName?: RecordName
  /**
   * Totals over every record the search and filters match, labelled "Totals for 1,234 records" by default. `true` or `'sum'` adds up the number and money fields in the browser, except shares, indexes and points. A server gives its own as `{ values }`, keyed by field, and `label`; keep passing the last ones while the next page loads. With `loadRange`, a range's result can carry them instead.
   */
  totals?: RecordsTotals
  /**
   * Each option and location field's values and how many records hold them,
   * by field key, shown as people pick a filter. In server mode, answer the
   * request's `facets` with them; leave them out while the next load runs, or
   * for another page of the same search, and the list keeps the last. An answer
   * to a new search without them clears them, once `loading` ends. With
   * `loadRange`, a range's result carries them.
   * Leave them out in the browser, which counts its own records. `false` shows
   * no counts and asks for none.
   */
  facets?: RecordFacets | false
  /** A fetch is under way. With no records the layout shows placeholders; with records it dims them. */
  loading?: boolean
  /** The fetch failed. A string is shown as the message. */
  error?: boolean | string
  /** Shows a Retry button beside the error. */
  onRetry?: () => void
  /** Shown in place of "No records yet" while there are none to show and nothing is searched or filtered, such as an `EmptyState` with a button that adds the first. A search with no match keeps Roadie's own message, and a calendar shows its empty month. */
  empty?: ReactNode
  /**
   * Lists nothing until people search or add a filter, for a list too long or
   * too private to browse, such as customers. `true` says "Search for
   * customers" from `recordName`; pass a node to say something else. A sort, a
   * layout, or the page's `scope` doesn't count as a search. `onRequestChange`
   * still hears each request, so skip the fetch while `idle` is true.
   * `loadRange` waits by itself.
   * @default false
   */
  searchFirst?: boolean | ReactNode
  /** The viewer's IANA zone: it decides what "today" is and how timestamps read. Defaults to the browser's. */
  timeZone?: string
  /** The moment relative dates resolve against. Defaults to when the list mounted in the browser: a server reads no clock, so a relative date filter shows the loading state until then. A new `now` that moves a relative date starts a range list over, so keep it stable. */
  now?: Instantish
  /**
   * Filters the page sets, such as the event a list of tickets belongs to.
   * They filter like the view's but are never part of it, so they are never
   * saved, cleared or edited: `Records.Search` shows them as locked chips.
   * In server mode they reach the fetch through `scopedQuery`.
   */
  scope?: readonly RecordFilter[]
  /**
   * Lets people select records, for bulk actions or as the screen's output,
   * such as events to feature. With `'always'`, every record shows its
   * checkbox from the start, with no Select or Done, Escape doesn't leave,
   * and a search, filter or page that hides a selected record keeps it.
   * @default false
   */
  selectable?: boolean | 'always'
  /**
   * The most records the selection holds. At it, a further pick is refused,
   * except that a limit of 1 swaps the pick. Selecting a page picks up to it,
   * and Select all is off.
   */
  selectionLimit?: number
  /** Session state, like the position. A search or filter change keeps the ids it hides, and drops a select all, except with `selectable: 'always'`, which keeps both. */
  selection?: RecordSelection
  defaultSelection?: RecordSelection
  onSelectionChange?: (selection: RecordSelection) => void
  /** Menu items for one record, such as `Menu.Item`s, shown in a menu on its row. */
  rowActions?: (row: Row) => ReactNode
  /** The record's page. Return `undefined` for a record with none. */
  getRowHref?: (row: Row) => string | undefined
  /**
   * Turns on range mode: one long list, searched, filtered and sorted on the server, that loads the records on screen as people scroll. Each gets the request for one range: one page of `pageSize` records from `start`, `end` exclusive. Resolve with its `rows` and, once known, `rowCount` (and `rowCountExact`). The list holds the rows for the request they answer, drops a reply for an older one, and starts over when the search, filters, sort, zone or a relative date's resolved dates change. Without a count, ranges load one after another until one comes back short. A rejection shows the range's error with Retry.
   */
  loadRange?: (request: RecordsRangeRequest) => Promise<RecordsRangeResult<Row>>
  /** Hears `request` once the list is in the browser, then each time it changes: what to fetch in server mode, as the list resolved it. */
  onRequestChange?: (request: RecordsRequest) => void
}

// Only what `useRecords` builds carries it, so a hand-built object can't pass
// as records the parts read in full.
const recordsBrand: unique symbol = Symbol('roadie.records')

/** The days a calendar shows on its date `field`, `start` to `end` inclusive, for the month it names by its first day. */
export type RecordsDateWindow = {
  field: string
  month: string
  start: string
  end: string
}

/** Everything `useRecords` holds, for the parts and layouts. Apps read `RecordsInstance`. */
export type RecordsState<Row extends object = object> = {
  readonly [recordsBrand]: true
  /** `server` once `rowCount` is given, `range` once `loadRange` is. */
  mode: 'browser' | 'server' | 'range'
  /** Every record held, before search, filters and paging; in server mode, the page; in range mode, the records loaded, in order. */
  data: readonly Row[]
  fields: readonly RecordsField[]
  view: RecordView
  /** The view the rows show, without the filters and sorts these fields can't apply, and without the page's `scope`. In the browser its search lags typing while thousands of rows filter. It and its `query` keep their identity while their content holds. Key a fetch on `query`, the position and `timeZone`, as relative dates resolve in the zone, which moves from UTC to the viewer's after hydration. */
  appliedView: RecordView
  /** The applied view's query with the page's `scope` first, what actions act on. It keeps its identity while its content holds. */
  scopedQuery: RecordQuery
  /** What a server reads: `resolvedQuery` under a version, with `page` and `pageSize` in server mode. POST it, and key the fetch on it. In range mode each range's comes to `loadRange`. */
  request: RecordsRequest
  /** What the search field shows. In server mode it runs ahead of the view's search until typing pauses. */
  searchText: string
  resolvedQuery: ResolvedRecordQuery
  /** The current page; in range mode, every record loaded. */
  rows: readonly RecordsRow<Row>[]
  resultCount: number
  /** False when `resultCount` is a floor the server stopped counting at, from `rowCountExact`. */
  resultCountExact: boolean
  /** A search or filter narrows the records. */
  filtered: boolean
  /** `searchFirst` is waiting for a search or a filter, so no records show. */
  idle: boolean
  position: Required<RecordPosition>
  pageCount: number
  setView: (view: RecordView) => void
  /** The saved or preset view the screen opened. */
  baseline: RecordView | undefined
  /** The view shows something other than its `baseline`, by `equalRecordViews`. Always false without one. */
  modified: boolean
  /** Goes back to the `baseline` from the first page. Does nothing without one. */
  resetView: () => void
  /** Filters in the view, by index, that these fields can't apply, so they filter nothing. */
  skippedFilters: readonly number[]
  /** The page's own filters, applied before the view's. */
  scope: readonly RecordFilter[]
  setSearch: (search: string) => void
  addFilter: (filter: RecordFilter) => void
  updateFilter: (index: number, filter: RecordFilter) => void
  removeFilter: (index: number) => void
  /** Clears the search and filters, keeping the sort and layout. */
  clearQuery: () => void
  setSort: (sort: RecordSort[]) => void
  setLayout: (layout: RecordLayout) => void
  setPage: (page: number) => void
  setPageSize: (pageSize: number) => void
  /** Range mode: reports the first row on screen as `position.row`, when it changed and something keeps it. */
  setRow: (row: number) => void
  /** Range mode's loading state, for a layout to render rows at their index. Undefined in other modes. */
  range?: RecordsRangeState<Row>
  /** The days a calendar shows, which filter its date field in the request, unpaged. Undefined while no calendar shows. */
  dateWindow?: RecordsDateWindow
  /** A calendar sets the days it shows, and clears them as it goes. */
  setDateWindow: (window: RecordsDateWindow | undefined) => void
  /** Every record the search and filters match, sorted, across pages, and group by group in a grouped list. In server mode, only the page held. */
  matchingRows: readonly RecordsRow<Row>[]
  /** Records can be selected. */
  selectable: boolean
  /** `selectable` is `'always'`: always selecting, and keeping what a search hides selected. */
  alwaysSelecting: boolean
  /** From `selectionLimit`. */
  selectionLimit?: number
  /** The selection holds `selectionLimit` records. */
  atLimit: boolean
  /** Selecting this record would be taken: false only for an unselected one at the limit, above a limit of 1. */
  canSelect: (id: string) => boolean
  /** The list shows only the records selected when it opened, with the query set aside. */
  showSelected: boolean
  /** Shows only the selected records, setting the search and filters aside, or brings them back. */
  setShowSelected: (value: boolean) => void
  /** Selected records the search and filters hide, which the selection keeps. Always 0 in server mode, which can't tell, and while `showSelected`. */
  hiddenSelectedCount: number
  selection: RecordSelection
  /** Every selected id, a hidden one too. A select all counts the records the search matches less the exceptions, from `rowCount` in server mode or with `selectable: 'always'`. */
  selectedCount: number
  /** How many records a selection holds, counted as `selectedCount` is. */
  countSelection: (selection: RecordSelection) => number
  isSelected: (id: string) => boolean
  setSelection: (selection: RecordSelection) => void
  /** `range` selects from the last record toggled to this one, in sorted order, or in `order` when a layout shows them in another, such as grouped. */
  toggleRow: (
    id: string,
    options?: { range?: boolean; order?: readonly string[] }
  ) => void
  selectPage: (value: boolean) => void
  selectAllMatching: () => void
  clearSelection: () => void
  /** Select mode: taps select records rather than open them, for layouts without checkboxes. Only selectable records enter it. */
  selecting: boolean
  /** Leaving clears the selection, unless `keep`. */
  setSelecting: (value: boolean, options?: { keep?: boolean }) => void
  rowActions?: (row: Row) => ReactNode
  getRowHref?: (row: Row) => string | undefined
  /** Replaces the message for a list with no records yet. */
  empty?: ReactNode
  /** Replaces the message while `idle`. */
  idleMessage?: ReactNode
  recordName: RecordName
  /** The totals row's label and values, from `totals` or the latest range. */
  totals?: RecordsResolvedTotals
  /** The fields' values and counts, for picking a filter. */
  facetCounts: FacetCounts
  loading: boolean
  error: boolean | string
  onRetry?: () => void
  timeZone: string
  /** The moment relative dates resolve against. The Unix epoch on the server and while hydrating, when no `now` is given, as the browser's clock isn't read until then. */
  now: Date
}

/** What an app reads and calls on the records `useRecords` holds; pass it whole to `Records` or `Records.Provider`. Only what `useRecords` returns fits. */
export type RecordsInstance<Row extends object = object> = Pick<
  RecordsState<Row>,
  | typeof recordsBrand
  | 'mode'
  | 'data'
  | 'fields'
  | 'view'
  | 'appliedView'
  | 'scopedQuery'
  | 'request'
  | 'rows'
  | 'resultCount'
  | 'resultCountExact'
  | 'filtered'
  | 'idle'
  | 'position'
  | 'pageCount'
  | 'matchingRows'
  | 'setView'
  | 'baseline'
  | 'modified'
  | 'resetView'
  | 'skippedFilters'
  | 'scope'
  | 'setSearch'
  | 'addFilter'
  | 'updateFilter'
  | 'removeFilter'
  | 'clearQuery'
  | 'setSort'
  | 'setLayout'
  | 'setPage'
  | 'setPageSize'
  | 'selectable'
  | 'alwaysSelecting'
  | 'selectionLimit'
  | 'atLimit'
  | 'canSelect'
  | 'showSelected'
  | 'setShowSelected'
  | 'hiddenSelectedCount'
  | 'selection'
  | 'selectedCount'
  | 'countSelection'
  | 'isSelected'
  | 'setSelection'
  | 'toggleRow'
  | 'selectPage'
  | 'selectAllMatching'
  | 'clearSelection'
  | 'totals'
  | 'loading'
  | 'error'
  | 'onRetry'
  | 'timeZone'
  | 'now'
> & { setSelecting: RecordsSetSelecting }

/**
 * Enters or leaves Select mode, where a tap selects a record rather than
 * opening it, such as from a Select item in an app's own menu. Leaving clears
 * the selection. Records that aren't `selectable` never enter it. A wide
 * table, which has a checkbox per record, shows Select mode once the table
 * narrows.
 */
export type RecordsSetSelecting = (value: boolean) => void

const RECORD: RecordName = { one: 'record', other: 'records' }
const PAGE_SIZE = 50
// Long enough to sit between keystrokes, so a request leaves once per pause.
const SEARCH_DEBOUNCE_MS = 250
const indexId = (_: unknown, index: number) => String(index)
const noSubscription = () => () => {}

/** The last value equal by content, so a new but equal object keeps memos. */
function useEqualValue<T>(value: T): T {
  const [held, setHeld] = useState(value)
  if (held === value) return held
  if (sameData(held, value)) return held
  setHeld(value)
  return value
}
const serverZone = () => 'UTC'
const noClock = () => null
const inBrowser = () => true
const onServer = () => false
const NO_SCOPE: readonly RecordFilter[] = []

const NO_DATA: readonly never[] = []
const NO_FACETS: readonly string[] = []

/** An empty node, as from a condition that failed, reads as left out. */
const isGiven = (node: ReactNode) =>
  node !== false && node != null && node !== ''

/** Holds the view, position and selection, and searches, filters, sorts and pages the records. */
export function useRecords<Row extends object>(
  options: UseRecordsOptions<Row>
): RecordsInstance<Row> {
  return useRecordsState(options)
}

/** `useRecords` with everything the parts and layouts read. */
export function useRecordsState<Row extends object>({
  data: dataOption = NO_DATA,
  rowCount: rowCountOption,
  rowCountExact = true,
  fields,
  getRowId = indexId,
  view: controlledView,
  defaultView,
  onViewChange,
  baseline,
  position: controlledPosition,
  defaultPosition,
  onPositionChange,
  recordName = RECORD,
  totals: totalsOption,
  facets: facetsOption,
  loading = false,
  error = false,
  onRetry,
  empty,
  searchFirst = false,
  timeZone,
  now,
  scope: scopeOption = NO_SCOPE,
  selectable: selectableOption = false,
  selectionLimit: limitOption,
  selection: controlledSelection,
  defaultSelection,
  onSelectionChange,
  rowActions,
  getRowHref,
  loadRange,
  onRequestChange
}: UseRecordsOptions<Row>): RecordsState<Row> {
  const alwaysSelecting = selectableOption === 'always'
  const selectable = selectableOption !== false
  const selectionLimit =
    limitOption !== undefined && Number.isFinite(limitOption)
      ? Math.max(1, Math.floor(limitOption))
      : undefined
  // The records Show selected shows, frozen as it opened, and the query it set aside.
  const [viewing, setViewing] = useState<{
    entity: string | undefined
    ids: readonly string[]
    aside: Pick<RecordView['query'], 'search' | 'filters'>
  } | null>(null)
  const [ownView, setOwnView] = useState(() => toView(defaultView))
  const view = controlledView ?? ownView
  const entity = view.entity || undefined
  // Another entity's view has none of the records picked to show.
  if (viewing && viewing.entity !== entity) setViewing(null)
  const shownIds = selectable ? viewing?.ids : undefined
  const [ownPosition, setOwnPosition] = useState(defaultPosition ?? {})
  const heldPosition = controlledPosition ?? ownPosition
  const position = {
    page: whole(heldPosition.page, 0, 0),
    pageSize: whole(heldPosition.pageSize, 1, PAGE_SIZE),
    row: whole(heldPosition.row, 0, 0)
  }
  // The server can't know the viewer's zone, so it renders UTC and hydration
  // moves to the viewer's.
  const viewerZone = useSyncExternalStore(
    noSubscription,
    viewerTimeZone,
    serverZone
  )
  const zone = timeZone ?? viewerZone
  // Nor can it read the clock, as a prerender would freeze it, so the clock
  // is read in the browser, once, unless `now` is given.
  const [readClock] = useState(() => {
    let mounted: Date | undefined
    return () => (mounted = mounted ?? new Date())
  })
  const clock = useSyncExternalStore(
    noSubscription,
    now === undefined ? readClock : noClock,
    noClock
  )
  const at = now ?? clock
  const atTime =
    at === null ? 0 : at instanceof Date ? at.getTime() : at.epochMilliseconds
  const resolvedAt = useMemo(() => new Date(atTime), [atTime])

  const ranged = loadRange !== undefined
  // Range mode's count comes with each range.
  const rowCount = ranged ? undefined : rowCountOption
  // A page that loads without a count keeps the last one, so the records
  // don't fall back to the browser and prune the selection or the page.
  const [lastCount, setLastCount] = useState(rowCount)
  if (rowCount !== undefined && !Object.is(rowCount, lastCount))
    setLastCount(rowCount)
  const count = rowCount ?? lastCount
  const server = count !== undefined || ranged
  // The field paints each keystroke; filtering thousands of rows follows. A
  // server's search already waited for typing to pause.
  const deferredSearch = useDeferredValue(view.query.search)
  const waits = isGiven(searchFirst)
  // A search that ends the wait applies at once, or leaving Show selected paints the wait first.
  const search =
    server || (waits && deferredSearch.trim() === '')
      ? view.query.search
      : deferredSearch
  const filters = useEqualValue(view.query.filters)
  const sort = useEqualValue(view.query.sort)
  const scope = useEqualValue(scopeOption)
  const [dateWindow, setHeldWindow] = useState<RecordsDateWindow>()
  // Set before the state, so a request effect in the same commit waits for it.
  const pendingWindow = useRef<RecordsDateWindow>(undefined)
  const setDateWindow = useCallback((next: RecordsDateWindow | undefined) => {
    const held = pendingWindow.current
    const same =
      held === next ||
      (held &&
        next &&
        (Object.keys(next) as (keyof RecordsDateWindow)[]).every(
          (key) => next[key] === held[key]
        ))
    if (same) return
    pendingWindow.current = next
    setHeldWindow(next)
  }, [])
  const windowFilters = useMemo<readonly RecordFilter[]>(
    () =>
      dateWindow
        ? [
            {
              field: dateWindow.field,
              operator: 'between',
              value: [dateWindow.start, dateWindow.end]
            }
          ]
        : NO_SCOPE,
    [dateWindow]
  )
  // A relative date filter's rows wait for the browser's clock.
  const awaitingClock =
    at === null &&
    !server &&
    [...filters, ...scope].some((filter) => filter.operator === 'within')
  const applied = useMemo(
    () =>
      applyQuery({ search, filters, sort }, fields, {
        now: new Date(atTime),
        timeZone: zone
      }),
    [search, filters, sort, fields, atTime, zone]
  )
  const appliedScope = useMemo(
    () =>
      applyQuery(
        { search: '', filters: [...scope, ...windowFilters], sort: [] },
        fields.map(anyOperator),
        { now: new Date(atTime), timeZone: zone }
      ),
    [scope, windowFilters, fields, atTime, zone]
  )
  const resolvedQuery = useMemo(
    () => ({
      ...applied.resolved,
      // A server list groups records as they come, so they come in groups.
      sort: server
        ? sortByRuns(applied.resolved.sort, runFields(fields, view.layout))
        : applied.resolved.sort,
      filters: [...appliedScope.resolved.filters, ...applied.resolved.filters]
    }),
    [applied, appliedScope, server, fields, view.layout]
  )
  const skipped = useMemo(
    () => [
      ...appliedScope.skipped.map((problem) => `scope ${problem}`),
      ...applied.skipped
    ],
    [applied, appliedScope]
  )
  const appliedQuery = useEqualValue(
    useMemo(() => {
      const skipped = new Set(applied.skippedFilters)
      return {
        search,
        filters: filters.filter((_, index) => !skipped.has(index)),
        sort: applied.resolved.sort
      }
    }, [search, filters, applied])
  )
  const appliedView = useEqualValue(
    useMemo(() => ({ ...view, query: appliedQuery }), [view, appliedQuery])
  )
  const scopedFilters = useEqualValue(
    useMemo(() => {
      const skippedScope = new Set(appliedScope.skippedFilters)
      return scope.filter((_, index) => !skippedScope.has(index))
    }, [appliedScope, scope])
  )
  const scopedQuery = useMemo(
    () =>
      scopedFilters.length === 0
        ? appliedQuery
        : {
            ...appliedQuery,
            filters: [...scopedFilters, ...appliedQuery.filters]
          },
    [appliedQuery, scopedFilters]
  )

  const narrowed = isFiltered(applied.resolved)
  const idle = waits && !narrowed && !shownIds
  // A server's rows after a wait are an older search's, or none, until the
  // parent has heard the new request and its load, if any, ends.
  const [resuming, setResuming] = useState<'waiting' | 'asked' | null>(null)
  if (idle && resuming !== 'waiting') setResuming('waiting')
  if (resuming && !idle && (!waits || (resuming === 'asked' && !loading)))
    setResuming(null)
  const outdated =
    server &&
    !ranged &&
    !idle &&
    (resuming === 'waiting' || (resuming === 'asked' && loading))
  const busy = loading || awaitingClock || outdated

  const countsFacets = facetsOption !== false
  const askedFacets = useEqualValue(
    useMemo(
      () =>
        countsFacets && server ? facetFields(fields, scopedFilters) : NO_FACETS,
      [countsFacets, server, fields, scopedFilters]
    )
  )
  // What the counts are for: not the sort or the page, nor a relative date's clock.
  const searchKey = useMemo(
    () =>
      JSON.stringify([
        appliedQuery.search,
        appliedQuery.filters,
        scopedFilters,
        windowFilters,
        shownIds,
        entity
      ]),
    [appliedQuery, scopedFilters, windowFilters, shownIds, entity]
  )
  // A new page size starts over, as pages asked for at the old one would block it.
  const requestKey = useMemo(() => {
    // The viewer's zone replaces UTC before the first range is asked for, so
    // leaving it out keeps the cells the server painted. A date filter's
    // resolved range moves with it.
    const zoned =
      timeZone !== undefined ||
      resolvedQuery.filters.some(
        ({ field }) => fields.find(({ key }) => key === field)?.type === 'date'
      )
    const query = zoned
      ? resolvedQuery
      : { ...resolvedQuery, timeZone: undefined }
    return JSON.stringify([query, shownIds, entity])
  }, [resolvedQuery, shownIds, timeZone, fields, entity])
  const key = `${requestKey}@${position.pageSize}`
  const range = useRangeLoading<Row>({
    loadRange:
      loadRange && !idle
        ? (rows) =>
            loadRange({
              version: RECORDS_REQUEST_VERSION,
              ...(entity && { entity }),
              query: resolvedQuery,
              ...(shownIds && { ids: shownIds }),
              ...(askedFacets.length > 0 && { facets: askedFacets }),
              ...rows
            })
        : undefined,
    key,
    searchKey,
    size: position.pageSize
  })
  const data: readonly (Row | undefined)[] = ranged ? range.rows : dataOption

  const loaded = useMemo(() => loadedRows(data), [data])
  const indexesOf = useMemo(() => rowIndexes(loaded), [loaded])
  const matching = useMemo(() => {
    if (server) return loaded.rows
    if (awaitingClock) return []
    const matches = compileRecordQuery(resolvedQuery, fields)
    return sortRecords(
      loaded.rows.filter(matches),
      resolvedQuery.sort,
      fields,
      {
        timeZone: zone
      }
    )
  }, [server, awaitingClock, loaded, resolvedQuery, fields, zone])

  const rangeCapped = ranged && range.capped

  const warned = useRef(new Set<string>())
  const unidentified =
    count !== undefined && !ranged && selectable && getRowId === indexId
  const rangeUnidentified = ranged && getRowId === indexId
  const rangePaged =
    ranged && heldPosition.page !== undefined && heldPosition.page > 0
  const countCapped =
    ranged && range.rowCount !== undefined && range.rowCount > MAX_RANGE_ROWS
  const summing = totalsOption === true || totalsOption === 'sum'
  const sumsPage = summing && server && !ranged
  const sumsRanges = summing && ranged
  useEffect(() => {
    if (!isDev()) return
    const warn = (message: string) => {
      if (warned.current.has(message)) return
      warned.current.add(message)
      console.warn(message)
    }
    for (const message of setupWarnings({
      skipped,
      unidentified,
      rangeUnidentified,
      rangePaged,
      capped: countCapped || rangeCapped,
      sumsPage,
      sumsRanges
    }))
      warn(message)
  }, [
    skipped,
    unidentified,
    rangeUnidentified,
    rangePaged,
    countCapped,
    rangeCapped,
    sumsPage,
    sumsRanges
  ])

  const matchedRows = useMemo(() => {
    const identified = identifyRows(matching, indexesOf, getRowId)
    // A server already kept only the shown ids.
    if (server || !shownIds) return identified
    const shown = new Set(shownIds)
    return identified.filter((one) => shown.has(one.id))
  }, [matching, indexesOf, getRowId, server, shownIds])
  const matchingRows = idle || outdated ? NO_DATA : matchedRows

  const { page, pageSize, row } = position
  const settled = !busy && !error
  const { total: rangeTotal, rowCount: rangeRowCount } = range
  const rangeRowCountExact = range.rowCountExact
  const matched = matchingRows.length
  const loadedCount = loaded.rows.length
  const { resultCount, resultCountExact, pageCount, lastPage, outOfRange } =
    useMemo(
      () =>
        paging({
          ranged,
          server,
          count: server && idle ? 0 : count,
          countExact: rowCountExact || idle,
          range: {
            total: idle ? 0 : rangeTotal,
            rowCount: rangeRowCount,
            rowCountExact: rangeRowCountExact
          },
          matched,
          loaded: loadedCount,
          page,
          pageSize,
          settled: settled && !idle
        }),
      [
        idle,
        ranged,
        server,
        count,
        rowCountExact,
        rangeTotal,
        rangeRowCount,
        rangeRowCountExact,
        matched,
        loadedCount,
        page,
        pageSize,
        settled
      ]
    )
  // Clamped during render, not in an effect, so the stale page never paints.
  if (!controlledPosition && outOfRange)
    setOwnPosition({ ...position, page: lastPage })
  // A controlled position belongs to the parent, so the clamp is only reported.
  const clampedPage = outOfRange ? lastPage : undefined
  // Held by content, as an inline object is new each render, and kept while a load leaves them out.
  const givenFacets = useEqualValue(facetsOption || undefined)
  const [heldFacets, setHeldFacets] = useState({
    facets: givenFacets,
    searchKey,
    loading
  })
  const answered = heldFacets.loading && !loading && !error
  const newFacets = givenFacets && givenFacets !== heldFacets.facets
  if (heldFacets.loading !== loading || newFacets)
    setHeldFacets({
      // An answer to another search with no counts drops the last search's.
      facets:
        givenFacets ??
        (answered && heldFacets.searchKey !== searchKey
          ? undefined
          : heldFacets.facets),
      searchKey: answered || newFacets ? searchKey : heldFacets.searchKey,
      loading
    })
  const servedFacets = countsFacets
    ? ((ranged ? range.facets : undefined) ?? givenFacets ?? heldFacets.facets)
    : undefined
  // Without the search, so typing doesn't count them all again.
  const appliedFilters = useEqualValue(applied.resolved.filters)
  const facetCounts = useMemo<FacetCounts>(
    () => ({
      shown: countsFacets,
      given: servedFacets,
      count:
        countsFacets && !servedFacets && !server && !awaitingClock && !shownIds
          ? createFacetCounter({
              rows: loaded.rows,
              fields,
              query: { filters: appliedFilters, timeZone: zone },
              scope: appliedScope.resolved.filters
            })
          : undefined
    }),
    [
      countsFacets,
      servedFacets,
      server,
      awaitingClock,
      shownIds,
      loaded,
      fields,
      appliedFilters,
      zone,
      appliedScope
    ]
  )
  // By content, as a new `fields` list each render resolves a new query.
  const request = useEqualValue(
    useMemo<RecordsRequest>(
      () => ({
        version: RECORDS_REQUEST_VERSION,
        ...(entity && { entity }),
        query: resolvedQuery,
        ...(shownIds && { ids: shownIds }),
        ...(askedFacets.length > 0 && { facets: askedFacets }),
        ...(server && !ranged && !dateWindow && { page, pageSize })
      }),
      [
        entity,
        resolvedQuery,
        shownIds,
        askedFacets,
        server,
        ranged,
        dateWindow,
        page,
        pageSize
      ]
    )
  )
  // Hydration renders the server's UTC and clockless request first.
  const hydrated = useSyncExternalStore(noSubscription, inBrowser, onServer)
  const latestSend = useRef<(request: RecordsRequest) => void>(undefined)
  useLayoutEffect(() => {
    latestSend.current = (next) => {
      onRequestChange?.(next)
      // Batched with a load the parent starts as it hears the request.
      if (!idle) setResuming((held) => (held === 'waiting' ? 'asked' : held))
    }
  })
  const sentRequest = useRef<RecordsRequest>(undefined)
  useEffect(() => {
    if (!hydrated || sentRequest.current === request) return
    if (pendingWindow.current !== dateWindow) return
    sentRequest.current = request
    latestSend.current?.(request)
  }, [hydrated, request, dateWindow])
  const controlled = controlledPosition !== undefined
  useEffect(() => {
    if (controlled && clampedPage !== undefined)
      onPositionChange?.({ page: clampedPage, pageSize, row })
  }, [controlled, clampedPage, pageSize, row, onPositionChange])

  const byIndex = useMemo(
    () =>
      ranged
        ? new Map(loaded.at.map((index, k) => [index, matchingRows[k]!]))
        : undefined,
    [ranged, loaded.at, matchingRows]
  )
  const given = totalsOption === undefined || summing ? undefined : totalsOption
  const served = given?.values ? given : ranged ? range.totals : undefined
  const defaultLabel = totalsLabel(resultCount, recordName, resultCountExact)
  const label = given?.label ?? served?.label ?? defaultLabel
  const totals = useMemo<RecordsResolvedTotals | undefined>(() => {
    if (idle || outdated) return undefined
    if (served?.values) return { label, values: served.values }
    if (totalsOption === undefined || server || ranged) return undefined
    return sumRecords(fields, matchingRows, label)
  }, [
    idle,
    outdated,
    served,
    label,
    totalsOption,
    server,
    ranged,
    fields,
    matchingRows
  ])
  // Stable between loads, so the window and its memoised rows hold while scrolling.
  const rangeState = useMemo<RecordsRangeState<Row> | undefined>(
    () =>
      byIndex
        ? {
            key,
            count: idle ? 0 : range.count,
            total: idle ? 0 : range.total,
            loading: range.loading,
            failed: range.failed,
            retry: range.retry,
            rowAt: (index) => byIndex.get(index),
            show: range.view
          }
        : undefined,
    [
      byIndex,
      idle,
      key,
      range.count,
      range.total,
      range.loading,
      range.failed,
      range.retry,
      range.view
    ]
  )
  const matchingIds = useMemo(
    () => matchingRows.map((row) => row.id),
    [matchingRows]
  )
  // A new scope keeps the selected records it holds, even while none show.
  const matchedIds = useMemo(
    () => matchedRows.map((row) => row.id),
    [matchedRows]
  )
  // A controlled page the parent never clamped shows the last page, as
  // Records.Pagination reads it.
  const start = Math.min(position.page, lastPage) * position.pageSize
  const { layout } = view
  // A list groups every match before paging, so a group's records sit together
  // across pages. A grid or table groups the page it shows.
  const pagedRows = useMemo(() => {
    const grouping =
      server || layout.type !== 'list' ? [] : groupFields(fields, layout)
    return grouping.length > 0
      ? groupedRows(groupRecordsBy(matchingRows, grouping))
      : matchingRows
  }, [server, layout, fields, matchingRows])
  const rows = server
    ? pagedRows
    : pagedRows.slice(start, start + position.pageSize)
  const pageIds = rows.map((row) => row.id)

  const [ownSelection, setOwnSelection] = useState<RecordSelection>(
    defaultSelection ?? EMPTY_SELECTION
  )
  const heldSelection = controlledSelection ?? ownSelection
  const anchor = useRef<string | undefined>(undefined)
  // A pick made here acts on the rows on screen, so it belongs to the applied
  // query, even while a newer search waits to apply.
  const appliedKey = matchKey(scopedQuery)
  const [picked, setPicked] = useState<{
    selection: RecordSelection
    key: string
  } | null>(null)
  const setSelection = (next: RecordSelection) => {
    setPicked({ selection: next, key: appliedKey })
    if (!controlledSelection) setOwnSelection(next)
    onSelectionChange?.(next)
  }
  const clearSelection = () => {
    anchor.current = undefined
    setSelection(EMPTY_SELECTION)
  }
  const [selectingState, setSelectingState] = useState(false)
  const selecting = alwaysSelecting || (selectable && selectingState)

  // A selection from outside, like the URL or the parent, keys to the query as
  // set, so one set with a new search keeps it before the search applies.
  const queryKey = matchKey({
    search: view.query.search,
    filters: scopedQuery.filters
  })
  // A new scope or entity isn't a search people can undo, so it drops the bulk ids it hides.
  const scopeKey = entityKey(entity, { search: '', filters: [...scope] })
  const [taken, setTaken] = useState<TakenSelection>({
    held: heldSelection,
    key: queryKey,
    scope: scopeKey,
    selection: heldSelection
  })
  // Derived in render, so no paint pairs the old selection with the new query.
  const reconciled = reconcileSelection(taken, {
    held: heldSelection,
    picked,
    key: queryKey,
    // A search's matches exist only once it renders, so pruning waits for it.
    applied: search === view.query.search,
    server,
    keep: alwaysSelecting ? 'all' : selectable ? 'ids' : undefined,
    scope: scopeKey,
    matching: matchedIds
  })
  const { selection } = reconciled
  if (reconciled.pickRead) setPicked(null)
  if (reconciled.taken !== taken) setTaken(reconciled.taken)
  // Compared by identity: each derivation makes a new record, while the
  // selections inside it can be the same shared EMPTY_SELECTION.
  const notified = useRef<typeof taken | null>(null)
  useEffect(() => {
    if (taken.selection === taken.held || notified.current === taken) return
    notified.current = taken
    // Own state follows and the parent is told, which render can't do.
    setSelection(taken.selection)
  })
  const countSelection = useMemo(
    () =>
      // Every id counts, a hidden one too; every match counts within the search.
      (next: RecordSelection) =>
        !('allMatching' in next)
          ? new Set(next.ids).size
          : server || alwaysSelecting
            ? Math.max(0, resultCount - new Set(next.except).size)
            : countSelected(next, matchingIds),
    [server, alwaysSelecting, resultCount, matchingIds]
  )
  // A ref, so setShowSelected stays out of the selection's ticks, as the data does.
  const latestSelection = useRef(selection)
  useLayoutEffect(() => {
    latestSelection.current = selection
  })
  const selectedCount = useMemo(
    () => countSelection(selection),
    [countSelection, selection]
  )
  // A parent can hand in every match, which counts as the matches it keeps.
  const picks = pickedCount(selection) ?? selectedCount
  const atLimit = selectionLimit !== undefined && picks >= selectionLimit
  const hiddenSelectedCount = useMemo(() => {
    // Without a search or filter nothing hides; an id the data lacks isn't hidden.
    if (
      !selectable ||
      server ||
      shownIds ||
      !narrowed ||
      'allMatching' in selection
    )
      return 0
    const shown = new Set(matchingIds)
    return new Set(selection.ids.filter((id) => !shown.has(id))).size
  }, [selectable, server, shownIds, narrowed, selection, matchingIds])
  const canSelect = (id: string) =>
    !atLimit || selectionLimit === 1 || isSelected(selection, id)

  // A server's search waits for typing to pause, so the field shows a draft.
  const committed = view.query.search
  const [searchState, setSearchState] = useState(() =>
    startSearchDraft(committed)
  )
  if (server) {
    const shown = searchDraft(searchState, {
      type: 'shown',
      search: committed
    })
    if (shown !== searchState) setSearchState(shown)
  }
  const { draft, outside } = searchState
  const searchTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(searchTimer.current), [])
  const expected = server ? heldSearch(searchState) : committed
  const replaceDraft = (next: string) => {
    clearTimeout(searchTimer.current)
    if (!server) return
    setSearchState((held) => searchDraft(held, { type: 'sent', search: next }))
  }

  // Writes build on each other until the view shown changes, as a parent's
  // state may commit late (a transition, a URL). A parent that renders twice
  // without showing a write turned it down, so the next one starts afresh.
  const written = useRef<{ base: RecordView; next: RecordView } | null>(null)
  const writes = useRef(0)
  const writesSeen = useRef(0)
  useEffect(() => {
    if (writes.current === writesSeen.current) written.current = null
    writesSeen.current = writes.current
  })
  // By content, as a parent rendering for another reason may rebuild the view.
  const latestView = () =>
    written.current &&
    (written.current.base === view ||
      JSON.stringify(written.current.base) === JSON.stringify(view))
      ? written.current.next
      : view
  const setView = (
    next: RecordView,
    nextPosition: Required<RecordPosition> = position
  ) => {
    written.current = { base: view, next }
    writes.current++
    if (!controlledView) setOwnView(next)
    onViewChange?.(next, nextPosition)
  }
  const setPosition = (next: Required<RecordPosition>) => {
    if (!controlledPosition) setOwnPosition(next)
    onPositionChange?.(next)
  }
  // The position goes first and the view last, carrying the new position, so
  // a parent writing both to one URL ends with the two agreeing.
  const setQuery = (
    query: (current: RecordView['query']) => Partial<RecordView['query']>
  ) => {
    const first = { ...position, page: 0, row: 0 }
    if (position.page !== 0 || position.row !== 0) setPosition(first)
    const base = latestView()
    setView({ ...base, query: { ...base.query, ...query(base.query) } }, first)
  }
  const resetTo = (next: RecordView) => {
    replaceDraft(next.query.search)
    const first = { ...position, page: 0, row: 0 }
    if (position.page !== 0 || position.row !== 0) setPosition(first)
    setView(next, first)
  }
  const commitSearch = (next: string) => {
    replaceDraft(next)
    if (next !== expected) setQuery(() => ({ search: next }))
  }
  // The timer fires after renders its closure never saw.
  const latest = useRef({ commitSearch, outside, server })
  useLayoutEffect(() => {
    latest.current = { commitSearch, outside, server }
  })
  // Reads the latest render, so a setSearch kept from an older one still works.
  const setSearch = (next: string) => {
    if (!latest.current.server || next === '')
      return latest.current.commitSearch(next)
    setSearchState((held) => searchDraft(held, { type: 'typed', search: next }))
    clearTimeout(searchTimer.current)
    const base = latest.current.outside
    searchTimer.current = setTimeout(() => {
      // A search set from outside while typing paused wins over the draft,
      // even one that has since changed back; the records' own echo doesn't.
      if (latest.current.outside === base) latest.current.commitSearch(next)
    }, SEARCH_DEBOUNCE_MS)
  }

  const setShowSelected = (value: boolean) => {
    if (!selectable || value === (viewing !== null)) return
    if (value) {
      const { search, filters } = latestView().query
      const picked = latestSelection.current
      let ids: readonly string[]
      if ('ids' in picked) ids = picked.ids
      else {
        // Only the server knows every match, so there's no list to show.
        if (server) return
        // Every match, as ids, so setting the search aside doesn't drop it.
        const except = new Set(picked.except)
        ids = matchingIds.filter((id) => !except.has(id))
        setSelection({ ids })
      }
      setViewing({ entity, ids, aside: { search, filters } })
      replaceDraft('')
      setQuery(() => ({ search: '', filters: [] }))
    } else if (viewing) {
      setViewing(null)
      replaceDraft(viewing.aside.search)
      setQuery(() => viewing.aside)
    }
  }

  // Nothing selected leaves nothing to view, however it emptied.
  const emptied = pickedCount(selection) === 0
  useEffect(() => {
    if (emptied && viewing) setShowSelected(false)
  })

  return {
    [recordsBrand]: true,
    mode: ranged ? 'range' : server ? 'server' : 'browser',
    data: loaded.rows,
    fields,
    view,
    appliedView,
    searchText: server ? draft : committed,
    resolvedQuery,
    request,
    rows,
    resultCount,
    resultCountExact,
    filtered: narrowed,
    idle,
    empty: isGiven(empty) ? empty : undefined,
    idleMessage: searchFirst === true ? undefined : searchFirst,
    position,
    pageCount,
    setView: (next) => {
      // A new view replaces the one Show selected set aside, with nothing to bring back.
      setViewing(null)
      replaceDraft(next.query.search)
      setView(next)
    },
    baseline: baseline ?? undefined,
    modified: baseline != null && !equalRecordViews(view, baseline),
    resetView: () => {
      if (!baseline) return
      setViewing(null)
      resetTo(baseline)
    },
    skippedFilters: applied.skippedFilters,
    scope,
    scopedQuery,
    setSearch,
    addFilter: (filter) =>
      setQuery((query) => ({ filters: [...query.filters, filter] })),
    updateFilter: (index, filter) =>
      setQuery((query) => ({
        filters: query.filters.map((current, at) =>
          at === index ? filter : current
        )
      })),
    removeFilter: (index) =>
      setQuery((query) => ({
        filters: query.filters.filter((_, at) => at !== index)
      })),
    clearQuery: () => {
      replaceDraft('')
      setQuery(() => ({ search: '', filters: [] }))
    },
    setSort: (next) => setQuery(() => ({ sort: next })),
    setLayout: (layout) => setView({ ...latestView(), layout }),
    setPage: (page) => {
      const next = Math.max(0, Math.min(page, lastPage))
      if (next !== position.page)
        setPosition({ ...position, page: next, row: 0 })
    },
    setPageSize: (pageSize) => setPosition({ page: 0, pageSize, row: 0 }),
    setRow: (row) => {
      const next = whole(row, 0, 0)
      if (next === position.row || (!controlledPosition && !onPositionChange))
        return
      setPosition({ ...position, row: next })
    },
    range: rangeState,
    dateWindow,
    setDateWindow,
    matchingRows: pagedRows,
    selectable,
    alwaysSelecting,
    selectionLimit,
    atLimit,
    canSelect,
    showSelected: shownIds !== undefined,
    setShowSelected,
    hiddenSelectedCount,
    selection,
    selectedCount,
    countSelection,
    isSelected: (id) => isSelected(selection, id),
    setSelection,
    toggleRow: (id, { range = false, order = matchingIds } = {}) => {
      const value = !isSelected(selection, id)
      if (value && selectionLimit !== undefined) {
        // A single choice swaps; any other limit refuses what's past it.
        if (picks >= selectionLimit && selectionLimit > 1) return
        // Every match, under the limit, takes one back through toggle below.
        if (selectionLimit === 1 || !('allMatching' in selection)) {
          setSelection(
            selectionLimit === 1
              ? { ids: [id] }
              : pickUpTo(
                  selection,
                  range ? rangeIds(order, anchor.current, id) : [id],
                  selectionLimit
                )
          )
          anchor.current = id
          return
        }
      }
      setSelection(
        range
          ? toggleRange(selection, order, anchor.current, id, value)
          : toggle(selection, id, value)
      )
      anchor.current = id
    },
    // Always selecting is one record at a time; a limit selects a page up to it.
    selectPage: (value) => {
      if (alwaysSelecting) return
      setSelection(
        value && selectionLimit !== undefined
          ? pickUpTo(selection, pageIds, selectionLimit)
          : selectPageIds(selection, pageIds, value)
      )
    },
    selectAllMatching: () => {
      if (idle || alwaysSelecting || selectionLimit !== undefined) return
      setSelection({ allMatching: true, except: [] })
    },
    clearSelection: () => {
      clearSelection()
      // Nothing is left to view, so the search comes back.
      setShowSelected(false)
    },
    selecting,
    setSelecting: (value, { keep = false } = {}) => {
      // Always selecting never leaves Select mode.
      if (alwaysSelecting || (value && !selectable)) return
      if (!value && !keep) {
        clearSelection()
        // Nothing is left to view, so the search comes back.
        setShowSelected(false)
      }
      setSelectingState(value)
    },
    rowActions,
    getRowHref,
    recordName,
    totals,
    facetCounts,
    loading: busy && !idle,
    // Once records have loaded, a failed range shows in place of its rows.
    error:
      !idle &&
      (error ||
        (ranged && range.failed.length > 0 && loaded.rows.length === 0)),
    onRetry: ranged
      ? () => {
          range.retry()
          onRetry?.()
        }
      : onRetry,
    timeZone: zone,
    now: resolvedAt
  }
}
