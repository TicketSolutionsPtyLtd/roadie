import type { ReactElement, ReactNode } from 'react'

import { describe, expect, it } from 'vitest'
import { commands, userEvent } from 'vitest/browser'

import {
  expectFrameBudget,
  frame,
  measureFrames,
  mount,
  settle,
  setupFrameTests
} from '@oztix/roadie-frames'

import { RecordTable, tableColumns } from '.'
import roadieCss from '../../../vitest.browser.css?inline'
import { Navigator } from '../Navigator'
import { Pane } from '../Pane'
import { type TestShow, showFields, testShows } from '../Records/testUtils'
import { RecordTableSettingsLazy } from './RecordTableSettingsLazy'
import { countRenders } from './renderCounter'
import { showColumns } from './testUtils'

setupFrameTests({ css: roadieCss })

const scrollBy = (box: HTMLElement) => () => {
  box.scrollTop += 60
}

const SCROLL_BOX = { height: 800, overflowY: 'auto' } as const
const RANGE_SHOWS = testShows(100_000)

function RangeScrolling() {
  return (
    <div style={SCROLL_BOX} data-testid='scroller'>
      <RecordTable
        fields={showFields}
        columns={showColumns}
        getRowId={(row) => row.id}
        bulkActions={[{ label: 'Export', onAction: () => {} }]}
        defaultSelection={{ ids: ['show-0'] }}
        loadRange={async ({ start, end }) => ({
          rows: RANGE_SHOWS.slice(start, end),
          rowCount: RANGE_SHOWS.length
        })}
      />
    </div>
  )
}

/** An app screen about 30,000 elements large, with the table in a Pane. */
function AppPage({ width, children }: { width: number; children: ReactNode }) {
  return (
    <div style={{ width }}>
      <Navigator value='shows'>
        <Navigator.Primary aria-label='Primary'>
          <Navigator.Item value='shows'>Shows</Navigator.Item>
          <Navigator.Item value='orders'>Orders</Navigator.Item>
        </Navigator.Primary>
        <Pane>
          <Pane.Header>
            <Pane.Title>Shows</Pane.Title>
          </Pane.Header>
          <div className='grid gap-4'>
            {children}
            {Array.from({ length: 2000 }, (_, index) => (
              <section key={index} className='grid gap-1'>
                <h3>Section {index}</h3>
                {Array.from({ length: 4 }, (_, line) => (
                  <p key={line}>
                    <span>Line</span> <b>{line}</b>
                  </p>
                ))}
              </section>
            ))}
          </div>
        </Pane>
      </Navigator>
    </div>
  )
}

async function styleCost(run: () => Promise<void> | void) {
  const before = await commands.renderMetrics()
  await run()
  await frame()
  await frame()
  const after = await commands.renderMetrics()
  return after.styleMs - before.styleMs
}

async function until(check: () => boolean) {
  const start = performance.now()
  while (!check()) {
    if (performance.now() - start > 5000)
      throw new Error('Timed out waiting for the panel')
    await new Promise((resolve) => setTimeout(resolve, 0))
  }
}

const panel = () => document.querySelector('[data-slot="records-options"]')
// The columns load on first open, so the panel is ready once they show.
const columnsShown = () =>
  document.querySelector('[data-slot="records-options"] [data-slot="list"]') !==
  null

async function clickToPaint(click: () => void, opened: () => boolean) {
  const start = performance.now()
  click()
  await until(opened)
  await new Promise((resolve) =>
    requestAnimationFrame(() => setTimeout(resolve, 0))
  )
  return performance.now() - start
}

describe('RecordTable performance', () => {
  it('opens and closes the View drawer on a large app page in a few frames', async () => {
    const container = await mount(
      <AppPage width={1440}>
        <RecordTable
          caption='Shows'
          data={testShows(50)}
          fields={showFields}
          columns={showColumns}
          getRowId={(row) => row.id}
        />
      </AppPage>
    )
    const button = container.querySelector<HTMLButtonElement>(
      'button[aria-label="View"]'
    )!
    // As a page a moment after it loads, once View has preloaded the columns.
    await RecordTableSettingsLazy.preload()
    await frame()
    const close = async () => {
      panel()!.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })
      )
      await until(() => panel() === null)
    }
    // A page's first drawer, of any kind, has Base UI register its CSS
    // properties, which restyles the page once. This measures View's own cost.
    await clickToPaint(() => button.click(), columnsShown)
    await close()
    let renders: Record<string, number> = {}
    let latency = 0
    const opening = await styleCost(async () => {
      renders = await countRenders(async () => {
        latency = await clickToPaint(() => button.click(), columnsShown)
      })
    })
    const closing = await styleCost(close)
    expect(latency).toBeLessThanOrEqual(300)
    expect(opening).toBeLessThanOrEqual(150)
    expect(closing).toBeLessThanOrEqual(150)
    // View rendering proves the counter is wired, so zero rows means zero.
    expect(renders['Records.View']).toBeGreaterThan(0)
    expect(renders.RecordTableRow ?? 0).toBe(0)
  })
})

