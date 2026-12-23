import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import {
  type RecordFacets,
  type RecordFilter,
  type RecordSort,
  type RecordsRequest,
  recordFields,
  resolveRecordQuery
} from '@oztix/roadie-core/records'

import { Records, type RecordsField } from '.'
import { tableColumns, tableLayout } from '../RecordTable'
import { createFacetCounter } from './facets'
import { type UseRecordsOptions, useRecords } from './useRecords'

type Show = {
  id: string
  name: string
  city: string
  genres: string[]
  place: string
}
const field = recordFields<Show>()
const cities = ['Perth', 'Hobart', 'Darwin'].map((label) => ({
  value: label.toLowerCase(),
  label
}))
const fields: RecordsField[] = [
  field.text('name', { label: 'Show' }),
  field.option('city', { label: 'City', options: cities }),
  field.option('genres', { label: 'Genre', multiple: true }),
  field.location('place', {
    label: 'Place',
    options: [
      { value: 'wa', label: 'Western Australia', kind: 'state' },
      { value: 'freo', label: 'Fremantle', kind: 'suburb', parent: 'wa' },
      { value: 'tas', label: 'Tasmania', kind: 'state' }
    ]
  })
]
const shows: Show[] = [
  {
    id: '1',
    name: 'Kazoo Night',
    city: 'perth',
    genres: ['Jazz', 'Folk', 'Jazz'],
    place: 'freo'
  },
  {
    id: '2',
    name: 'Lampshade Disco',
    city: 'Perth',
    genres: ['Jazz'],
    place: 'wa'
  },
  {
    id: '3',
    name: 'Kazoo Matinee',
    city: 'hobart',
    genres: ['Folk'],
    place: 'tas'
  }
]
const is = (key: string, ...values: string[]): RecordFilter => ({
  field: key,
  operator: 'is',
  values
})

const column = tableColumns<Show>(fields)
const layouts = [tableLayout([column.field('name'), column.field('city')])]

function Shows({
  filters = [],
  ...options
}: Partial<UseRecordsOptions<Show>> & { filters?: RecordFilter[] }) {
  const records = useRecords<Show>({
    data: shows,
    fields,
    getRowId: (row) => row.id,
    defaultView: { query: { filters } },
    ...options
  })
  return (
    <Records.Root records={records} layouts={layouts} caption='Shows'>
      <Records.Search />
      <Records.Content />
    </Records.Root>
  )
}

const input = () => screen.getByRole('combobox', { name: 'Search and filter' })
const options = () =>
  screen
    .queryAllByRole('option')
    .map((each) => each.textContent!.replace(/Enter$/, ''))
const chips = () =>
  [...document.querySelectorAll('[data-slot=combobox-chip-label]')].map(
    (each) => each.textContent
  )

async function pick(name: string) {
  const user = userEvent.setup()
  await user.click(input())
  await user.click(await screen.findByRole('option', { name }))
  return user
}

describe('createFacetCounter', () => {
  const count = (key: string, filters: RecordFilter[], search = '') =>
    Object.fromEntries(
      createFacetCounter({
        rows: shows,
        fields,
        scope: [],
        query: resolveRecordQuery({ search: '', filters, sort: [] }, fields, {
          now: new Date(0),
          timeZone: 'UTC'
        })
      })(
        fields.find((each) => each.key === key)!,
        search
      )
    )

  it('leaves out the field’s own filters, and keeps the others', () => {
    const filters = [is('city', 'perth'), is('genres', 'Folk')]
    expect(count('city', filters)).toEqual({ perth: 1, hobart: 1 })
    expect(count('genres', filters)).toEqual({ jazz: 2, folk: 1 })
  })

  it('counts a record once for a value its list repeats', () => {
    expect(count('genres', [])).toEqual({ jazz: 2, folk: 2 })
  })

  it('counts a record towards every place its own is in', () => {
    expect(count('place', [])).toEqual({ freo: 1, wa: 2, tas: 1 })
  })

  it('counts what the search matches', () => {
    expect(count('city', [], 'kazoo')).toEqual({ perth: 1, hobart: 1 })
  })
})

