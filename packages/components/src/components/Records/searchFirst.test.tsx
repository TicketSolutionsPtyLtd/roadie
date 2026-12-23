import { type ReactNode, useEffect, useLayoutEffect, useState } from 'react'

import { act, render, screen, waitFor } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import type {
  RecordFilter,
  RecordView,
  RecordsRequest
} from '@oztix/roadie-core/records'

import { Records } from '.'
import { boardLayout } from '../RecordBoard'
import { calendarLayout } from '../RecordCalendar'
import { gridLayout } from '../RecordGrid'
import { listLayout } from '../RecordList'
import { RecordTable, tableColumns, tableLayout } from '../RecordTable'
import type { RecordTableProps } from '../RecordTable'
import type { AnyRecordLayout } from './layouts'
import {
  ShowRecords,
  type ShowRecordsProps,
  type TestShow,
  showFields,
  testShows
} from './testUtils'
import type { RecordsInstance } from './useRecords'

const column = tableColumns<TestShow>(showFields)
const columns = [column.field('show', { pin: true }), column.field('city')]
const SHOWS = testShows(30)
const [first] = SHOWS

function Shows(options: Partial<RecordTableProps<TestShow>>) {
  return (
    <RecordTable
      caption='Shows'
      data={SHOWS}
      fields={showFields}
      columns={columns}
      getRowId={(row) => row.id}
      recordName={{ one: 'show', other: 'shows' }}
      {...options}
    />
  )
}

const pagination = () =>
  document.querySelector('[data-slot="records-pagination"]')
const field = () => screen.getByRole('combobox', { name: 'Search and filter' })
const search = (text: string) => userEvent.type(field(), text)
/** A record's own text, whole though the search marks words in it. */
const whole = (text: string) => (_: string, element: Element | null) =>
  element?.textContent === text &&
  element.tagName !== 'MARK' &&
  [...element.children].every(({ tagName }) => tagName === 'MARK')

describe('Records with a custom empty state', () => {
  it('shows it when there are no records yet', () => {
    render(<Shows data={[]} empty={<button>Add your first show</button>} />)
    expect(
      screen.getByRole('button', { name: 'Add your first show' })
    ).toBeVisible()
    expect(screen.queryByText('No shows yet')).toBeNull()
  })

  it('keeps Roadie’s message when a condition leaves it out', () => {
    render(<Shows data={[]} empty={false} />)
    expect(screen.getByText('No shows yet')).toBeVisible()
  })

  it('keeps Roadie’s message for a search with no match', async () => {
    render(<Shows empty={<p>Add your first show</p>} />)
    await search('zzzz')
    expect(await screen.findByText('No shows match')).toBeVisible()
    expect(screen.queryByText('Add your first show')).toBeNull()
  })
})

