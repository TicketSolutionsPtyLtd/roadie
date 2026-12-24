import { type ReactElement, useMemo, useState } from 'react'

import { cleanup, render, screen, within } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import { renderToString } from 'react-dom/server'
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi
} from 'vitest'

import { withFrames } from '@oztix/roadie-browser-testing'
import {
  loadBrandFont,
  useStylesheet
} from '@oztix/roadie-browser-testing/stylesheet'
import type { RecordPosition } from '@oztix/roadie-core/records'

import { RecordGrid, gridLayout } from '.'
import roadieCss from '../../../vitest.browser.css?inline'
import { nudgeFrames } from '../../css/testUtils'
import { tableColumns, tableLayout } from '../RecordTable'
import { Records, type RecordsRangeResult } from '../Records'
import {
  ShowRecords,
  type TestShow,
  actionsMenu,
  boxStates,
  showFields,
  startSelecting,
  stateOffCentre,
  testShows
} from '../Records/testUtils'

let removeStylesheet = () => {}
beforeAll(async () => {
  removeStylesheet = useStylesheet(roadieCss)
  await loadBrandFont()
  await Promise.all([
    import('./RecordGridSettings'),
    import('../RecordTable/RecordTableSettings')
  ])
})
afterAll(() => removeStylesheet())
afterEach(() => {
  cleanup()
  window.scrollTo(0, 0)
})

const grid = {
  title: 'show',
  description: 'city',
  trailing: 'status',
  details: ['sold', 'gross']
} as const

const cards = (container: HTMLElement) => [
  ...container.querySelectorAll<HTMLElement>('[data-slot="record-grid-card"]')
]
const rect = (element: Element) => element.getBoundingClientRect()
const tops = (elements: HTMLElement[]) => [
  ...new Set(elements.map((element) => Math.round(rect(element).top)))
]

const framed = <T,>(read: () => T, { timeout = 8000 } = {}) =>
  expect.poll(
    async () => {
      await nudgeFrames()
      return read()
    },
    { timeout }
  )