describe('RecordTable scrolling, CPU 4x', () => {
  const scroller = (container: HTMLElement) =>
    container.querySelector<HTMLElement>('[data-testid="scroller"]')!

  it('scrolls a page of 10,000 rows at 60fps', async () => {
    const container = await mount(
      <div style={SCROLL_BOX} data-testid='scroller'>
        <RecordTable
          data={testShows(10_000)}
          fields={showFields}
          columns={showColumns}
          defaultPosition={{ pageSize: 10_000 }}
        />
      </div>
    )
    const box = scroller(container)
    await expectFrameBudget(
      'RecordTable, 10,000 rows, scroll',
      await measureFrames(scrollBy(box)),
      { longestTask: 50 }
    )
  })

  // Grouped, a page renders every row, unwindowed, so its size is the cost.
  it('scrolls a page of 500 rows grouped by status at 60fps', async () => {
    const container = await mount(
      <div style={SCROLL_BOX} data-testid='scroller'>
        <RecordTable
          data={testShows(500)}
          fields={showFields}
          columns={showColumns}
          defaultPosition={{ pageSize: 500 }}
          defaultView={{
            layout: { type: 'table', groupBy: ['status'] }
          }}
        />
      </div>
    )
    expect(
      container.querySelectorAll('[data-slot="record-table-group"]').length
    ).toBe(3)
    await expectFrameBudget(
      'RecordTable, 500 grouped rows, scroll',
      await measureFrames(scrollBy(scroller(container))),
      { longestTask: 50 }
    )
  })

  it('scrolls 100,000 rows loaded by range at 60fps', async () => {
    const container = await mount(<RangeScrolling />)
    const box = scroller(container)
    await expectFrameBudget(
      'RecordTable, 100,000 rows by range, scroll',
      await measureFrames(scrollBy(box)),
      { longestTask: 50 }
    )
    expect(
      container.querySelectorAll('[data-slot="record-table-row"]').length
    ).toBeGreaterThan(0)
  })
})

const NARROW_BOX = { height: 800, width: 360, overflowY: 'auto' } as const
const narrowColumn = tableColumns<TestShow>(showFields)
const listColumns = [
  narrowColumn.field('show', { pin: true, narrow: 'title' }),
  narrowColumn.field('city', { narrow: 'description' }),
  narrowColumn.field('status', { narrow: 'trailing' }),
  narrowColumn.field('gross')
]
const cardColumns = [
  narrowColumn.field('show', { pin: true, narrow: 'title' }),
  narrowColumn.field('city', { narrow: 'description' }),
  narrowColumn.field('sold', { narrow: 'detail' }),
  narrowColumn.field('gross', { narrow: 'detail' })
]
const CARD_SHOWS = testShows(2000)

function RangeCards() {
  return (
    <div style={NARROW_BOX} data-testid='scroller'>
      <RecordTable
        caption='Shows'
        fields={showFields}
        columns={cardColumns}
        getRowId={(row) => row.id}
        loadRange={async ({ start, end }) => ({
          rows: CARD_SHOWS.slice(start, end),
          rowCount: CARD_SHOWS.length
        })}
      />
    </div>
  )
}

// Select sits in the header's actions menu.
async function pressSelect(container: HTMLElement) {
  container
    .querySelector<HTMLButtonElement>('button[aria-label="More actions"]')!
    .click()
  const select = () => document.querySelector<HTMLElement>('[role="menuitem"]')
  await until(() => select() !== null)
  select()!.click()
  await until(() => select() === null)
}

