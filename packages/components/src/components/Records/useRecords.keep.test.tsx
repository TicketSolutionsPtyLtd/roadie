import { act, renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { type TestShow, showFields, testShows } from './testUtils'
import { type UseRecordsOptions, useRecordsState } from './useRecords'

const shows = testShows(120)

const setup = (options: Partial<UseRecordsOptions<TestShow>> = {}) =>
  renderHook(() =>
    useRecordsState({
      data: shows,
      fields: showFields,
      getRowId: (row) => row.id,
      selectable: true,
      ...options
    })
  )

describe('useRecords bulk selection across a search', () => {
  it('keeps the records a search hides, counts them, and says how many hide', async () => {
    const { result } = setup()
    await act(() => result.current.toggleRow('show-0'))
    await act(() => result.current.toggleRow('show-1'))
    await act(() => result.current.setSearch('zzzz'))
    expect(result.current.selection).toEqual({ ids: ['show-0', 'show-1'] })
    expect(result.current.selectedCount).toBe(2)
    expect(result.current.hiddenSelectedCount).toBe(2)
  })

  it('drops a select all when the search changes, as it named that search', async () => {
    const { result } = setup()
    await act(() => result.current.selectAllMatching())
    await act(() => result.current.setSearch('Perth'))
    expect(result.current.selection).toEqual({ ids: [] })
  })

  it('keeps ids across a server’s new search, with no hidden count', async () => {
    const { result } = setup({ rowCount: 120 })
    await act(() => result.current.toggleRow('show-0'))
    await act(() => result.current.setSearch('zzzz'))
    expect(result.current.selection).toEqual({ ids: ['show-0'] })
    expect(result.current.hiddenSelectedCount).toBe(0)
  })

  it('shows only the selected records, and Done closes the view with the selection', async () => {
    const { result } = setup()
    await act(() => result.current.setSelecting(true))
    await act(() => result.current.toggleRow('show-0'))
    await act(() => result.current.setSearch('zzzz'))
    await act(() => result.current.setShowSelected(true))
    expect(result.current.showSelected).toBe(true)
    expect(result.current.rows.map((row) => row.id)).toEqual(['show-0'])
    await act(() => result.current.setSelecting(false))
    expect(result.current.showSelected).toBe(false)
    expect(result.current.view.query.search).toBe('zzzz')
  })
})
