import { StrictMode } from 'react'

import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { flushSync } from 'react-dom'
import { renderToString } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  type RecordFilter,
  type RecordOption,
  type RecordView,
  recordFields
} from '@oztix/roadie-core/records'

import { Records, type RecordsField, useRecords } from '.'
import { boardLayout } from '../RecordBoard'
import { RecordCalendar } from '../RecordCalendar'
import { gridLayout } from '../RecordGrid'
import { tableColumns, tableLayout } from '../RecordTable'

type Settlement = { id: string; ref: string; event: string | null }
const events: RecordOption[] = [
  { value: 'e1', label: 'Ochre Kite Weekender' },
  { value: 'e2', label: 'Lampshade Disco' },
  { value: 'e3', label: 'Ochre Teapot Night' }
]
const settlements: Settlement[] = [
  { id: '1', ref: 'S-1', event: 'e1' },
  { id: '2', ref: 'S-2', event: 'e2' },
  { id: '3', ref: 'S-3', event: 'e1' },
  { id: '4', ref: 'S-4', event: null }
]
const matching = (text: string) =>
  events.filter(({ label }) => label.toLowerCase().includes(text.toLowerCase()))
const named = (values: readonly string[]) =>
  events.filter(({ value }) => values.includes(value))

const field = recordFields<Settlement>()
const lookup = (loaders: Partial<RecordsField>): RecordsField[] => [
  field.text('ref', { label: 'Ref' }),
  { ...field.option('event', { label: 'Event' }), ...loaders }
]

function setup(
  loaders: Partial<RecordsField>,
  {
    filters = [],
    scope,
    strict = false,
    data = settlements
  }: {
    filters?: RecordFilter[]
    scope?: RecordFilter[]
    strict?: boolean
    data?: Settlement[]
  } = {}
) {
  const fields = lookup(loaders)
  const column = tableColumns<Settlement>(fields)
  const layouts = [tableLayout([column.field('ref'), column.field('event')])]
  const onViewChange = vi.fn()
  function Settlements() {
    const records = useRecords({
      data,
      fields,
      getRowId: (row) => row.id,
      scope,
      defaultView: { query: { filters } },
      // The events found needn't be in these few rows.
      facets: false,
      onViewChange
    })
    return (
      <Records.Root records={records} layouts={layouts} caption='Settlements'>
        <Records.Search />
        <Records.Content />
      </Records.Root>
    )
  }
  const ui = strict ? (
    <StrictMode>
      <Settlements />
    </StrictMode>
  ) : (
    <Settlements />
  )
  const lastFilters = () =>
    (onViewChange.mock.lastCall![0] as RecordView).query.filters
  return { ui, user: userEvent.setup(), lastFilters }
}

const input = () => screen.getByRole('combobox', { name: 'Search and filter' })
const chip = () => document.querySelector('[data-slot=combobox-chip]')!
const option = (name: string | RegExp) => screen.findByRole('option', { name })
const optionNames = () =>
  [...document.querySelectorAll('[data-slot=query-field-option-label]')].map(
    (each) => each.textContent
  )
const isOchre: RecordFilter = {
  field: 'event',
  operator: 'is',
  values: ['e1']
}

afterEach(() => vi.useRealTimers())