describe('RecordTable narrow rows, CPU 4x', () => {
  const scroller = (container: HTMLElement) =>
    container.querySelector<HTMLElement>('[data-testid="scroller"]')!

  it('scrolls 10,000 re-flowed rows at 60fps', async () => {
    const container = await mount(
      <div style={NARROW_BOX} data-testid='scroller'>
        <RecordTable
          caption='Shows'
          data={testShows(10_000)}
          fields={showFields}
          columns={listColumns}
          getRowId={(row) => row.id}
          defaultPosition={{ pageSize: 10_000 }}
        />
      </div>
    )
    expect(
      container.querySelector('[data-slot="record-table-row"]')
    ).not.toBeNull()
    const box = scroller(container)
    await expectFrameBudget(
      'RecordTable, 10,000 re-flowed narrow rows, scroll',
      await measureFrames(scrollBy(box)),
      { longestTask: 50 }
    )
  })

  it('scrolls 2,000 cards at 60fps', async () => {
    const container = await mount(
      <div style={NARROW_BOX} data-testid='scroller'>
        <RecordTable
          caption='Shows'
          data={CARD_SHOWS}
          fields={showFields}
          columns={cardColumns}
          getRowId={(row) => row.id}
          defaultPosition={{ pageSize: 2000 }}
        />
      </div>
    )
    expect(
      container.querySelector('[data-slot="record-table-card"]')
    ).not.toBeNull()
    const box = scroller(container)
    await expectFrameBudget(
      'RecordTable, 2,000 cards, scroll',
      await measureFrames(scrollBy(box)),
      { longestTask: 50 }
    )
  })

  it('scrolls range-mode cards at 60fps', async () => {
    const container = await mount(<RangeCards />)
    const box = scroller(container)
    await expectFrameBudget(
      'RecordTable, cards by range, scroll',
      await measureFrames(scrollBy(box)),
      { longestTask: 50 }
    )
    expect(
      container.querySelectorAll('[data-slot="record-table-card"]').length
    ).toBeGreaterThan(0)
  })

  it('toggles one row in Select mode among 10,000 rows at 60fps', async () => {
    const container = await mount(
      <div style={NARROW_BOX}>
        <RecordTable
          caption='Shows'
          data={testShows(10_000)}
          fields={showFields}
          columns={listColumns}
          getRowId={(row) => row.id}
          defaultPosition={{ pageSize: 10_000 }}
          bulkActions={[{ label: 'Export', onAction: () => {} }]}
        />
      </div>
    )
    await pressSelect(container)
    await settle()
    const checkbox = container.querySelector<HTMLElement>(
      '[data-slot="record-table-row"] [role="checkbox"]'
    )!
    // The first tick brings in Select mode's bulk bar.
    await expectFrameBudget(
      'RecordTable, tick a row among 10,000',
      await measureFrames((index) => index === 0 && checkbox.click(), {
        frames: 60
      }),
      { longestTask: 50 }
    )
    expect(checkbox.getAttribute('aria-checked')).toBe('true')
    expect(
      container.querySelector(
        '[data-slot="record-table-head"] [data-slot="records-bulk-actions"]'
      )
    ).not.toBeNull()
  })

  // A re-flowed table's bar takes its sticky header row.
  it('scrolls re-flowed rows under the bulk bar at 60fps', async () => {
    const container = await mount(
      <div style={NARROW_BOX} data-testid='scroller'>
        <RecordTable
          caption='Shows'
          data={testShows(10_000)}
          fields={showFields}
          columns={listColumns}
          getRowId={(row) => row.id}
          defaultPosition={{ pageSize: 10_000 }}
          bulkActions={[{ label: 'Export', onAction: () => {} }]}
        />
      </div>
    )
    await pressSelect(container)
    await frame()
    await frame()
    container
      .querySelector<HTMLElement>(
        '[data-slot="record-table-row"] [role="checkbox"]'
      )!
      .click()
    await frame()
    await frame()
    expect(
      container.querySelector(
        '[data-slot="record-table-head"] [data-slot="records-bulk-actions"]'
      )
    ).not.toBeNull()
    const box = scroller(container)
    await expectFrameBudget(
      'RecordTable, re-flowed rows under the bulk bar, scroll',
      await measureFrames(scrollBy(box)),
      { longestTask: 50 }
    )
  })

  it('ticks a narrow row on a large app page without restyling it', async () => {
    const container = await mount(
      <AppPage width={560}>
        <RecordTable
          caption='Shows'
          data={testShows(50)}
          fields={showFields}
          columns={listColumns}
          getRowId={(row) => row.id}
          bulkActions={[{ label: 'Export', onAction: () => {} }]}
        />
      </AppPage>
    )
    await pressSelect(container)
    await frame()
    await frame()
    const checkbox = container.querySelector<HTMLElement>(
      '[data-slot="record-table-row"] [role="checkbox"]'
    )!
    const cost = await styleCost(() => checkbox.click())
    expect(checkbox.getAttribute('aria-checked')).toBe('true')
    expect(cost).toBeLessThanOrEqual(100)
  })

  /** The median style time of moving the pointer from one narrow row to the next. */
  async function hoverCost(page: (table: ReactElement) => ReactElement) {
    const container = await mount(
      page(
        <RecordTable
          caption='Shows'
          data={testShows(50)}
          fields={showFields}
          columns={listColumns}
          getRowId={(row) => row.id}
          getRowHref={(row) => `/shows/${row.id}`}
        />
      )
    )
    const rows = [
      ...container.querySelectorAll<HTMLElement>(
        '[data-slot="record-table-row"]'
      )
    ].slice(0, 8)
    await userEvent.hover(rows[0]!)
    const costs: number[] = []
    for (const row of rows.slice(1)) {
      costs.push(await styleCost(() => userEvent.hover(row)))
      expect(row.matches(':hover')).toBe(true)
    }
    return costs.sort((a, b) => a - b)[Math.floor(costs.length / 2)]!
  }

  it('hovers narrow rows on a large app page for about what a bare page costs', async () => {
    const bare = await hoverCost((table) => (
      <div style={{ width: 560 }}>{table}</div>
    ))
    const app = await hoverCost((table) => (
      <AppPage width={560}>{table}</AppPage>
    ))
    expect(app).toBeLessThanOrEqual(10)
    // Under 1ms apart on a laptop. A rule that searches the page adds more, the larger the page.
    expect(app - bare).toBeLessThanOrEqual(5)
  })
})
