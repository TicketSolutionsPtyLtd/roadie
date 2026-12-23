import { act, renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import type { RecordFilter } from '@oztix/roadie-core/records'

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
        selectable: true,
        ...options,
        ...props
      }),
    { initialProps: {} }
  )

const perth: RecordFilter = { field: 'city', operator: 'is', values: ['Perth'] }
const perthIds = shows.filter((show) => show.city === 'Perth').map((s) => s.id)
const elsewhere = shows.find((show) => show.city !== 'Perth')!.id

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

  it('drops the ids a new scope hides, alone or with a search change', async () => {
    const alone = setup()
    await act(() => alone.result.current.toggleRow(perthIds[0]!))
    await act(() => alone.result.current.toggleRow(elsewhere))
    alone.rerender({ scope: [perth] })
    expect(alone.result.current.selection).toEqual({ ids: [perthIds[0]] })

    const both = setup()
    await act(() => both.result.current.setSearch('Ocean'))
    await act(() => both.result.current.toggleRow(perthIds[0]!))
    await act(() => both.result.current.toggleRow(elsewhere))
    await act(() => {
      both.result.current.setSearch('')
    })
    both.rerender({ scope: [perth] })
    expect(both.result.current.selection).toEqual({ ids: [perthIds[0]] })
  })

  it('drops a selection made on another entity’s records', async () => {
    const view = {
      entity: 'events',
      query: { search: '', filters: [], sort: [] },
      layout: { type: 'table' as const }
    }
    const archive = { ...view, entity: 'archive' }
    const { result, rerender } = setup({ rowCount: 120, view })
    await act(() => result.current.toggleRow('show-0'))
    rerender({ view: archive })
    expect(result.current.selection).toEqual({ ids: [] })
    await act(() => result.current.selectAllMatching())
    rerender({ view })
    expect(result.current.selection).toEqual({ ids: [] })
  })

  it('leaves another entity’s view as given while only selected records show', async () => {
    const onViewChange = vi.fn()
    const view = {
      entity: 'events',
      query: { search: 'ocean', filters: [], sort: [] },
      layout: { type: 'table' as const }
    }
    const { result, rerender } = setup({ rowCount: 120, view, onViewChange })
    await act(() => result.current.toggleRow('show-0'))
    await act(() => result.current.setShowSelected(true))
    onViewChange.mockClear()
    rerender({
      view: { ...view, entity: 'archive', query: { ...view.query, search: '' } }
    })
    expect(result.current.request).not.toHaveProperty('ids')
    expect(result.current.showSelected).toBe(false)
    expect(onViewChange).not.toHaveBeenCalled()
  })

  it('views a select all as every match, and keeps it once the search is set aside', async () => {
    const plain = setup()
    await act(() => plain.result.current.selectAllMatching())
    await act(() => plain.result.current.setShowSelected(true))
    expect(plain.result.current.selectedCount).toBe(120)
    expect(plain.result.current.resultCount).toBe(120)

    const searched = setup()
    await act(() => searched.result.current.setSearch('Perth'))
    await act(() => searched.result.current.selectAllMatching())
    const matched = searched.result.current.resultCount
    expect(matched).toBeGreaterThan(0)
    await act(() => searched.result.current.setShowSelected(true))
    expect(searched.result.current.selectedCount).toBe(matched)
    expect(searched.result.current.resultCount).toBe(matched)
    await act(() => searched.result.current.setShowSelected(false))
    expect(searched.result.current.selectedCount).toBe(matched)
  })

  it('closes View once a controlled parent clears the selection', async () => {
    const { result, rerender } = setup({ selection: { ids: ['show-0'] } })
    await act(() => result.current.setShowSelected(true))
    expect(result.current.showSelected).toBe(true)
    rerender({ selection: { ids: [] } })
    await act(async () => {})
    expect(result.current.showSelected).toBe(false)
  })
})
