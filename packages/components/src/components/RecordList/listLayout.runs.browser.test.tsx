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
})
