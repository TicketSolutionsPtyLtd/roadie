import { cleanup, render, screen } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import {
  loadBrandFont,
  useStylesheet
} from '@oztix/roadie-browser-testing/stylesheet'

import { listLayout } from '.'
import roadieCss from '../../../vitest.browser.css?inline'
import { Pane } from '../Pane'
import { Records } from '../Records'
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
afterEach(() => {
  cleanup()
  window.scrollTo(0, 0)
})

const STATUSES = ['on_sale', 'sold_out']
// Five hundred shows on one page, half in each status.
const shows = testShows(500).map((show, index) => ({
  ...show,
  show: `Show ${index}`,
  status: STATUSES[index % 2]!
}))

function LongList({
  maxHeight,
  ...props
}: Partial<ShowRecordsProps> & { maxHeight?: string }) {
  return (
    <ShowRecords
      data={shows}
      fields={showFields}
      layouts={[listLayout<TestShow>({ title: 'show', description: 'city' })]}
      defaultView={{ layout: { type: 'list', groupBy: ['status'] } }}
      defaultPosition={{ pageSize: 500 }}
      caption='Shows'
      {...props}
    >
      <Records.Content maxHeight={maxHeight} />
    </ShowRecords>
  )
}

const slot = (name: string) =>
  document.querySelector<HTMLElement>(`[data-slot="${name}"]`)!
const rows = () => [
  ...document.querySelectorAll<HTMLElement>(
    '[data-slot="record-table-list-row"]'
  )
]
const summary = (name: string) =>
  screen.getByRole('heading', { name }).closest('summary')!

/** Whether rows and titles fill the box from its top to its bottom, with no blank space. */
function filled(box: { top: number; bottom: number }) {
  const parts = [...rows(), ...document.querySelectorAll('summary')]
    .map((part) => part.getBoundingClientRect())
    .filter(({ top, bottom }) => bottom > box.top && top < box.bottom)
    .sort((a, b) => a.top - b.top)
  // The most space between two groups is under 80px.
  let edge = box.top
  for (const { top, bottom } of parts) {
    if (top - edge > 80) return false
    edge = Math.max(edge, bottom)
  }
  return parts.length > 0 && box.bottom - edge < 80
}
const inPage = () => filled({ top: 0, bottom: window.innerHeight })

describe('a long list in a browser', { timeout: 30_000 }, () => {
  it('scrolls in a box of its own', async () => {
    render(<LongList defaultView={{}} maxHeight='400px' />)
    const box = slot('record-list-viewport')
    for (const top of [15_000, 31_000, 4_000]) {
      box.scrollTop = top
      await expect.poll(() => filled(box.getBoundingClientRect())).toBe(true)
    }
    expect(rows().length).toBeLessThan(60)
  })
})

describe('a long grouped list in a browser', { timeout: 30_000 }, () => {
  it('renders every title and only the rows near the screen, each with its place in its group', async () => {
    render(<LongList />)
    const places = () =>
      rows().map((row) => [
        row.dataset.rowId,
        row.getAttribute('aria-posinset'),
        row.getAttribute('aria-setsize')
      ])
    const height = document.documentElement.scrollHeight
    expect(
      screen.getAllByRole('heading').map((title) => title.textContent)
    ).toEqual(['On sale 250', 'Sold out 250'])
    await expect.poll(inPage).toBe(true)
    expect(rows().length).toBeLessThan(60)
    expect(places()[0]).toEqual(['0', '1', '250'])

    for (const top of [height / 4, height / 2, height - 1200]) {
      window.scrollTo(0, top)
      await expect.poll(inPage).toBe(true)
      expect(rows().length).toBeLessThan(80)
      for (const [id, place, size] of places()) {
        expect(Number(place)).toBe(Math.floor(Number(id) / 2) + 1)
        expect(size).toBe('250')
      }
      // Rows come and go with the list no taller or shorter.
      expect(document.documentElement.scrollHeight).toBe(height)
    }
  })

  it('fills the screen as groups close and open', async () => {
    const user = userEvent.setup()
    render(<LongList />)
    await user.click(summary('On sale 250'))
    await expect
      .poll(() => summary('Sold out 250').getBoundingClientRect().top)
      .toBeLessThan(300)
    await expect.poll(inPage).toBe(true)
    await user.click(summary('On sale 250'))
    await expect
      .poll(() => summary('Sold out 250').getBoundingClientRect().top)
      .toBeGreaterThan(10_000)
    await expect.poll(inPage).toBe(true)
  })

  it('renders no more rows in a closed group as the page scrolls past it', async () => {
    const user = userEvent.setup()
    render(<LongList />)
    const onSale = screen.getByRole('list', { name: 'On sale 250' })
    await user.click(summary('On sale 250'))
    await expect
      .poll(() => summary('Sold out 250').getBoundingClientRect().top)
      .toBeLessThan(300)
    const kept = [...onSale.children]
    window.scrollTo(0, 5_000)
    await expect.poll(inPage).toBe(true)
    expect([...onSale.children]).toEqual(kept)
  })

  it('fills the screen when content above it in a pane goes', async () => {
    render(
      <div style={{ height: 700, display: 'grid' }}>
        <Pane className='h-full'>
          <Pane.Body>
            <div style={{ height: 1500 }} data-testid='above' />
            <LongList />
          </Pane.Body>
        </Pane>
      </div>
    )
    const box = slot('pane-viewport')
    // Safari has no scroll anchoring, which would hold the rows still.
    box.style.overflowAnchor = 'none'
    box.scrollTop = 6_000
    await expect.poll(() => filled(box.getBoundingClientRect())).toBe(true)
    // As a banner or a set of filters closes, with no render of the list.
    screen.getByTestId('above').style.height = '0px'
    await expect.poll(() => filled(box.getBoundingClientRect())).toBe(true)
  })

  it('fills the screen when new records move a group, with the list no taller', async () => {
    // One group shrinks by as many shows as the other grows.
    const split = (onSale: number) =>
      shows.map((show, index) => ({
        ...show,
        status: index < onSale ? 'on_sale' : 'sold_out'
      }))
    const { rerender } = render(
      <LongList data={split(400)} maxHeight='400px' />
    )
    const box = slot('record-list-viewport')
    // Scroll anchoring would scroll, which measures the groups again.
    box.style.overflowAnchor = 'none'
    box.scrollTop = 12_000
    await expect.poll(() => filled(box.getBoundingClientRect())).toBe(true)
    rerender(<LongList data={split(100)} maxHeight='400px' />)
    // Firefox and Safari animate each group to its new height.
    await expect.poll(() => filled(box.getBoundingClientRect())).toBe(true)
  })

  it('windows the innermost of nested groups, in a box of their own', async () => {
    render(
      <LongList
        fields={groupedShowFields}
        defaultView={{ layout: { type: 'list', groupBy: ['status', 'city'] } }}
        maxHeight='400px'
      />
    )
    const box = slot('record-list-viewport')
    for (const part of [0.3, 0.6, 1]) {
      box.scrollTop = box.scrollHeight * part
      await expect.poll(() => filled(box.getBoundingClientRect())).toBe(true)
    }
    expect(rows().length).toBeLessThan(80)
  })

  it('keeps focus in the list when the focused row scrolls away', async () => {
    render(
      <LongList maxHeight='400px' getRowHref={(show) => `/shows/${show.id}`} />
    )
    const box = slot('record-list-viewport')
    rows()[0]!.querySelector('a')!.focus()
    box.scrollTop = 8_000
    await expect.poll(() => rows()[0]!.dataset.rowId).not.toBe('0')
    expect(document.activeElement).toBe(box)
  })
})
