import { act, renderHook, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import type { RecordsRangeRequest } from '@oztix/roadie-core/records'

import { type TestShow, showFields, testShows } from './testUtils'
import { type UseRecordsOptions, useRecordsState } from './useRecords'

const shows = testShows(120)

const setup = (options: Partial<UseRecordsOptions<TestShow>> = {}) =>
  renderHook(
    (props: Partial<UseRecordsOptions<TestShow>>) =>
      useRecordsState({
        data: shows,
        fields: showFields,
        getRowId: (row) => row.id,
        selectable: 'always',
        ...options,
        ...props
      }),
    { initialProps: {} }
  )

const ids = (result: { current: { rows: readonly { id: string }[] } }) =>
  result.current.rows.map((row) => row.id)

describe("useRecords selectable: 'always'", () => {
  it('is always in Select mode, which nothing leaves', async () => {
    const { result } = setup()
    expect(result.current.alwaysSelecting).toBe(true)
    expect(result.current.selectable).toBe(true)
    expect(result.current.selecting).toBe(true)
    await act(() => result.current.toggleRow('show-1'))
    await act(() => result.current.setSelecting(false))
    expect(result.current.selecting).toBe(true)
    expect(result.current.selection).toEqual({ ids: ['show-1'] })
  })

  it('keeps picks a search or filter hides, and counts them', async () => {
    const { result } = setup()
    await act(() => result.current.toggleRow('show-0'))
    await act(() => result.current.setSearch('Perth'))
    await act(() => result.current.toggleRow('show-3'))
    await act(() =>
      result.current.addFilter({
        field: 'status',
        operator: 'is',
        values: ['cancelled']
      })
    )
    expect(result.current.selection).toEqual({ ids: ['show-0', 'show-3'] })
    expect(result.current.selectedCount).toBe(2)
  })

  it('counts the picks a search hides, but not while showing them', async () => {
    const { result } = setup()
    await act(() => result.current.toggleRow('show-0'))
    await act(() => result.current.toggleRow('show-1'))
    expect(result.current.hiddenSelectedCount).toBe(0)
    await act(() => result.current.setSearch('zzzz'))
    expect(result.current.hiddenSelectedCount).toBe(2)
    await act(() => result.current.setShowSelected(true))
    expect(result.current.hiddenSelectedCount).toBe(0)
    await act(() => result.current.setShowSelected(false))
    expect(result.current.hiddenSelectedCount).toBe(2)
  })

  it('counts no record hidden without a search or filter', async () => {
    const { result } = setup({ selection: { ids: ['gone', 'show-0'] } })
    expect(result.current.hiddenSelectedCount).toBe(0)
  })

  it('counts nothing hidden for bulk selection, or a server', async () => {
    const bulk = setup({ selectable: true })
    await act(() => bulk.result.current.toggleRow('show-0'))
    await act(() => bulk.result.current.setSearch('zzzz'))
    expect(bulk.result.current.hiddenSelectedCount).toBe(0)
    const server = setup({ rowCount: 120 })
    await act(() => server.result.current.toggleRow('show-0'))
    await act(() => server.result.current.setSearch('zzzz'))
    expect(server.result.current.hiddenSelectedCount).toBe(0)
  })

  it('keeps picks across a server’s new filter', async () => {
    const { result } = setup({ rowCount: 120 })
    await act(() => result.current.toggleRow('show-0'))
    await act(() =>
      result.current.addFilter({
        field: 'city',
        operator: 'is',
        values: ['Brisbane']
      })
    )
    expect(result.current.selection).toEqual({ ids: ['show-0'] })
  })

  it('never selects every match or a page', async () => {
    const { result } = setup()
    await act(() => result.current.selectAllMatching())
    await act(() => result.current.selectPage(true))
    expect(result.current.selection).toEqual({ ids: [] })
  })
})

describe('useRecords selectionLimit', () => {
  it('refuses a pick past the limit, and says which records can be picked', async () => {
    const { result } = setup({ selectionLimit: 2 })
    await act(() => result.current.toggleRow('show-0'))
    await act(() => result.current.toggleRow('show-1'))
    await act(() => result.current.toggleRow('show-2'))
    expect(result.current.selection).toEqual({ ids: ['show-0', 'show-1'] })
    expect(result.current.atLimit).toBe(true)
    expect(result.current.canSelect('show-0')).toBe(true)
    expect(result.current.canSelect('show-2')).toBe(false)
  })

  it('swaps the pick at a limit of 1', async () => {
    const { result } = setup({ selectionLimit: 1 })
    await act(() => result.current.toggleRow('show-0'))
    await act(() => result.current.toggleRow('show-1'))
    expect(result.current.selection).toEqual({ ids: ['show-1'] })
  })

  it('stops a Shift range at the limit', async () => {
    const { result } = setup({ selectionLimit: 3 })
    const order = result.current.matchingRows.map((row) => row.id)
    await act(() => result.current.toggleRow(order[0]!))
    await act(() => result.current.toggleRow(order[9]!, { range: true }))
    expect(result.current.selection).toEqual({ ids: order.slice(0, 3) })
  })

  it('caps bulk selection too: a page selects up to it, and never every match', async () => {
    const { result } = setup({ selectable: true, selectionLimit: 10 })
    await act(() => result.current.selectPage(true))
    expect(result.current.selectedCount).toBe(10)
    await act(() => result.current.selectAllMatching())
    expect(result.current.selectedCount).toBe(10)
  })

  it('holds a controlled selection of every match to the limit', async () => {
    const onSelectionChange = vi.fn()
    const kept = ['show-0', 'show-1']
    const except = shows
      .map((show) => show.id)
      .filter((id) => !kept.includes(id))
    const { result } = setup({
      selectionLimit: 2,
      selection: { allMatching: true, except },
      onSelectionChange
    })
    expect(result.current.atLimit).toBe(true)
    expect(result.current.canSelect('show-5')).toBe(false)
    await act(() => result.current.toggleRow('show-5'))
    expect(onSelectionChange).not.toHaveBeenCalled()
  })

  it('takes a record back into a controlled selection of every match under the limit', async () => {
    const onSelectionChange = vi.fn()
    const except = shows.map((show) => show.id).slice(2)
    const { result } = setup({
      selectionLimit: 3,
      selection: { allMatching: true, except },
      onSelectionChange
    })
    expect(result.current.atLimit).toBe(false)
    await act(() => result.current.toggleRow('show-5'))
    expect(onSelectionChange).toHaveBeenLastCalledWith({
      allMatching: true,
      except: except.filter((id) => id !== 'show-5')
    })
  })
})

describe('useRecords showSelected', () => {
  it('shows only the picks, sets the query aside, and brings it back', async () => {
    const { result } = setup()
    await act(() => result.current.toggleRow('show-0'))
    await act(() => result.current.setSearch('Perth'))
    await act(() => result.current.toggleRow('show-3'))
    await act(() => result.current.setShowSelected(true))
    expect(result.current.view.query.search).toBe('')
    expect(ids(result).sort()).toEqual(['show-0', 'show-3'])
    // A record unpicked here stays until the view closes, so nothing jumps.
    await act(() => result.current.toggleRow('show-0'))
    expect(ids(result).sort()).toEqual(['show-0', 'show-3'])
    await act(() => result.current.setShowSelected(false))
    expect(result.current.view.query.search).toBe('Perth')
  })

  it('closes when the view is replaced, and keeps the new view', async () => {
    const { result } = setup()
    await act(() => result.current.toggleRow('show-0'))
    await act(() => result.current.setSearch('Perth'))
    await act(() => result.current.setShowSelected(true))
    const replaced = {
      ...result.current.view,
      query: { ...result.current.view.query, search: 'Hobart' }
    }
    await act(() => result.current.setView(replaced))
    expect(result.current.showSelected).toBe(false)
    expect(result.current.view.query.search).toBe('Hobart')
    expect(result.current.request.ids).toBeUndefined()
    await act(() => result.current.setShowSelected(false))
    expect(result.current.view.query.search).toBe('Hobart')
  })

  it('asks a server for the picked ids', async () => {
    const { result } = setup({ rowCount: 120 })
    await act(() => result.current.toggleRow('show-0'))
    await act(() => result.current.setShowSelected(true))
    expect(result.current.request.ids).toEqual(['show-0'])
  })

  it('loads only the picked ids from a range server, and every record after', async () => {
    const loadRange = vi.fn(async (request: RecordsRangeRequest) => {
      const kept = shows.filter(
        (show) => !request.ids || request.ids.includes(show.id)
      )
      return {
        rows: kept.slice(request.start, request.end),
        rowCount: kept.length
      }
    })
    const { result } = setup({ loadRange })
    const show = () => act(async () => result.current.range!.show(0, 20))
    const loaded = () =>
      Array.from({ length: 20 }, (_, index) =>
        result.current.range!.rowAt(index)
      ).flatMap((one) => (one ? [one.id] : []))
    await show()
    await act(() => result.current.toggleRow('show-5'))
    await act(() => result.current.setShowSelected(true))
    await show()
    await waitFor(() => expect(loaded()).toEqual(['show-5']))
    expect(loadRange).toHaveBeenLastCalledWith(
      expect.objectContaining({ ids: ['show-5'] })
    )
    await act(() => result.current.setShowSelected(false))
    await show()
    await waitFor(() => expect(loaded()).toContain('show-0'))
  })
})
