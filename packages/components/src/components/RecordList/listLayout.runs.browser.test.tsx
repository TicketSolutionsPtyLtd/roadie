import { act, cleanup, render, screen, within } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi
} from 'vitest'

import {
  loadBrandFont,
  useStylesheet
} from '@oztix/roadie-browser-testing/stylesheet'
import type {
  RecordsRangeRequest,
  RecordsRequest
} from '@oztix/roadie-core/records'

import { listLayout } from '.'
import roadieCss from '../../../vitest.browser.css?inline'
import { Records, type RecordsRangeResult } from '../Records'
import {
  ShowRecords,
  type ShowRecordsProps,
  type TestShow,
  groupedShowFields,
  showFields,
  testShows
} from '../Records/testUtils'

let removeStylesheet = () => {}
beforeAll(async () => {
  removeStylesheet = useStylesheet(roadieCss)
  await loadBrandFont()
})
afterAll(() => removeStylesheet())
afterEach(cleanup)

const byStatus = { layout: { type: 'list' as const, groupBy: ['status'] } }

// The server's own order for a status, which isn't the options' order.
const show = (index: number, status: string | null, city = 'Perth') => ({
  ...testShows(1)[0]!,
  id: `show-${index}`,
  show: `Show ${index}`,
  city,
  status: status as string
})
const statusAt = (index: number) => (index < 60 ? 'sold_out' : 'on_sale')
const sorted = Array.from({ length: 600 }, (_, index) =>
  show(index, statusAt(index))
)

function List({
  maxHeight,
  ...props
}: Partial<ShowRecordsProps> & { maxHeight?: string }) {
  return (
    <ShowRecords
      fields={showFields}
      layouts={[listLayout<TestShow>({ title: 'show', description: 'city' })]}
      defaultView={byStatus}
      caption='Shows'
      {...props}
    >
      <Records.Content maxHeight={maxHeight} />
    </ShowRecords>
  )
}

const range = async ({
  start,
  end
}: RecordsRangeRequest): Promise<RecordsRangeResult<TestShow>> => ({
  rows: sorted.slice(start, end),
  rowCount: sorted.length
})

const rows = () => [
  ...document.querySelectorAll<HTMLElement>(
    '[data-slot="record-table-list-row"]'
  )
]
const nameOf = (row: HTMLElement) =>
  row.querySelector('[data-slot="list-item-title"]')?.textContent ??
  /Show \d+/.exec(row.textContent)?.[0]
/** Each title with the record it sits above. */
const titles = () =>
  rows().flatMap((row) =>
    within(row)
      .queryAllByRole('heading')
      .map((title) => [title.tagName, title.textContent, nameOf(row)])
  )