describe('Records looked-up labels', () => {
  it.each([false, true])(
    'names every id shown in one call, with StrictMode %s',
    async (strict) => {
      const resolveLabels = vi.fn(async (ids: readonly string[]) => named(ids))
      render(setup({ resolveLabels }, { filters: [isOchre], strict }).ui)
      expect(chip()).toHaveAttribute('aria-busy', 'true')
      expect(chip()).toHaveTextContent('Event is Loading')

      await waitFor(() =>
        expect(chip()).toHaveTextContent('Event is Ochre Kite Weekender')
      )
      expect(chip()).not.toHaveAttribute('aria-busy')
      expect(
        screen.getAllByRole('cell', { name: 'Ochre Kite Weekender' })
      ).toHaveLength(2)
      expect(resolveLabels.mock.lastCall?.[0]).toEqual(['e1'])
      expect(resolveLabels).toHaveBeenCalledTimes(1)
    }
  )

  it('asks for a page’s ids together, and leaves an empty value alone', async () => {
    const resolveLabels = vi.fn(async (ids: readonly string[]) => named(ids))
    render(setup({ resolveLabels }).ui)
    await screen.findByRole('cell', { name: 'Lampshade Disco' })
    expect(resolveLabels).toHaveBeenCalledTimes(1)
    expect(resolveLabels.mock.calls[0]![0]).toEqual(['e1', 'e2'])
    expect(screen.getByRole('cell', { name: 'Not available' })).toBeVisible()
  })

  it('names the ids of chips and the empty state when no row holds them', async () => {
    const resolveLabels = vi.fn(async (ids: readonly string[]) => named(ids))
    const scope: RecordFilter[] = [
      { field: 'event', operator: 'is-not', values: ['e2'] }
    ]
    const isTeapot: RecordFilter = {
      field: 'event',
      operator: 'is',
      values: ['e3']
    }
    render(setup({ resolveLabels }, { filters: [isTeapot], scope }).ui)
    await waitFor(() =>
      expect(
        [...document.querySelectorAll('[data-slot=combobox-chip]')].map(
          (each) => each.textContent
        )
      ).toEqual([
        expect.stringContaining('Event is not Lampshade Disco'),
        expect.stringContaining('Event is Ochre Teapot Night')
      ])
    )
    expect(
      screen.getByText(/^Nothing matches Event is Ochre Teapot Night/)
    ).toBeVisible()
    expect(resolveLabels).toHaveBeenCalledTimes(1)
  })

  it.each([
    ['fails', () => Promise.reject(new Error('Down'))],
    [
      'throws',
      () => {
        throw new Error('Down')
      }
    ],
    ['leaves the id out', () => []]
  ])(
    'reads as the id, still removable, when the call %s',
    async (_, resolveLabels) => {
      const { ui, user, lastFilters } = setup(
        { resolveLabels },
        { filters: [isOchre] }
      )
      render(ui)
      await waitFor(() => expect(chip()).toHaveTextContent('Event is e1'))
      expect(chip()).not.toHaveAttribute('aria-busy')
      await user.click(
        screen.getByRole('button', { name: 'Remove Event is e1' })
      )
      expect(lastFilters()).toEqual([])
    }
  )

  it('keeps a resolver’s labels for the session', async () => {
    const resolveLabels = vi.fn(async (ids: readonly string[]) => named(ids))
    const first = render(setup({ resolveLabels }).ui)
    await screen.findByRole('cell', { name: 'Lampshade Disco' })
    first.unmount()
    render(setup({ resolveLabels }, { filters: [isOchre] }).ui)
    expect(chip()).toHaveTextContent('Event is Ochre Kite Weekender')
    expect(resolveLabels).toHaveBeenCalledTimes(1)
  })

  it('takes a name another list finds as this one asks for it', async () => {
    let answer = () => {}
    const resolveLabels = vi.fn(
      (ids: readonly string[]) =>
        new Promise<RecordOption[]>((resolve) => {
          answer = () => resolve(named(ids))
        })
    )
    render(setup({ resolveLabels }).ui)
    await waitFor(() => expect(resolveLabels).toHaveBeenCalledTimes(1))
    const second = document.body.appendChild(document.createElement('div'))
    await act(async () => {
      flushSync(() =>
        render(setup({ resolveLabels }, { filters: [isOchre] }).ui, {
          container: second
        })
      )
      answer()
    })
    await waitFor(() =>
      expect(within(second).queryByText('Loading')).toBeNull()
    )
    expect(chip()).toHaveTextContent('Event is Ochre Kite Weekender')
  })

  it.each(['table', 'grid'] as const)(
    'names a %s’s records by their looked-up title',
    async (type) => {
      const fields = lookup({ resolveLabels: async (ids) => named(ids) })
      const column = tableColumns<Settlement>(fields)
      const layouts = [
        type === 'table'
          ? tableLayout([
              column.field('event', { narrow: 'title' }),
              column.field('ref')
            ])
          : gridLayout({ title: 'event' })
      ]
      function Settlements() {
        const records = useRecords({
          data: settlements.slice(0, 2),
          fields,
          getRowId: (row) => row.id,
          selectable: 'always'
        })
        return (
          <Records.Root records={records} layouts={layouts}>
            <Records.Content />
          </Records.Root>
        )
      }
      render(<Settlements />)
      expect(
        await screen.findByRole('checkbox', { name: 'Select Lampshade Disco' })
      ).toBeInTheDocument()
    }
  )

  it('names a board card’s handle by its looked-up title', async () => {
    const fields = [
      ...lookup({ resolveLabels: async (ids) => named(ids) }),
      field.option('id', {
        label: 'Stage',
        options: [{ value: '2', label: 'Draft' }]
      })
    ]
    const layouts = [
      boardLayout({ groupBy: 'id', title: 'event', onMove: () => {} })
    ]
    function Settlements() {
      const records = useRecords({
        data: [settlements[1]!],
        fields,
        getRowId: (row) => row.id
      })
      return (
        <Records.Root records={records} layouts={layouts}>
          <Records.Content />
        </Records.Root>
      )
    }
    render(<Settlements />)
    expect(
      await screen.findByRole('button', { name: /Lampshade Disco/ })
    ).toBeInTheDocument()
  })

  it('names a calendar’s records', async () => {
    const fields = [
      field.date('starts' as 'ref', { label: 'Starts', moment: 'date' }),
      ...lookup({ resolveLabels: async (ids) => named(ids) })
    ]
    render(
      <RecordCalendar
        caption='Settlements'
        data={[{ ...settlements[1]!, starts: '2026-02-03' }]}
        fields={fields}
        getRowId={(row) => row.id}
        now={new Date('2026-02-10T00:00:00Z')}
        calendar={{ dateField: 'starts', title: 'event' }}
      />
    )
    await waitFor(() =>
      expect(
        document.querySelector('[data-slot=record-calendar-chip]')
      ).toHaveTextContent('Lampshade Disco')
    )
  })

  it.each([
    ['is', ['Event is Lampshade Disco']],
    ['is-not', []]
  ] as const)(
    'offers a value found for typed text only where the field takes is: %s',
    async (operator, found) => {
      vi.useFakeTimers({ shouldAdvanceTime: true })
      const loadOptions = vi.fn(async (text: string) => matching(text))
      const { ui } = setup({ loadOptions, operators: [operator] })
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
      render(ui)
      await user.click(input())
      await user.keyboard('lampshade')
      await act(() => vi.advanceTimersByTimeAsync(1000))
      expect(optionNames().slice(1)).toEqual(found)
    }
  )

  it('aborts its calls as the list goes', async () => {
    const signals: AbortSignal[] = []
    const { unmount } = render(
      setup({
        resolveLabels: (_, { signal }) => {
          signals.push(signal)
          return new Promise(() => {})
        }
      }).ui
    )
    await waitFor(() => expect(signals).toHaveLength(1))
    expect(signals[0]!.aborted).toBe(false)
    unmount()
    expect(signals[0]!.aborted).toBe(true)
  })

  it('says it’s loading from the server', () => {
    const html = renderToString(
      setup({ resolveLabels: named }, { filters: [isOchre] }).ui
    )
    expect(html).toContain('Event is Loading')
    expect(html).not.toContain('>e1<')
  })
})

