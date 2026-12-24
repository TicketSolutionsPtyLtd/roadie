'use client'

import { type RefObject, useLayoutEffect, useRef } from 'react'

import { RecordsConfirm, attempt, needsConfirm } from './RecordsConfirm'
import { useRecordsContext, useRecordsStable } from './context'
import { formatCount, selectionExact } from './count'
import { matchingRequest } from './query'
import { deselect, pageState, withinMatching } from './selection'
import { hiddenByStyle } from './tableFocus'
import type { RecordName, RecordsBulkAction } from './types'

/** Where focus lands once a bar that held it unmounts: the selection control, else the rows. */
const SURVIVOR = 'data-records-survivor'
const SCOPE = 'data-records-scope'

type Survivor = 'selection' | 'rows' | 'view'

/** Marks an element focus can land on once the control holding it goes, such as the bulk actions bar. */
export function useSurvivor(kind: Survivor) {
  const { scope } = useRecordsStable()
  return { [SURVIVOR]: kind, [SCOPE]: scope }
}

// The first one shown: a table's Select hides in CSS above 40rem, and Select page with the header row below it.
export const findSurvivor = (
  scope: string,
  kind: string,
  from: Document = document
) =>
  [
    ...from.querySelectorAll<HTMLElement>(
      `[${SCOPE}="${scope}"][${SURVIVOR}="${kind}"]`
    )
  ].find((survivor) => !hiddenByStyle(survivor))

/** The first of `kinds` with one shown. */
export function firstSurvivor(
  scope: string,
  kinds: readonly Survivor[],
  from?: Document
) {
  for (const kind of kinds) {
    const survivor = findSurvivor(scope, kind, from)
    if (survivor) return survivor
  }
}

const SELECTION_THEN_ROWS: readonly Survivor[] = ['selection', 'rows']

/** Hands focus to the first of `kinds` that shows, Select and then the rows by default, when an element holding it unmounts, such as a record's checkbox leaving Select mode. */
export function useKeepFocusOnLeave(
  ref: RefObject<HTMLElement | null>,
  kinds = SELECTION_THEN_ROWS
) {
  const { scope } = useRecordsStable()
  useLayoutEffect(() => {
    const element = ref.current
    return () => {
      if (!element?.contains(document.activeElement)) return
      firstSurvivor(scope, kinds, element.ownerDocument)?.focus({
        preventScroll: true
      })
    }
  }, [ref, scope, kinds])
}