describe('a server list grouped as sorted runs', { timeout: 30_000 }, () => {
  it('sorts its request by the group fields first, keeping the view’s own sort', async () => {
    const onRequestChange = vi.fn<(request: RecordsRequest) => void>()
    render(
      <List
        data={sorted.slice(0, 5)}
        fields={groupedShowFields}
        rowCount={600}
        defaultView={{
          layout: { type: 'list', groupBy: ['status', 'city'] },
          query: {
            sort: [
              { field: 'show', direction: 'ascending' },
              { field: 'city', direction: 'descending' }
            ]
          }
        }}
        onRequestChange={onRequestChange}
      />
    )
    await expect.poll(() => onRequestChange.mock.calls.length).toBe(1)
    expect(onRequestChange.mock.lastCall![0].query.sort).toEqual([
      { field: 'status', direction: 'ascending' },
      { field: 'city', direction: 'descending' },
      { field: 'show', direction: 'ascending' }
    ])
  })

  it('leaves the request’s sort alone for a table’s view', async () => {
    const onRequestChange = vi.fn<(request: RecordsRequest) => void>()
    render(
      <List
        data={sorted.slice(0, 5)}
        rowCount={600}
        defaultView={{ layout: { type: 'table', groupBy: ['status'] } }}
        onRequestChange={onRequestChange}
      />
    )
    await expect.poll(() => onRequestChange.mock.calls.length).toBe(1)
    expect(onRequestChange.mock.lastCall![0].query.sort).toEqual([])
  })

  it('titles each change of value in the server’s order, with no count and nothing to collapse', () => {
    render(
      <List
        data={[
          show(1, 'sold_out'),
          show(2, 'sold_out'),
          show(3, 'on_sale'),
          show(4, null)
        ]}
        rowCount={40}
      />
    )
    expect(titles()).toEqual([
      ['H2', 'Sold out', 'Show 1'],
      ['H2', 'On sale', 'Show 3'],
      ['H2', 'No status', 'Show 4']
    ])
    expect(document.querySelector('summary')).toBeNull()
  })

  it('titles the inner group again under a new outer one', () => {
    render(
      <List
        fields={groupedShowFields}
        defaultView={{ layout: { type: 'list', groupBy: ['status', 'city'] } }}
        data={[
          show(1, 'sold_out', 'Hobart'),
          show(2, 'sold_out', 'Perth'),
          show(3, 'on_sale', 'Perth')
        ]}
        rowCount={40}
      />
    )
    expect(titles()).toEqual([
      ['H2', 'Sold out', 'Show 1'],
      ['H3', 'Hobart', 'Show 1'],
      ['H3', 'Perth', 'Show 2'],
      ['H2', 'On sale', 'Show 3'],
      ['H3', 'Perth', 'Show 3']
    ])
  })

  it('keeps the server’s order when its only group field can’t sort, and offers no Group by', async () => {
    const user = userEvent.setup()
    render(
      <ShowRecords
        fields={showFields.map((field) =>
          field.key === 'status' ? { ...field, sortable: false } : field
        )}
        layouts={[
          listLayout<TestShow>({
            title: 'show',
            description: 'city'
          })
        ]}
        defaultView={{ layout: { type: 'list', groupBy: ['status'] } }}
        caption='Shows'
        data={[show(1, 'sold_out'), show(2, 'on_sale')]}
        rowCount={40}
      >
        <Records.Header />
        <Records.Content />
      </ShowRecords>
    )
    expect(rows().map(nameOf)).toEqual(['Show 1', 'Show 2'])
    expect(screen.queryAllByRole('heading')).toEqual([])
    await user.click(screen.getByRole('button', { name: 'Configure list' }))
    const panel = await screen.findByRole('dialog', { name: 'Configure list' })
    await within(panel).findAllByRole('button', { name: /^Show / })
    expect(
      within(panel).queryByRole('combobox', { name: 'Group by' })
    ).toBeNull()
  })

  it('shows the levels that group when an inner one can’t sort', async () => {
    const user = userEvent.setup()
    render(
      <ShowRecords
        fields={groupedShowFields.map((field) =>
          field.key === 'city' ? { ...field, sortable: false } : field
        )}
        layouts={[listLayout<TestShow>({ title: 'show', description: 'city' })]}
        defaultView={{ layout: { type: 'list', groupBy: ['status', 'city'] } }}
        caption='Shows'
        data={[show(1, 'sold_out'), show(2, 'on_sale')]}
        rowCount={40}
      >
        <Records.Header />
        <Records.Content />
      </ShowRecords>
    )
    expect(titles()).toEqual([
      ['H2', 'Sold out', 'Show 1'],
      ['H2', 'On sale', 'Show 2']
    ])
    await user.click(screen.getByRole('button', { name: 'Configure list' }))
    expect(
      await screen.findByRole('combobox', { name: 'Group by' })
    ).toHaveTextContent('Status')
    expect(screen.getByRole('combobox', { name: 'Then by' })).toHaveTextContent(
      'None'
    )
  })

  it('parts a group from the one above it with space, in place of the row’s divider', () => {
    render(
      <List
        data={[
          show(1, 'sold_out'),
          show(2, 'sold_out'),
          show(3, 'on_sale'),
          show(4, 'on_sale')
        ]}
        rowCount={40}
      />
    )
    const above = rows().map((row) => {
      const title = within(row).queryByRole('heading')
      return title
        ? title.getBoundingClientRect().top - row.getBoundingClientRect().top
        : null
    })
    expect(above[0]).toBe(0)
    expect(above[2]).toBeGreaterThanOrEqual(24)
    const dividers = rows().map(
      (row) =>
        getComputedStyle(
          row.querySelector('[data-slot="list-item-content"]')!,
          '::after'
        ).backgroundColor
    )
    const none = 'rgba(0, 0, 0, 0)'
    expect(dividers.map((colour) => colour !== none)).toEqual([
      true,
      false,
      true,
      false
    ])
  })

  it('keeps selected rows apart where a title sits between them', () => {
    render(
      <List
        data={[
          show(1, 'sold_out'),
          show(2, 'sold_out'),
          show(3, 'on_sale'),
          show(4, 'on_sale')
        ]}
        rowCount={4}
        getRowId={(row) => row.id}
        selectable
        defaultSelection={{ ids: ['show-1', 'show-2', 'show-3', 'show-4'] }}
      />
    )
    const corners = rows().map((row) => {
      const { borderTopLeftRadius: top, borderBottomLeftRadius: bottom } =
        getComputedStyle(row.lastElementChild!)
      return [parseFloat(top) > 0, parseFloat(bottom) > 0]
    })
    expect(corners).toEqual([
      [true, false],
      [false, true],
      [true, false],
      [false, true]
    ])
  })

  it('leaves no space for the titles of a long page once it stops grouping', async () => {
    // A title above every row.
    const data = Array.from({ length: 150 }, (_, index) =>
      show(index, index % 2 ? 'sold_out' : 'on_sale')
    )
    const props = { data, rowCount: 150, defaultPosition: { pageSize: 150 } }
    const listed = (view: Partial<ShowRecordsProps>['view']) => (
      <List
        {...props}
        view={view}
        getRowId={(row) => row.id}
        maxHeight='400px'
      />
    )
    const query = { search: '', filters: [], sort: [] }
    const { rerender } = render(listed({ query, ...byStatus }))
    const box = document.querySelector<HTMLElement>(
      '[data-slot="record-list-viewport"]'
    )!
    await expect.poll(() => titles().length).toBeGreaterThan(5)
    const list = screen.getByRole('list', { name: 'Shows' })
    // Rows past the first window count at 64px until one is measured.
    box.scrollTop = 3000
    await expect
      .poll(() => titles().some(([, , name]) => name === 'Show 40'))
      .toBe(true)
    await expect
      .poll(() => parseFloat(list.style.paddingBlockStart))
      .toBeGreaterThan(0)
    rerender(listed({ query, layout: { type: 'list' } }))
    await expect.poll(() => titles().length).toBe(0)
    await expect.poll(() => list.getBoundingClientRect().height).toBe(150 * 64)
    // Each row sits at its place in the list.
    const [row] = rows()
    expect(
      row!.getBoundingClientRect().top - list.getBoundingClientRect().top
    ).toBeCloseTo(64 * Number(row!.dataset.rowId!.slice('show-'.length)), 1)
  })
})