describe('counts in the browser', () => {
  it('shows each value’s count, and leaves out one no record holds', async () => {
    render(<Shows />)
    await pick('City')
    await waitFor(() => expect(options()).toEqual(['Perth 2', 'Hobart 1']))
  })

  it('keeps a value a chip holds, though no record does', async () => {
    render(<Shows filters={[is('city', 'darwin')]} />)
    const user = userEvent.setup()
    await user.click(
      within(
        document.querySelector<HTMLElement>('[data-slot=combobox-chip]')!
      ).getByRole('button', { name: 'City is Darwin' })
    )
    await waitFor(() =>
      expect(options()).toEqual(['Perth 2', 'Hobart 1', 'Darwin 0'])
    )
    expect(chips()).toEqual(['City is Darwin'])
  })

  it('counts a filter typed text reads, whatever other words are typed', async () => {
    render(<Shows />)
    const user = userEvent.setup()
    await user.click(input())
    await user.keyboard('perth tonight')
    expect(
      await screen.findByRole('option', { name: 'City is Perth 2' })
    ).toBeVisible()
  })

  it('counts for a field picked by typing its name, once the name goes', async () => {
    render(<Shows />)
    const user = userEvent.setup()
    await user.click(input())
    await user.keyboard('city')
    await user.click(await screen.findByRole('option', { name: 'City' }))
    await waitFor(() => expect(options()).toEqual(['Perth 2', 'Hobart 1']))
  })

  it('counts a value once, not again for each key typed', async () => {
    let reads = 0
    const counted = shows.map(({ genres, ...show }) => ({
      ...show,
      get genres() {
        reads++
        return genres
      }
    }))
    render(<Shows data={counted} />)
    const user = userEvent.setup()
    await user.click(input())
    await user.keyboard('jaz')
    await screen.findByRole('option', { name: 'Genre is Jazz 2' })
    const before = reads
    await user.keyboard('z')
    await screen.findByRole('option', { name: 'Genre is Jazz 2' })
    expect(input()).toHaveValue('jazz')
    expect(reads).toBe(before)
  })

  it('shows no count beside a filter that leaves a value out', async () => {
    render(<Shows />)
    const user = userEvent.setup()
    await user.click(input())
    await user.keyboard('not darwin')
    expect(
      await screen.findByRole('option', { name: 'City is not Darwin' })
    ).toBeVisible()
  })

  it('never counts past the page’s scope', async () => {
    render(<Shows scope={[is('city', 'perth')]} />)
    await pick('Genre')
    await waitFor(() => expect(options()).toEqual(['Folk 1', 'Jazz 2']))
  })

  it('shows no counts, and every value, with facets off', async () => {
    render(<Shows facets={false} />)
    await pick('City')
    await waitFor(() =>
      expect(options()).toEqual(['Perth', 'Hobart', 'Darwin'])
    )
  })
})