describe('Records that wait for a search', () => {
  it('lists nothing, with no count, paging, totals or select all', () => {
    render(
      <Shows
        searchFirst
        totals
        bulkActions={[{ label: 'Export', onAction: () => {} }]}
      />
    )
    expect(screen.getByText('Search for shows')).toBeVisible()
    expect(screen.queryByText(first!.show)).toBeNull()
    expect(pagination()).toBeNull()
    expect(
      document.querySelector('[data-slot="record-table-totals"]')
    ).toBeNull()
    expect(screen.queryByRole('checkbox')).toBeNull()
  })

  it('lists the matches once people search, and waits again once cleared', async () => {
    render(<Shows searchFirst />)
    await search(first!.show)
    expect(await screen.findByText(whole(first!.show))).toBeVisible()
    expect(pagination()).not.toBeNull()
    await userEvent.clear(field())
    expect(await screen.findByText('Search for shows')).toBeVisible()
  })

  it('lists the matches for a filter', () => {
    render(
      <Shows
        searchFirst
        defaultView={{
          query: {
            search: '',
            filters: [{ field: 'city', operator: 'is', values: [first!.city] }],
            sort: []
          },
          layout: { type: 'table' }
        }}
      />
    )
    expect(screen.queryByText('Search for shows')).toBeNull()
    expect(screen.getByText(first!.show)).toBeVisible()
  })

  it('keeps waiting for a sort or a scope', () => {
    render(
      <Shows
        searchFirst
        scope={[{ field: 'city', operator: 'is', values: [first!.city] }]}
        defaultView={{
          query: {
            search: '',
            filters: [],
            sort: [{ field: 'show', direction: 'ascending' }]
          },
          layout: { type: 'table' }
        }}
      />
    )
    expect(screen.getByText('Search for shows')).toBeVisible()
  })

  it('takes a message of its own', () => {
    render(<Shows searchFirst={<p>Search by name, email or order</p>} />)
    expect(screen.getByText('Search by name, email or order')).toBeVisible()
    expect(screen.queryByText('Search for shows')).toBeNull()
  })

  it('disables the actions that act on every match', () => {
    const onAction = vi.fn()
    render(<Shows searchFirst actions={[{ label: 'Export', onAction }]} />)
    expect(screen.getByRole('button', { name: 'Export' })).toHaveAttribute(
      'aria-disabled',
      'true'
    )
  })

  it('loads no range until people search', async () => {
    const loadRange = vi.fn(async () => ({ rows: [first!], rowCount: 1 }))
    render(<Shows data={undefined} searchFirst loadRange={loadRange} />)
    await act(async () => {})
    expect(screen.getByText('Search for shows')).toBeVisible()
    expect(loadRange).not.toHaveBeenCalled()
    await search('a')
    await waitFor(() => expect(loadRange).toHaveBeenCalled())
    expect(await screen.findByText(first!.show)).toBeVisible()
  })

  it('still reports the request, and shows no loading or error', async () => {
    const onRequestChange = vi.fn()
    render(
      <Shows
        data={[]}
        rowCount={0}
        loading
        error
        searchFirst
        onRequestChange={onRequestChange}
      />
    )
    await waitFor(() => expect(onRequestChange).toHaveBeenCalled())
    expect(screen.getByText('Search for shows')).toBeVisible()
    expect(screen.getByRole('table')).not.toHaveAttribute('aria-busy')
    expect(screen.queryByText("Couldn't load shows")).toBeNull()
  })
})

const NOTHING: RecordView = {
  query: { search: '', filters: [], sort: [] },
  layout: { type: 'table' }
}
const searching = (text: string): RecordView => ({
  ...NOTHING,
  query: { ...NOTHING.query, search: text }
})

type Shown = RecordsInstance<TestShow>

/** Calls back with what each commit shows, so a frame's flash is caught. */
function EachCommit({ onCommit }: { onCommit: (text: string) => void }) {
  useLayoutEffect(() => {
    onCommit(document.querySelector('[data-slot="records"]')!.textContent)
  })
  return null
}

function Parts({
  records,
  onCommit = () => {},
  controls,
  ...options
}: Omit<ShowRecordsProps, 'children' | 'layouts'> & {
  layouts?: readonly AnyRecordLayout[]
  records?: (records: Shown) => void
  onCommit?: (text: string) => void
  controls?: (records: Shown) => ReactNode
}) {
  return (
    <ShowRecords
      data={SHOWS}
      getRowId={(row) => row.id}
      recordName={{ one: 'show', other: 'shows' }}
      layouts={[tableLayout(columns)]}
      caption='Shows'
      searchFirst
      {...options}
    >
      {(instance) => {
        records?.(instance)
        return (
          <>
            {controls?.(instance)}
            <Records.Content />
            <Records.Pagination />
            <EachCommit onCommit={onCommit} />
          </>
        )
      }}
    </ShowRecords>
  )
}

describe('Records that wait for a search, in every layout', () => {
  it.each([
    ['table', tableLayout(columns)],
    ['list', listLayout({ title: 'show' })],
    ['grid', gridLayout({ title: 'show' })],
    ['board', boardLayout({ title: 'show', groupBy: 'status' })],
    [
      'calendar',
      calendarLayout({
        dateField: 'starts',
        title: 'show',
        defaultMonth: '2026-01-01'
      })
    ]
  ] as [string, AnyRecordLayout][])('waits in a %s', async (type, layout) => {
    const view = (text: string): RecordView => ({
      ...searching(text),
      layout: {
        type,
        ...(type === 'board' && { groupBy: ['status'] }),
        ...(type === 'calendar' && { dateField: 'starts' })
      } as RecordView['layout']
    })
    const { rerender } = render(<Parts layouts={[layout]} view={view('')} />)
    expect(screen.getByText('Search for shows')).toBeVisible()
    expect(screen.queryByText(first!.show)).toBeNull()
    rerender(<Parts layouts={[layout]} view={view(first!.show)} />)
    expect((await screen.findAllByText(whole(first!.show)))[0]).toBeVisible()
    expect(screen.queryByText('Search for shows')).toBeNull()
  })
})