describe('a range list grouped as sorted runs', { timeout: 30_000 }, () => {
  it('asks for ranges sorted by the group first', async () => {
    const loadRange = vi.fn(range)
    render(<List loadRange={loadRange} />)
    await expect.poll(() => rows().length).toBeGreaterThan(0)
    for (const [request] of loadRange.mock.calls)
      expect(request.query.sort).toEqual([
        { field: 'status', direction: 'ascending' }
      ])
  })

  it('titles a run that starts past the first range once it scrolls there, and no other row', async () => {
    render(
      <List
        loadRange={range}
        defaultPosition={{ pageSize: 50 }}
        maxHeight='400px'
      />
    )
    await expect.poll(titles).toEqual([['H2', 'Sold out', 'Show 0']])
    const box = document.querySelector<HTMLElement>(
      '[data-slot="record-list-viewport"]'
    )!
    // Row 60, ten rows into the second range.
    await expect
      .poll(() => {
        box.scrollTop += 200
        return titles().at(-1)
      })
      .toEqual(['H2', 'On sale', 'Show 60'])
    // Row 50 starts a range, not a run.
    expect(titles().filter(([, , name]) => name === 'Show 50')).toEqual([])
  })

  it('gives no title to a placeholder, or to a row whose neighbour above is still loading', async () => {
    const second = Promise.withResolvers<void>()
    // Row 4 starts a run, just past the range that has loaded.
    const few = Array.from({ length: 12 }, (_, index) =>
      show(index, index < 4 ? 'sold_out' : 'on_sale')
    )
    render(
      <List
        defaultPosition={{ pageSize: 4 }}
        loadRange={async ({ start, end }) => {
          if (start === 4) await second.promise
          return { rows: few.slice(start, end), rowCount: few.length }
        }}
      />
    )
    await expect.poll(() => rows().map(nameOf)).toContain('Show 8')
    expect(titles()).toEqual([['H2', 'Sold out', 'Show 0']])
    await act(async () => second.resolve())
    await expect.poll(titles).toEqual([
      ['H2', 'Sold out', 'Show 0'],
      ['H2', 'On sale', 'Show 4']
    ])
  })

  it('offers Group by, leaving out a field that can’t sort', async () => {
    const user = userEvent.setup()
    render(
      <ShowRecords
        fields={groupedShowFields.map((field) =>
          field.key === 'city' ? { ...field, sortable: false } : field
        )}
        layouts={[listLayout<TestShow>({ title: 'show', description: 'city' })]}
        defaultView={byStatus}
        caption='Shows'
        loadRange={range}
      >
        <Records.Header />
        <Records.Content />
      </ShowRecords>
    )
    await user.click(screen.getByRole('button', { name: 'Configure list' }))
    await user.click(await screen.findByRole('combobox', { name: 'Group by' }))
    const options = await screen.findAllByRole('option')
    const names = options.map((option) => option.textContent)
    expect(names).toContain('Status')
    expect(names).not.toContain('City')
  })

  it('lands a restored row at the top of the box, below runs it has titled', async () => {
    // A run every three rows.
    const many = Array.from({ length: 300 }, (_, index) =>
      show(index, index % 6 < 3 ? 'sold_out' : 'on_sale')
    )
    render(
      <List
        maxHeight='400px'
        getRowId={(row) => row.id}
        defaultPosition={{ pageSize: 50, row: 121 }}
        loadRange={async ({ start, end }) => ({
          rows: many.slice(start, end),
          rowCount: many.length
        })}
      />
    )
    const box = document.querySelector<HTMLElement>(
      '[data-slot="record-list-viewport"]'
    )!
    const row = (index: number) =>
      document.querySelector<HTMLElement>(`[data-row-id="show-${index}"]`)
    await expect
      .poll(() => {
        const at = row(121)
        return at && titles().some(([, , name]) => name === 'Show 120')
          ? Math.abs(
              at.getBoundingClientRect().top - box.getBoundingClientRect().top
            )
          : null
      })
      .toBeLessThanOrEqual(2)
    // Every row sits where the one above it ends.
    const placed = rows().map((one) => one.getBoundingClientRect())
    for (const [index, { top }] of placed.slice(1).entries())
      expect(Math.abs(top - placed[index]!.bottom)).toBeLessThanOrEqual(1)
  })

  it('holds the rows on screen still as rows with titles load above them', async () => {
    const first = Promise.withResolvers<void>()
    const many = Array.from({ length: 300 }, (_, index) =>
      show(index, index % 6 < 3 ? 'sold_out' : 'on_sale')
    )
    render(
      <List
        maxHeight='400px'
        getRowId={(row) => row.id}
        defaultPosition={{ pageSize: 50, row: 104 }}
        loadRange={async ({ start, end }) => {
          if (start === 50) await first.promise
          return { rows: many.slice(start, end), rowCount: many.length }
        }}
      />
    )
    const box = document.querySelector<HTMLElement>(
      '[data-slot="record-list-viewport"]'
    )!
    const offset = () => {
      const row = document.querySelector('[data-row-id="show-104"]')
      return row
        ? Math.round(
            Math.abs(
              row.getBoundingClientRect().top - box.getBoundingClientRect().top
            )
          )
        : null
    }
    await expect.poll(offset).toBeLessThanOrEqual(2)
    expect(
      box.querySelector('[data-slot="record-table-placeholder-row"]')
    ).not.toBeNull()
    await act(async () => first.resolve())
    await expect
      .poll(() => titles().some(([, , name]) => name === 'Show 99'))
      .toBe(true)
    await expect.poll(offset).toBeLessThanOrEqual(2)
  })

  it('loads nothing again when only the fields it shows change', async () => {
    const loadRange = vi.fn(range)
    const query = { search: '', filters: [], sort: [] }
    const listed = (fields?: string[]) => (
      <List
        loadRange={loadRange}
        view={{ query, layout: { ...byStatus.layout, fields } }}
      />
    )
    const { rerender } = render(listed())
    await expect.poll(() => rows().length).toBeGreaterThan(0)
    const calls = loadRange.mock.calls.length
    rerender(listed(['starts']))
    await expect.poll(() => rows()[1]!.textContent).toMatch(/2026/)
    expect(titles()).toEqual([['H2', 'Sold out', 'Show 0']])
    expect(loadRange).toHaveBeenCalledTimes(calls)
  })
})