describe('counts from a server', () => {
  const given: RecordFacets = {
    city: [
      { value: 'perth', count: 1204 },
      { value: 'hobart', count: 0 },
      { value: 'cairns', label: 'Cairns City', count: 3 },
      { value: 'broome' }
    ]
  }

  it('asks for the fields that list values, less those the scope filters', () => {
    const onRequestChange = vi.fn<(request: RecordsRequest) => void>()
    render(
      <Shows
        rowCount={3}
        scope={[is('place', 'wa')]}
        onRequestChange={onRequestChange}
      />
    )
    expect(onRequestChange.mock.lastCall![0].facets).toEqual(['city', 'genres'])
  })

  it('asks for none in the browser, or with facets off', () => {
    const onRequestChange = vi.fn<(request: RecordsRequest) => void>()
    render(<Shows onRequestChange={onRequestChange} />)
    render(
      <Shows rowCount={3} facets={false} onRequestChange={onRequestChange} />
    )
    expect(onRequestChange).toHaveBeenCalledTimes(2)
    for (const [request] of onRequestChange.mock.calls)
      expect(request).not.toHaveProperty('facets')
  })

  it('lists the field’s options, then the values given, by label, option, or value', async () => {
    render(<Shows rowCount={3} facets={given} />)
    await pick('City')
    await waitFor(() =>
      expect(options()).toEqual([
        'Perth 1,204',
        // Not counted, so it may match some.
        'Darwin',
        'Cairns City 3',
        'broome'
      ])
    )
  })

  it('keeps the last counts while a load leaves them out, and a chip’s name after', async () => {
    const { rerender } = render(
      <Shows rowCount={3} facets={given} filters={[is('city', 'cairns')]} />
    )
    expect(chips()).toEqual(['City is Cairns City'])
    rerender(<Shows rowCount={3} loading />)
    await pick('City')
    await waitFor(() => expect(options()).toContain('Perth 1,204'))
    rerender(
      <Shows rowCount={3} facets={{ city: [{ value: 'perth', count: 7 }] }} />
    )
    await waitFor(() => expect(options()).toContain('Perth 7'))
    expect(chips()).toContain('City is Cairns City')
  })

  it('drops the last counts when a new search’s answer has none, not another page’s or sort’s', async () => {
    const onRequestChange = vi.fn()
    const answer = (loading: boolean, options: object) => (
      <Shows
        rowCount={60}
        onRequestChange={onRequestChange}
        onViewChange={() => {}}
        onPositionChange={() => {}}
        loading={loading}
        {...options}
      />
    )
    const view = (search: string, sort: RecordSort[] = []) => ({
      id: 'all',
      name: 'All',
      layout: { type: 'table' as const },
      query: { search, filters: [], sort }
    })
    const shown = { view: view(''), position: { page: 0, pageSize: 20 } }
    const { rerender } = render(answer(false, { ...shown, facets: given }))

    const paged = { ...shown, position: { page: 1, pageSize: 20 } }
    rerender(answer(true, paged))
    rerender(answer(false, paged))
    await pick('City')
    await waitFor(() => expect(options()).toContain('Perth 1,204'))

    const sorted = {
      ...paged,
      view: view('', [{ field: 'name', direction: 'descending' }])
    }
    rerender(answer(true, sorted))
    rerender(answer(false, sorted))
    await waitFor(() => expect(options()).toContain('Perth 1,204'))

    const searched = { ...shown, view: view('kazoo') }
    rerender(answer(false, searched))
    rerender(answer(true, searched))
    expect(options()).toContain('Perth 1,204')
    rerender(answer(false, { ...searched, error: true }))
    expect(options()).toContain('Perth 1,204')
    rerender(answer(true, searched))
    rerender(answer(false, searched))
    await waitFor(() =>
      expect(options()).toEqual(['Perth', 'Hobart', 'Darwin'])
    )
  })

  it('drops the last counts when another entity’s answer has none', async () => {
    const answer = (entity: string, loading: boolean, options: object = {}) => (
      <Shows
        rowCount={3}
        view={{
          id: entity,
          name: entity,
          entity,
          layout: { type: 'table' },
          query: { search: '', filters: [], sort: [] }
        }}
        onViewChange={() => {}}
        loading={loading}
        {...options}
      />
    )
    const { rerender } = render(answer('shows', false, { facets: given }))
    await pick('City')
    await waitFor(() => expect(options()).toContain('Perth 1,204'))
    rerender(answer('gigs', true))
    rerender(answer('gigs', false))
    await waitFor(() =>
      expect(options()).toEqual(['Perth', 'Hobart', 'Darwin'])
    )
  })

  it('drops a range’s counts when a new search’s range has none, not a new sort’s', async () => {
    const loadRange = vi.fn(async () => ({
      rows: shows,
      rowCount: 3,
      ...(loadRange.mock.calls.length === 1 && { facets: given })
    }))
    const table = (search: string, sort: RecordSort[] = []) => (
      <Shows
        loadRange={loadRange}
        view={{
          id: 'all',
          name: 'All',
          layout: { type: 'table' },
          query: { search, filters: [], sort }
        }}
        onViewChange={() => {}}
      />
    )
    const { rerender } = render(table(''))
    await pick('City')
    await waitFor(() => expect(options()).toContain('Perth 1,204'))
    rerender(table('', [{ field: 'name', direction: 'descending' }]))
    await waitFor(() => expect(loadRange).toHaveBeenCalledTimes(2))
    await act(async () => {})
    expect(options()).toContain('Perth 1,204')
    rerender(table('kazoo', [{ field: 'name', direction: 'descending' }]))
    await waitFor(() => expect(loadRange).toHaveBeenCalledTimes(3))
    await waitFor(() =>
      expect(options()).toEqual(['Perth', 'Hobart', 'Darwin'])
    )
  })

  it('takes them from a range, and keeps them when a later range has none', async () => {
    const loadRange = vi.fn(async ({ start }: { start: number }) => ({
      rows: shows.map((show) => ({ ...show, id: `${start}-${show.id}` })),
      rowCount: 6,
      ...(start === 0 && { facets: given })
    }))
    render(<Shows loadRange={loadRange} defaultPosition={{ pageSize: 3 }} />)
    await waitFor(() =>
      expect(loadRange).toHaveBeenCalledWith(
        expect.objectContaining({ facets: ['city', 'genres', 'place'] })
      )
    )
    await waitFor(() =>
      expect(screen.getAllByText('Kazoo Night')).toHaveLength(2)
    )
    expect(loadRange).toHaveBeenLastCalledWith(
      expect.objectContaining({ start: 3 })
    )
    await pick('City')
    await waitFor(() => expect(options()).toContain('Cairns City 3'))
  })

  it('searches past the values given with loadOptions, showing its counts', async () => {
    const loadOptions = vi.fn(async (text: string) =>
      [
        { value: 'perth', label: 'Perth', count: 1204 },
        { value: 'perisher', label: 'Perisher', count: 2 }
      ].filter(({ label }) => label.toLowerCase().includes(text))
    )
    const searched = fields.map((each) =>
      each.key === 'city' ? { ...each, options: undefined, loadOptions } : each
    )
    render(
      <Shows
        rowCount={3}
        fields={searched}
        facets={{ city: [{ value: 'perth', label: 'Perth', count: 1204 }] }}
      />
    )
    const user = await pick('City')
    await waitFor(() => expect(options()).toEqual(['Perth 1,204']))
    expect(loadOptions).not.toHaveBeenCalled()
    await user.keyboard('per')
    await waitFor(() =>
      expect(options()).toEqual(['Perth 1,204', 'Perisher 2'])
    )
  })

  it('looks up the names of values given with no label', async () => {
    const resolveLabels = vi.fn(async (values: readonly string[]) =>
      values.map((value) => ({ value, label: `City ${value}` }))
    )
    const searched = fields.map((each) =>
      each.key === 'city'
        ? { ...each, options: undefined, resolveLabels }
        : each
    )
    render(
      <Shows
        data={[]}
        rowCount={0}
        fields={searched}
        facets={{ city: [{ value: 'c-91', count: 12 }] }}
      />
    )
    await pick('City')
    await waitFor(() => expect(options()).toEqual(['City c-91 12']))
    expect(resolveLabels).toHaveBeenCalledOnce()
  })

  it('shows no counts from loadOptions with facets off', async () => {
    const loadOptions = async () => [
      { value: 'perth', label: 'Perth', count: 1204 },
      { value: 'hobart', label: 'Hobart', count: 0 }
    ]
    render(
      <Shows
        rowCount={3}
        facets={false}
        fields={fields.map((each) =>
          each.key === 'city'
            ? { ...each, options: undefined, loadOptions }
            : each
        )}
      />
    )
    await pick('City')
    await waitFor(() => expect(options()).toEqual(['Perth', 'Hobart']))
  })

  it('names a value in the open list once its lookup answers', async () => {
    let answer = (_: { value: string; label: string }[]) => {}
    const resolveLabels = () =>
      new Promise<{ value: string; label: string }[]>((resolve) => {
        answer = resolve
      })
    const searched = fields.map((each) =>
      each.key === 'city'
        ? { ...each, options: undefined, resolveLabels }
        : each
    )
    render(
      <Shows
        data={[]}
        rowCount={0}
        fields={searched}
        facets={{ city: [{ value: 'c-91', count: 12 }] }}
      />
    )
    await pick('City')
    await waitFor(() => expect(options()).toEqual(['Loading 12']))
    answer([{ value: 'c-91', label: 'Cairns City' }])
    await waitFor(() => expect(options()).toEqual(['Cairns City 12']))
  })

  it('asks for no name the field’s options give', async () => {
    const resolveLabels = vi.fn(async (values: readonly string[]) =>
      values.map((value) => ({ value, label: `City ${value}` }))
    )
    render(
      <Shows
        data={[]}
        rowCount={0}
        fields={fields.map((each) =>
          each.key === 'city' ? { ...each, resolveLabels } : each
        )}
        facets={{
          city: [
            { value: 'perth', count: 2 },
            { value: 'c-91', count: 12 }
          ]
        }}
      />
    )
    await pick('City')
    await waitFor(() => expect(options()).toContain('City c-91 12'))
    expect(options()).toContain('Perth 2')
    expect(resolveLabels.mock.calls.map(([values]) => values)).toEqual([
      ['c-91']
    ])
  })

  it('takes counts beside a field keyed like an object’s own method', async () => {
    render(
      <Shows
        rowCount={3}
        facets={given}
        fields={[
          ...fields,
          { key: 'constructor', label: 'Constructor', type: 'option' }
        ]}
      />
    )
    await pick('City')
    await waitFor(() => expect(options()).toContain('Perth 1,204'))
  })
})