describe('Records that wait for a search in Select mode', () => {
  it('offers Done, with no Select all until there are records', async () => {
    const shows = (view: RecordView) => (
      <Parts
        selectable
        layouts={[gridLayout({ title: 'show' })]}
        view={view}
        controls={() => <Records.Select />}
      />
    )
    const { rerender } = render(shows(NOTHING))
    await userEvent.click(screen.getByRole('button', { name: 'Select' }))
    expect(screen.getByRole('button', { name: 'Done' })).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Select all' })).toBeNull()
    rerender(shows(searching('Ocean')))
    expect(
      await screen.findByRole('button', { name: 'Select all' })
    ).toBeVisible()
  })
})

describe('Records going back to waiting', () => {
  it('runs nothing from a menu left open', async () => {
    const onAction = vi.fn()
    const actions = ['Export', 'Email'].map((label) => ({ label, onAction }))
    const { rerender } = render(
      <Shows searchFirst view={searching('Ocean')} actions={actions} />
    )
    await userEvent.click(screen.getByRole('button', { name: 'More actions' }))
    const item = await screen.findByRole('menuitem', { name: 'Email' })
    rerender(<Shows searchFirst view={NOTHING} actions={actions} />)
    await userEvent.click(item)
    expect(onAction).not.toHaveBeenCalled()
  })

  it('keeps focus in the table when the button that cleared the search goes', async () => {
    render(<Shows searchFirst defaultView={searching('zzzz')} />)
    await userEvent.click(
      screen.getByRole('button', { name: 'Clear search and filters' })
    )
    expect(await screen.findByText('Search for shows')).toBeVisible()
    expect(document.activeElement).toHaveAttribute(
      'data-slot',
      'record-table-scroller'
    )
  })

  it('drops a confirm for the matches it no longer shows', async () => {
    const onAction = vi.fn()
    const actions = [
      { label: 'Delete', intent: 'danger' as const, onAction }
    ] satisfies RecordTableProps<TestShow>['actions']
    const { rerender } = render(
      <Shows searchFirst view={searching('Ocean')} actions={actions} />
    )
    await userEvent.click(screen.getByRole('button', { name: 'Delete' }))
    expect(
      await screen.findByRole('alertdialog', { name: /Delete 5 shows/ })
    ).toBeVisible()
    rerender(<Shows searchFirst view={NOTHING} actions={actions} />)
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    rerender(<Shows searchFirst view={searching('Alex')} actions={actions} />)
    expect(await screen.findByText(whole('Alex Lahey 1'))).toBeVisible()
    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect(onAction).not.toHaveBeenCalled()
  })

  it('selects nothing as every match', () => {
    const onSelectionChange = vi.fn()
    render(
      <Parts
        selectable
        onSelectionChange={onSelectionChange}
        controls={(records) => (
          <button onClick={records.selectAllMatching}>Everyone</button>
        )}
      />
    )
    act(() => screen.getByRole('button', { name: 'Everyone' }).click())
    expect(onSelectionChange).not.toHaveBeenCalled()
  })

  it('counts exactly none, whatever the server counted to', () => {
    let shown: Shown | undefined
    render(
      <Parts
        rowCount={10_000}
        rowCountExact={false}
        records={(records) => {
          shown = records
        }}
      />
    )
    expect(shown).toMatchObject({
      idle: true,
      resultCount: 0,
      resultCountExact: true,
      rows: [],
      matchingRows: []
    })
  })

  it('keeps the selected records a new scope holds', () => {
    const scope = (city: string): RecordFilter[] => [
      { field: 'city', operator: 'is', values: [city] }
    ]
    let selection: Shown['selection'] | undefined
    const shows = (city: string) => (
      <Parts
        selectable
        scope={scope(city)}
        // show-0 is in Brisbane and show-1 in Melbourne.
        defaultSelection={{ ids: ['show-0', 'show-1'] }}
        records={(records) => {
          selection = records.selection
        }}
      />
    )
    const { rerender } = render(shows('Perth'))
    rerender(shows('Brisbane'))
    expect(selection).toEqual({ ids: ['show-0'] })
  })
})