describe('RecordGrid in a browser', { timeout: 30_000 }, () => {
  it.each([
    [undefined, 16 / 9],
    ['video', 16 / 9],
    ['square', 1],
    ['portrait', 3 / 4],
    ['story', 9 / 16],
    ['wide', 21 / 9]
  ] as const)(
    'draws a card’s banner at the %s ratio, loading or not, with or without an image',
    async (ratio, expected) => {
      const image =
        "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='40' height='90'/%3E"
      const rows = testShows(2).map((show, index) => ({
        ...show,
        city: index === 0 ? image : ''
      }))
      const Show = ({ loading }: { loading: boolean }) => (
        <div style={{ width: 320 }}>
          <ShowRecords
            data={loading ? undefined : rows}
            loading={loading}
            getRowId={(row) => row.id}
            layouts={[
              gridLayout<TestShow>({
                title: 'show',
                image: { key: 'city', ratio }
              })
            ]}
            caption='Shows'
          >
            <Records.Content />
          </ShowRecords>
        </div>
      )
      const shapes = (selector: string) =>
        [...document.querySelectorAll(selector)].map((element) => {
          const { width, height } = rect(element)
          return width / height
        })
      const { rerender } = render(<Show loading />)
      const placeholder = '[data-slot="record-table-placeholder-media"]'
      await framed(() => shapes(placeholder).length).toBeGreaterThan(0)
      expect(shapes(placeholder)[0]).toBeCloseTo(expected, 1)

      rerender(<Show loading={false} />)
      const media = '[data-slot="record-card-media"]'
      await framed(() => shapes(media).length).toBe(2)
      for (const shape of shapes(media)) expect(shape).toBeCloseTo(expected, 1)

      const img = document.querySelector<HTMLElement>(`${media} img`)!
      expect(getComputedStyle(img).objectFit).toBe('cover')
      expect(rect(img).height).toBeCloseTo(rect(img.parentElement!).height, 0)
    }
  )

  it('keeps the banner’s ratio on the card of a range that didn’t load', async () => {
    const { container } = render(
      <div style={{ width: 320 }}>
        <RecordGrid
          caption='Shows'
          maxHeight='600px'
          fields={showFields}
          getRowId={(row: TestShow) => row.id}
          defaultPosition={{ row: 150 }}
          loadRange={async ({ start, end }) => {
            if (start > 0) throw new Error('Offline')
            return { rows: testShows(end), rowCount: 400 }
          }}
          card={{ title: 'show', image: { key: 'city', ratio: 'square' } }}
        />
      </div>
    )
    const banner = () =>
      container.querySelector(
        '[data-slot="record-table-range-error"] [data-slot="record-table-placeholder-media"]'
      )
    await framed(banner).not.toBeNull()
    const { width, height } = rect(banner()!)
    expect(width / height).toBeCloseTo(1, 1)
  })

  it.each([
    [390, 1],
    [700, 2],
    [1000, 3]
  ])('lays out %ipx as %i columns of equal cards', async (width, columns) => {
    const { container } = render(
      <div style={{ width }}>
        <RecordGrid
          data={testShows(7).map((show, index) =>
            index === 1 ? { ...show, city: 'Melbourne' } : show
          )}
          fields={showFields}
          card={grid}
        />
      </div>
    )
    const shown = cards(container)
    const firstRow = shown.filter(
      (card) => Math.round(rect(card).top) === Math.round(rect(shown[0]!).top)
    )
    expect(firstRow).toHaveLength(columns)
    // Stretched to the row, so a row's cards line up top and bottom.
    expect(
      new Set(firstRow.map((card) => Math.round(rect(card).height))).size
    ).toBe(1)
    for (const card of shown)
      expect(rect(card).right).toBeLessThanOrEqual(
        rect(container.firstElementChild!).right + 0.5
      )
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
      window.innerWidth
    )
  })

  it('ends every detail value at the card’s edge, text and figures alike', async () => {
    const { container } = render(
      <div style={{ width: 600 }}>
        <RecordGrid
          data={testShows(2)}
          fields={showFields}
          card={{
            title: 'show',
            details: ['city', 'starts', 'sold', 'status']
          }}
        />
      </div>
    )
    const card = cards(container)[0]!
    const ends = [...card.querySelectorAll('dd')].map((value) => {
      const range = document.createRange()
      range.selectNodeContents(value)
      return Math.round(range.getBoundingClientRect().right)
    })
    expect(ends).toHaveLength(4)
    expect(new Set(ends).size).toBe(1)
  })

  it('fills each card with its row, with the details from the top', async () => {
    const tall = testShows(2).map((show, index) =>
      index === 0
        ? {
            ...show,
            show: 'Uncle Meteor and the Midnight Spoon Orchestra Live at the Saltbush Trumpet Ballroom'
          }
        : show
    )
    const { container } = render(
      <div style={{ width: 600 }}>
        <RecordGrid data={tall} fields={showFields} card={grid} />
      </div>
    )
    const [long, short] = cards(container)
    const card = (item: HTMLElement) =>
      item.querySelector<HTMLElement>('[data-slot="record-card"]')!
    expect(rect(card(short!)).height).toBe(rect(card(long!)).height)
    const header = short!.querySelector<HTMLElement>(
      '[data-slot="card-header"]'
    )!
    expect(rect(header).top - rect(card(short!)).top).toBeLessThan(2)
  })

  it('windows a long list by rows, without overlap, to the last card', async () => {
    const { container } = render(
      <div style={{ width: 900 }}>
        <RecordGrid
          data={testShows(600)}
          fields={showFields}
          defaultPosition={{ pageSize: 600 }}
          maxHeight='600px'
          card={grid}
        />
      </div>
    )
    const viewport = container.querySelector<HTMLElement>(
      '[data-slot="record-grid-viewport"]'
    )!
    await framed(() => cards(container).length).toBeGreaterThan(0)
    expect(cards(container).length).toBeLessThan(200)
    const rows = tops(cards(container))
    for (let index = 1; index < rows.length; index++)
      expect(rows[index]! - rows[index - 1]!).toBeGreaterThan(100)
    await framed(() => {
      viewport.scrollTop = viewport.scrollHeight
      return container.textContent?.includes('Middle Kids 100')
    }).toBe(true)
    const last = cards(container).at(-1)!
    expect(last).toHaveAttribute('aria-posinset', '600')
    expect(rect(last).bottom).toBeLessThanOrEqual(rect(viewport).bottom + 1)
  })

  it('loads ranges by rows of cards, opens at a row, and keeps it across a resize', async () => {
    const spans: { start: number; end: number }[] = []
    const warn = vi.spyOn(console, 'warn')
    function Ranged({ width }: { width: number }) {
      const show = useMemo(() => {
        const sample = testShows(1)[0]!
        return (index: number): TestShow => ({
          ...sample,
          id: `show-${index}`,
          show: `show-${index}`
        })
      }, [])
      const [position, setPosition] = useState<RecordPosition>({ row: 91 })
      return (
        <div style={{ width }}>
          <RecordGrid
            caption='Shows'
            maxHeight='600px'
            fields={showFields}
            getRowId={(row: TestShow) => row.id}
            position={position}
            onPositionChange={setPosition}
            loadRange={async ({ start, end }) => {
              spans.push({ start, end })
              return {
                rows: Array.from({ length: end - start }, (_, offset) =>
                  show(start + offset)
                ),
                rowCount: 2000
              }
            }}
            card={grid}
          />
        </div>
      )
    }
    const { container, rerender } = render(<Ranged width={900} />)
    const viewport = container.querySelector<HTMLElement>(
      '[data-slot="record-grid-viewport"]'
    )!
    const inTopRow = (id: string) => {
      const card = cards(container).find((item) => item.dataset.rowId === id)
      return (
        card !== undefined && Math.abs(rect(card).top - rect(viewport).top) < 24
      )
    }
    // Three columns at 900px: record 91 sits in grid row 30, with 90 and 92.
    await framed(() => inTopRow('show-91')).toBe(true)
    expect(spans.some(({ start, end }) => start <= 91 && end > 91)).toBe(true)
    expect(spans.some(({ start }) => start >= 1000)).toBe(false)
    expect(cards(container).length).toBeLessThan(200)
    // Two columns at 600px: record 91 sits in grid row 45.
    rerender(<Ranged width={600} />)
    await framed(() => inTopRow('show-91')).toBe(true)
    expect(
      warn.mock.calls.some(([message]) =>
        String(message).includes('data-index')
      )
    ).toBe(false)
    warn.mockRestore()
  })

  it('keeps a windowed grid whole as its columns change', async () => {
    const warn = vi.spyOn(console, 'warn')
    function Long({ width }: { width: number }) {
      return (
        <div style={{ width }}>
          <RecordGrid
            data={testShows(600)}
            fields={showFields}
            defaultPosition={{ pageSize: 600 }}
            maxHeight='600px'
            card={grid}
          />
        </div>
      )
    }
    const { container, rerender } = render(<Long width={900} />)
    await framed(() => cards(container).length).toBeGreaterThan(0)
    rerender(<Long width={600} />)
    await framed(() => tops(cards(container).slice(0, 4)).length).toBe(2)
    const rows = tops(cards(container))
    for (let index = 1; index < rows.length; index++)
      expect(rows[index]! - rows[index - 1]!).toBeGreaterThan(100)
    expect(
      warn.mock.calls.some(([message]) =>
        String(message).includes('data-index')
      )
    ).toBe(false)
    warn.mockRestore()
  })

  it('tabs through cards in reading order, and selects with Space in Select mode', async () => {
    const user = userEvent.setup()
    render(
      <div style={{ width: 900 }}>
        <RecordGrid
          data={testShows(6)}
          fields={showFields}
          getRowHref={(row) => `/shows/${row.id}`}
          bulkActions={[{ label: 'Archive', onAction: () => {} }]}
          card={grid}
        />
      </div>
    )
    screen.getByRole('link', { name: 'Ocean Alley 1' }).focus()
    await user.tab()
    expect(
      screen.getByRole('link', { name: 'Ball Park Music 1' })
    ).toHaveFocus()
    await user.tab()
    expect(screen.getByRole('link', { name: 'Julia Jacklin 1' })).toHaveFocus()
    await startSelecting(user)
    // Past Select all and View, to the first card's checkbox.
    for (let step = 0; step < 4; step++) {
      if (document.activeElement?.getAttribute('role') === 'checkbox') break
      await user.tab()
    }
    const first = screen.getByRole('checkbox', { name: 'Select Ocean Alley 1' })
    expect(first).toHaveFocus()
    await user.keyboard(' ')
    expect(first).toBeChecked()
    expect(
      screen.getByRole('group', { name: 'Bulk actions' }).textContent
    ).toMatch(/^1\sselected/)
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('checkbox')).toBeNull()
    // The checkbox holding focus goes; focus lands on the menu that holds Select.
    expect(actionsMenu()).toHaveFocus()
  })

  it('switches from the table to the grid and back from View', async () => {
    const user = userEvent.setup()
    const column = tableColumns<TestShow>(showFields)
    function Switching() {
      const [layouts] = useState(() => [
        tableLayout([
          column.field('show', { pin: true }),
          column.field('city'),
          column.field('sold')
        ]),
        gridLayout<TestShow>(grid)
      ])
      return (
        <div style={{ width: 900 }}>
          <ShowRecords data={testShows(6)} layouts={layouts} caption='Shows'>
            <Records.Header />
            <Records.Content />
          </ShowRecords>
        </div>
      )
    }
    const { container } = render(<Switching />)
    await user.click(screen.getByRole('button', { name: 'View' }))
    const panel = await screen.findByRole('dialog', {
      name: 'View'
    })
    const layout = within(panel).getByRole('group', { name: 'Layout' })
    const gridButton = within(layout).getByRole('button', { name: 'Grid' })
    await user.click(gridButton)
    expect(cards(container)).toHaveLength(6)
    expect(gridButton).toHaveFocus()
    expect(
      await within(panel).findByRole('region', { name: 'Card fields' })
    ).toBeInTheDocument()
    await user.keyboard('{ArrowLeft}')
    const tableButton = within(layout).getByRole('button', { name: 'Table' })
    expect(tableButton).toHaveFocus()
    await user.keyboard('{Enter}')
    // The open drawer hides it from assistive tech.
    expect(
      screen.getByRole('table', { name: 'Shows', hidden: true })
    ).toBeInTheDocument()
    await user.keyboard('{Escape}')
    await withFrames(() =>
      expect
        .poll(() => document.activeElement?.getAttribute('aria-label'))
        .toBe('View')
    )
  })
})

