import { act, render, screen, waitFor } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { RecordTable, tableColumns } from '../RecordTable'
import type { RecordTableProps } from '../RecordTable'
import { type TestShow, showFields, testShows } from './testUtils'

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

describe('Records with a custom empty state', () => {
  it('shows it when there are no records yet', () => {
    render(<Shows data={[]} empty={<button>Add your first show</button>} />)
    expect(
      screen.getByRole('button', { name: 'Add your first show' })
    ).toBeVisible()
    expect(screen.queryByText('No shows yet')).toBeNull()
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
    expect(await screen.findByText(first!.show)).toBeVisible()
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