describe('Records.Search looked-up options', () => {
  it('shows what text reads at once, then the field’s matches after a pause', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const user = userEvent.setup({
      advanceTimers: vi.advanceTimersByTime,
      delay: null
    })
    const loadOptions = vi.fn(async (text: string) => matching(text))
    const { ui, lastFilters } = setup({ loadOptions, resolveLabels: named })
    render(ui)
    await act(() => vi.runAllTimersAsync())
    await user.click(input())
    await user.keyboard('oc')
    await act(() => vi.advanceTimersByTimeAsync(1000))
    expect(loadOptions).not.toHaveBeenCalled()

    await user.keyboard('h')
    await act(() => vi.advanceTimersByTimeAsync(150))
    expect(loadOptions).not.toHaveBeenCalled()
    expect(optionNames()).toEqual([expect.stringContaining('och')])
    await act(() => vi.advanceTimersByTimeAsync(100))
    expect(loadOptions).toHaveBeenCalledTimes(1)
    expect(loadOptions.mock.calls[0]![0]).toBe('och')
    expect(optionNames()).toEqual([
      expect.stringContaining('och'),
      'Event is Ochre Kite Weekender',
      'Event is Ochre Teapot Night'
    ])

    await user.click(screen.getByRole('option', { name: /Teapot/ }))
    expect(lastFilters()).toEqual([
      { field: 'event', operator: 'is', values: ['e3'] }
    ])
    expect(chip()).toHaveTextContent('Event is Ochre Teapot Night')
  })

  it('drops an earlier search, however late it answers', async () => {
    const answers = new Map<string, (options: RecordOption[]) => void>()
    const signals = new Map<string, AbortSignal>()
    const { ui, user } = setup({
      resolveLabels: named,
      loadOptions: (text, { signal }) => {
        signals.set(text, signal)
        return new Promise((resolve) => answers.set(text, resolve))
      }
    })
    render(ui)
    await user.click(input())
    await user.keyboard('ochre')
    await waitFor(() => expect(answers.has('ochre')).toBe(true))
    await user.clear(input())
    await user.keyboard('lamp')
    await waitFor(() => expect(answers.has('lamp')).toBe(true))
    expect(signals.get('ochre')!.aborted).toBe(true)
    answers.get('lamp')!(matching('lamp'))
    await option('Event is Lampshade Disco')
    await act(async () => answers.get('ochre')!(matching('ochre')))
    expect(optionNames()).not.toContain('Event is Ochre Teapot Night')
  })

  it.each([
    ['event:och', 'och'],
    ['event och', 'och'],
    ['Event is o', 'o']
  ])(
    'reads "%s" as a search of the field, never as an id',
    async (typed, asked) => {
      const loadOptions = vi.fn(async (text: string) => matching(text))
      const { ui, user } = setup({ loadOptions, resolveLabels: named })
      render(ui)
      await user.click(input())
      await user.keyboard(typed)
      await option('Event is Ochre Teapot Night')
      expect(loadOptions.mock.lastCall?.[0]).toBe(asked)
      expect(optionNames()).not.toContain(`Event is ${asked}`)
    }
  )

  it('aborts a search as the list goes', async () => {
    const signals: AbortSignal[] = []
    const { ui, user } = setup({
      loadOptions: (_, { signal }) => {
        signals.push(signal)
        return new Promise(() => {})
      }
    })
    const { unmount } = render(ui)
    await user.click(input())
    await user.keyboard('och')
    await waitFor(() => expect(signals).toHaveLength(1))
    unmount()
    expect(signals[0]!.aborted).toBe(true)
  })

  it('searches a place by the words its chip reads', async () => {
    const loadOptions = vi.fn(async (text: string) => matching(text))
    const { ui, user } = setup({ type: 'location', loadOptions })
    render(ui)
    await user.click(input())
    await user.keyboard('Event is in och')
    await option('Event is in Ochre Teapot Night')
    expect(loadOptions.mock.lastCall?.[0]).toBe('och')
  })

  it('offers values in the field’s step, ticks those held, and says when none load', async () => {
    let down = false
    const { ui, user, lastFilters } = setup(
      {
        resolveLabels: named,
        loadOptions: async (text) => {
          if (down) throw new Error('Down')
          return text ? matching(text) : events.slice(1)
        }
      },
      { filters: [isOchre] }
    )
    render(ui)
    await waitFor(() => expect(chip()).toHaveTextContent('Ochre Kite'))
    await user.click(
      screen.getByRole('button', { name: 'Event is Ochre Kite Weekender' })
    )
    // The held one last, as the first options don't list it.
    await waitFor(() =>
      expect(optionNames()).toEqual([
        'Lampshade Disco',
        'Ochre Teapot Night',
        'Ochre Kite Weekender'
      ])
    )
    expect(screen.getByRole('option', { selected: true })).toHaveTextContent(
      'Ochre Kite Weekender'
    )
    await user.keyboard('teapot')
    await waitFor(() => expect(optionNames()).toEqual(['Ochre Teapot Night']))
    await user.keyboard('{Enter}')
    expect(lastFilters()).toEqual([
      { field: 'event', operator: 'is', values: ['e1', 'e3'] }
    ])

    down = true
    await user.keyboard('zzz')
    await waitFor(() => expect(optionNames()).toEqual([]))
  })
})