describe('RecordGrid in a fill box', () => {
  const Parent = ({ children }: { children: React.ReactNode }) => (
    <div style={{ width: 900, height: 600 }}>{children}</div>
  )

  for (const [name, state, props] of boxStates)
    it(`centres the ${name} state in the box`, async () => {
      const { container } = render(
        <Parent>
          <RecordGrid {...props} fields={showFields} card={grid} fill />
        </Parent>
      )
      const { container: unboxed } = render(
        <div style={{ width: 900 }}>
          <RecordGrid {...props} fields={showFields} card={grid} />
        </div>
      )
      await framed(() =>
        stateOffCentre(container, 'record-grid', state)
      ).toBeLessThanOrEqual(2)
      const height = (within: HTMLElement) =>
        rect(within.querySelector(`[data-slot="${state}"]`)!).height
      expect(height(container)).toBeCloseTo(height(unboxed), 0)
    })

  for (const [what, item, props] of [
    ['cards', 'record-grid-card', { data: testShows(3) }],
    [
      'loading placeholders',
      'record-table-placeholder-row',
      { data: [], loading: true }
    ]
  ] as const)
    it(`keeps ${what} at the top, at their own height`, async () => {
      const first = (container: HTMLElement) =>
        container.querySelector(`[data-slot="${item}"]`)
      const { container: boxed } = render(
        <Parent>
          <RecordGrid {...props} fields={showFields} card={grid} fill />
        </Parent>
      )
      const { container: unboxed } = render(
        <div style={{ width: 900 }}>
          <RecordGrid {...props} fields={showFields} card={grid} />
        </div>
      )
      await framed(() => first(boxed) && first(unboxed)).toBeTruthy()
      const scroller = boxed.querySelector(
        '[data-slot="record-grid-scroller"]'
      )!
      expect(
        Math.abs(rect(first(boxed)!).top - rect(scroller).top)
      ).toBeLessThanOrEqual(1)
      expect(rect(first(boxed)!).height).toBeCloseTo(
        rect(first(unboxed)!).height,
        0
      )
    })
})