describe('Records coming out of waiting', () => {
  it('goes from the selected records to the search without waiting', async () => {
    const commits: string[] = []
    render(
      <Parts
        selectable
        defaultView={searching('Ocean')}
        defaultSelection={{ ids: ['show-1'] }}
        onCommit={(text) => commits.push(text)}
        controls={(records) => (
          <button
            onClick={() => records.setShowSelected(!records.showSelected)}
          >
            Toggle
          </button>
        )}
      />
    )
    const toggle = screen.getByRole('button', { name: 'Toggle' })
    await userEvent.click(toggle)
    expect(await screen.findByText('Ball Park Music 1')).toBeVisible()
    commits.length = 0
    await userEvent.click(toggle)
    expect(await screen.findByText(whole('Ocean Alley 1'))).toBeVisible()
    expect(commits.join()).not.toContain('Search for shows')
  })

  it('holds back the last search’s rows until the server answers', async () => {
    const commits: string[] = []
    let answer = () => {}
    /** Fetches on each request, and keeps the last rows while it waits. */
    function Server({ view }: { view: RecordView }) {
      const [request, setRequest] = useState<RecordsRequest>()
      const [result, setResult] = useState<{
        rows: TestShow[]
        request?: RecordsRequest
      }>({ rows: [] })
      const wanted = request?.query.search ? request : undefined
      useEffect(() => {
        if (!wanted) return
        const { search } = wanted.query
        answer = () =>
          setResult({
            rows: SHOWS.filter(({ show }) => show.startsWith(search)),
            request: wanted
          })
      }, [wanted])
      return (
        <Parts
          view={view}
          data={result.rows}
          rowCount={result.rows.length}
          totals={{ label: `Total for ${result.rows.length}`, values: {} }}
          loading={wanted !== undefined && result.request !== wanted}
          onRequestChange={setRequest}
          onCommit={(text) => commits.push(text)}
        />
      )
    }
    const { rerender } = render(<Server view={NOTHING} />)
    rerender(<Server view={searching('Ocean')} />)
    expect(commits.join()).not.toContain('No shows match')
    act(() => answer())
    expect(screen.getByText('Ocean Alley 1')).toBeVisible()
    rerender(<Server view={NOTHING} />)
    expect(screen.getByText('Search for shows')).toBeVisible()
    commits.length = 0
    rerender(<Server view={searching('Alex')} />)
    expect(commits.length).toBeGreaterThan(0)
    expect(commits.join()).not.toContain('Ocean Alley')
    expect(commits.join()).not.toContain('Total for')
    act(() => answer())
    expect(screen.getByText('Alex Lahey 1')).toBeVisible()
    expect(screen.queryByText('Ocean Alley 1')).toBeNull()
  })

  it('keeps a linked page while waiting, and until the server counts its search', () => {
    const onPositionChange = vi.fn()
    function Server({ view, page }: { view: RecordView; page: number }) {
      const [loading, setLoading] = useState(false)
      return (
        <Parts
          view={view}
          position={{ page, pageSize: 10 }}
          onPositionChange={onPositionChange}
          data={[]}
          rowCount={0}
          loading={loading}
          onRequestChange={({ query }) => setLoading(query.search !== '')}
        />
      )
    }
    const { rerender } = render(<Server view={NOTHING} page={2} />)
    expect(onPositionChange).not.toHaveBeenCalled()
    rerender(<Server view={searching('a')} page={2} />)
    expect(onPositionChange).not.toHaveBeenCalled()
  })

  it('shows no count from the last search while a range loads', async () => {
    const loadRange = vi.fn(async ({ query }: { query: { search: string } }) =>
      query.search === 'Ocean'
        ? { rows: SHOWS.slice(0, 1), rowCount: 1 }
        : new Promise<never>(() => {})
    )
    const shows = (view: RecordView) => (
      <Parts data={undefined} view={view} loadRange={loadRange} />
    )
    const { rerender } = render(shows(searching('Ocean')))
    expect(await screen.findByText('1 show')).toBeVisible()
    rerender(shows(NOTHING))
    expect(pagination()).toBeNull()
    rerender(shows(searching('Alex')))
    await waitFor(() => expect(loadRange).toHaveBeenCalledTimes(2))
    expect(pagination()).toBeNull()
  })
})