/** What the floating bar and the header bar share: running, confirming, and where focus goes once the bar unmounts. */
export function useBulkActions({
  actions,
  recordName: recordNameProp,
  barRef
}: {
  actions: readonly RecordsBulkAction[]
  recordName?: RecordName
  barRef: RefObject<HTMLElement | null>
}) {
  // Indexes, as a new actions array each render holds new objects.
  const {
    records,
    scope,
    bulkRunning: running,
    setBulkRunning: setRunning,
    bulkConfirming: confirming,
    setBulkConfirming: setConfirming,
    latestRecords: latest,
    queryRevision
  } = useRecordsContext()
  const selected = records.selectedCount
  const recordName = recordNameProp ?? records.recordName
  const noun = (n: number) => (n === 1 ? recordName.one : recordName.other)
  const pageIds = records.rows.map((row) => row.id)
  const allNoun = `${formatCount(records.resultCount, records.resultCountExact)} ${noun(records.resultCount)}`
  const offerAll =
    // A limit holds fewer than every match, and always selecting is one record at a time.
    records.selectionLimit === undefined &&
    !records.alwaysSelecting &&
    // Until a range list knows its total, every match is no known number.
    (records.range === undefined || records.range.total !== undefined) &&
    !('allMatching' in records.selection) &&
    pageState(records.selection, pageIds) === true &&
    records.resultCount > selected

  // The bar unmounts once the selection clears, taking any focus it held
  // with it. Land focus on something that survives, so it doesn't fall to <body>.
  // By scope, not by ancestor: under a Provider the parts sit apart.
  const focusSurvivor = () => firstSurvivor(scope, SELECTION_THEN_ROWS)?.focus()
  // A bar the selection clears in render, such as a new search, unmounts with
  // focus inside; this runs before its nodes leave.
  const latestFocus = useRef(focusSurvivor)
  useLayoutEffect(() => {
    latestFocus.current = focusSurvivor
  })
  useLayoutEffect(
    () => () => {
      if (barRef.current?.contains(document.activeElement))
        latestFocus.current()
    },
    [barRef]
  )
  const clearSelection = () => {
    focusSurvivor()
    records.clearSelection()
  }

  /** Why the action can't take this selection, or undefined when it can. */
  const reasonFor = (action: RecordsBulkAction) =>
    action.disabled?.(records.selection, selected) || undefined

  const run = async (index: number) => {
    const action = actions[index]
    // Asked again, as the selection can change while a confirm is open.
    if (!action || reasonFor(action) !== undefined) return
    const server = records.mode !== 'browser'
    const matchingIds = records.matchingRows.map((row) => row.id)
    // Every selected id is acted on, a hidden one too, as the bar counts and
    // the confirm says. Every match is the server's to decide, or the search's.
    const submitted =
      server || !('allMatching' in records.selection)
        ? records.selection
        : withinMatching(records.selection, matchingIds)
    const except = new Set('allMatching' in submitted ? submitted.except : [])
    const acted = new Set(
      'allMatching' in submitted
        ? matchingIds.filter((id) => !except.has(id))
        : submitted.ids
    )
    const { scopedQuery: query, request, timeZone, now } = records
    const revision = queryRevision.current.count
    setRunning(index)
    const settle = () => {
      const current = latest.current
      // Every match, before or after a query change, belongs to its own query;
      // ids carry across, as a search keeps them, so the ones acted on clear.
      if (
        server &&
        queryRevision.current.count !== revision &&
        ('allMatching' in submitted || 'allMatching' in current.selection)
      )
        return
      // Records ticked while the action ran, which it never touched, stay
      // selected. An action on every match took them all.
      const rest =
        server && 'allMatching' in submitted
          ? { ids: submitted.except.filter((id) => current.isSelected(id)) }
          : 'allMatching' in current.selection && !server
            ? {
                ids: current.matchingRows
                  .map((row) => row.id)
                  .filter((id) => current.isSelected(id) && !acted.has(id))
              }
            : deselect(current.selection, [...acted])
      // Ids hidden by a query changed outside the records count for nothing.
      if (current.countSelection(rest) > 0) {
        current.setSelection(rest)
        return
      }
      if (barRef.current?.contains(document.activeElement)) focusSurvivor()
      if (current.selecting) current.setSelecting(false)
      else current.clearSelection()
    }
    await attempt(
      () =>
        action.onAction({
          selection: submitted,
          query,
          request: matchingRequest(request),
          timeZone,
          now
        }),
      { next: settle, done: () => setRunning(null) }
    )
  }
  const start = (index: number) => {
    const action = actions[index]
    if (!action || reasonFor(action) !== undefined) return
    if (needsConfirm(action)) setConfirming(index)
    else void run(index)
  }
  const confirmed = confirming === null ? undefined : actions[confirming]
  const confirm = confirming !== null && confirmed && (
    <RecordsConfirm
      action={confirmed}
      count={selected}
      hidden={records.hiddenSelectedCount}
      exact={selectionExact(records, records.selection)}
      recordName={recordName}
      onCancel={() => setConfirming(null)}
      onConfirm={() => {
        setConfirming(null)
        void run(confirming)
      }}
    />
  )

  return {
    records,
    running,
    start,
    reasonFor,
    confirm,
    clearSelection,
    offerAll,
    selectedLabel: `${formatCount(selected, selectionExact(records, records.selection))} selected`,
    allLabel: `Select all ${allNoun}`,
    allNoun
  }
}
