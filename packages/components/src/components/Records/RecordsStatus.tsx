'use client'

import { useEffect, useState } from 'react'

import { errorMessage, rangeErrorMessage } from './RecordsStates'
import { isSelecting, useRecordsContext } from './context'
import { formatCount, limitNote, selectionExact } from './count'

// Long enough to sit between keystrokes, so a search announces its count once.
const SETTLE_MS = 500

/** The value once it has held still, so a burst of changes announces once. While `hold`, it keeps the last one. */
function useSettled(value: string, hold: boolean) {
  const [settled, setSettled] = useState(hold ? '' : value)
  useEffect(() => {
    if (hold || value === settled) return
    const timer = setTimeout(() => setSettled(value), SETTLE_MS)
    return () => clearTimeout(timer)
  }, [value, settled, hold])
  return settled
}

/** Announces loading, errors, the result count and the selection to screen readers. */
export function RecordsStatus() {
  const { records, selectMode } = useRecordsContext()
  const total = records.resultCount
  const selected = records.selectedCount
  const { range } = records
  // Until a range list knows its total, a count would announce on every load.
  const unknown = range !== undefined && range.total === undefined
  const results = useSettled(
    records.filtered && !unknown
      ? `${formatCount(total, records.resultCountExact)} ${total === 1 ? 'result' : 'results'}`
      : '',
    // A server's count is the last search's until the new one loads.
    records.loading || Boolean(range?.loading)
  )
  const limit = records.selectionLimit
  // Says nothing until the first selection, as a live region's first text goes unheard.
  const selection = records.alwaysSelecting
    ? selected === 0 && !records.showSelected
      ? results
      : [
          `${formatCount(selected, true)} selected`,
          limitNote(selected, limit),
          records.hiddenSelectedCount > 0 &&
            `${formatCount(records.hiddenSelectedCount, true)} hidden by search`,
          results
        ]
          .filter(Boolean)
          .join(', ')
    : selected || isSelecting(records, selectMode)
      ? [
          // Entering says so; once records are picked the count is enough.
          !selected && 'Select mode',
          `${formatCount(selected, selectionExact(records, records.selection))} selected`,
          results
        ]
          .filter(Boolean)
          .join(', ')
      : results
  // A retained error goes quiet during the fetch so it announces again after.
  const message = records.error
    ? records.loading
      ? ''
      : errorMessage(records)
    : range?.failed.length
      ? range.loading
        ? ''
        : rangeErrorMessage(records)
      : (records.loading || range?.loading) && records.rows.length === 0
        ? 'Loading'
        : selection
  return (
    <p role='status' data-slot='records-status' className='sr-only'>
      {message}
    </p>
  )
}
RecordsStatus.displayName = 'Records.Status'