// The server's paint, before any effect measures the columns: only CSS decides.
describe('RecordGrid before its columns are measured', () => {
  const rem = () =>
    parseFloat(getComputedStyle(document.documentElement).fontSize)
  // n columns start at n cards of 16rem and n - 1 gaps of 1rem.
  const fits = (columns: number) => (17 * columns - 1) * rem()
  const tracks = (list: string) =>
    list.split(' ').filter((track) => track.endsWith('px')).length

  /** The columns and rows the server's HTML lays out at a width. */
  function serverGrid(width: number, ui: ReactElement) {
    const host = document.createElement('div')
    document.body.append(host)
    try {
      host.style.width = `${width}px`
      host.innerHTML = renderToString(ui)
      const body = host.querySelector('[data-slot="record-grid-body"]')!
      const style = getComputedStyle(body)
      return {
        width,
        columns: tracks(style.gridTemplateColumns),
        rows: tracks(style.gridTemplateRows)
      }
    } finally {
      host.remove()
    }
  }

  it.each([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12])(
    'lays out the rows of %i columns, from the narrowest width to the widest',
    (columns) => {
      const records = 300
      for (const width of [fits(columns), fits(columns + 1) - 1])
        expect(
          serverGrid(
            width,
            <RecordGrid
              data={testShows(records)}
              fields={showFields}
              defaultPosition={{ pageSize: records }}
              card={grid}
            />
          )
        ).toEqual({ width, columns, rows: Math.ceil(records / columns) })
    }
  )

  it.each([
    // [records the first range is sized for, columns]
    [50, 4],
    [12, 3],
    [12, 4],
    [16, 8]
  ])(
    'lays out the rows of %i loading records at %i columns in range mode',
    (records, columns) => {
      const width = fits(columns)
      expect(
        serverGrid(
          width,
          <RecordGrid
            fields={showFields}
            getRowId={(row: TestShow) => row.id}
            defaultPosition={{ pageSize: records }}
            loadRange={() =>
              new Promise<RecordsRangeResult<TestShow>>(() => {})
            }
            card={grid}
          />
        )
      ).toEqual({ width, columns, rows: Math.ceil(records / columns) })
    }
  )
})
