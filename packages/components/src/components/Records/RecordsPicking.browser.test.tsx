import { cleanup, render, screen } from '@testing-library/react'
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi
} from 'vitest'
import { userEvent } from 'vitest/browser'

import { pickMenuItem } from '@oztix/roadie-browser-testing'
import {
  loadBrandFont,
  useStylesheet
} from '@oztix/roadie-browser-testing/stylesheet'

import roadieCss from '../../../vitest.browser.css?inline'
import { boardLayout } from '../RecordBoard'
import { gridLayout } from '../RecordGrid'
import { listLayout } from '../RecordList'
import { tableLayout } from '../RecordTable'
import { ALL, wideColumns } from '../RecordTable/testUtils'
import { Records } from './index'
import type { AnyRecordLayout } from './layouts'
import { ShowRecords, testShows } from './testUtils'

let removeStylesheet = () => {}
beforeAll(async () => {
  removeStylesheet = useStylesheet(roadieCss)
  await loadBrandFont()
})
afterAll(() => removeStylesheet())
afterEach(() => cleanup())

const narrowColumns = [
  { ...wideColumns[0]!, narrow: 'title' as const },
  { ...wideColumns[1]!, narrow: 'description' as const },
  ...wideColumns.slice(2)
]
const card = { title: 'show', description: 'city' } as const

// Each layout that selects, and the width it shows at.
const LAYOUTS: [string, AnyRecordLayout, number][] = [
  ['RecordList', listLayout(card), 720],
  ['RecordGrid', gridLayout(card), 720],
  ['RecordTable wide', tableLayout(wideColumns), 720],
  ['RecordTable narrow', tableLayout(narrowColumns), 360],
  ['RecordBoard', boardLayout({ ...card, groupBy: 'status' }), 1100]
]

const shows = testShows(9)

function Picker({
  layout,
  width,
  limit,
  onExport = vi.fn()
}: {
  layout: AnyRecordLayout
  width: number
  limit?: number
  onExport?: (selection: unknown) => void
}) {
  return (
    <div style={{ width }}>
      <ShowRecords
        data={shows}
        getRowId={(row) => row.id}
        getRowHref={(row) => `#${row.id}`}
        selectable='always'
        selectionLimit={limit}
        defaultPosition={ALL}
        layouts={[layout]}
        caption='Shows'
      >
        <Records.Header />
        <Records.Content />
        <Records.BulkActions
          actions={[
            {
              label: 'Export',
              onAction: ({ selection }) => onExport(selection)
            }
          ]}
        />
        <Records.Status />
      </ShowRecords>
    </div>
  )
}

const pick = (show: string) =>
  screen.getByRole('checkbox', { name: `Select ${show}` })
// The selection bar, in a wide table's header row or floating at the foot.
const bar = () => screen.getByLabelText('Bulk actions')
const queryBar = () => screen.queryByLabelText('Bulk actions')
const countMenu = () => screen.getByRole('button', { name: /^\d+ selected$/ })
// View lives in the count's menu.
const pickFromMenu = (item: string) =>
  pickMenuItem(userEvent, { from: countMenu(), item })

describe.each(LAYOUTS)(
  '%s always selecting',
  { timeout: 30_000 },
  (_, layout, width) => {
    it('selects with a tap, with no Select or Select all, and the count in the bar', async () => {
      render(<Picker layout={layout} width={width} />)
      expect(
        screen.queryByRole('button', { name: /^Select( all)?$/ })
      ).toBeNull()
      expect(
        screen.queryByRole('checkbox', { name: /^Select (page|loaded rows)$/ })
      ).toBeNull()
      // The bar shows from the first selection.
      expect(queryBar()).toBeNull()
      await userEvent.click(pick('Ocean Alley 1'))
      expect(pick('Ocean Alley 1')).toBeChecked()
      await expect.poll(() => bar().textContent).toContain('1 selected')
      // One bar: the actions sit beside the count.
      expect(screen.getByRole('button', { name: /Export/ })).toBeVisible()
      // Escape doesn't leave.
      await userEvent.keyboard('{Escape}')
      expect(pick('Ocean Alley 1')).toBeChecked()
    })

    it('marks the records it can’t take at the limit, and says why when one is tapped', async () => {
      render(<Picker layout={layout} width={width} limit={2} />)
      await userEvent.click(pick('Ocean Alley 1'))
      await userEvent.click(pick('Ball Park Music 1'))
      await expect.poll(() => bar().textContent).toContain('Limit of 2 reached')
      expect(pick('Julia Jacklin 1')).toHaveAttribute('aria-disabled', 'true')
      expect(pick('Ocean Alley 1')).not.toHaveAttribute('aria-disabled')
      await userEvent.click(pick('Julia Jacklin 1'), { force: true })
      expect(pick('Julia Jacklin 1')).not.toBeChecked()
      await expect
        .poll(() => bar().textContent)
        .toContain('Limit is 2. Remove one first.')
    })

    it('swaps the selection at a limit of 1', async () => {
      render(<Picker layout={layout} width={width} limit={1} />)
      await userEvent.click(pick('Ocean Alley 1'))
      expect(pick('Julia Jacklin 1')).not.toHaveAttribute('aria-disabled')
      await userEvent.click(pick('Julia Jacklin 1'))
      expect(pick('Julia Jacklin 1')).toBeChecked()
      expect(pick('Ocean Alley 1')).not.toBeChecked()
      expect(bar().textContent).toContain('1 selected')
      expect(bar().textContent).not.toContain('Limit')
    })

    it('says how many selected records a search hides, and View shows them', async () => {
      render(<Picker layout={layout} width={width} />)
      await userEvent.click(pick('Ocean Alley 1'))
      const search = screen.getByRole('combobox', { name: 'Search and filter' })
      await userEvent.type(search, 'Julia')
      // Closes the suggestions, which hold the page inert while open.
      await userEvent.keyboard('{Escape}')
      await userEvent.click(pick('Julia Jacklin 1'))
      await expect.poll(() => bar().textContent).toContain('1 hidden by search')
      await pickFromMenu('View selected')
      // A table renders the view's rows a frame later.
      await expect
        .poll(() =>
          screen
            .getAllByRole('checkbox', { name: /^Select / })
            .map((box) => box.getAttribute('aria-label'))
            .sort()
        )
        .toEqual(['Select Julia Jacklin 1', 'Select Ocean Alley 1'])
      expect(screen.getByText(/^Showing 2 selected/)).toBeVisible()
      await userEvent.click(screen.getByRole('button', { name: 'Show all' }))
      expect(search).toHaveValue('Julia')
      expect(screen.queryByText(/^Showing/)).toBeNull()
    })

    it('stops viewing the selection from the count menu too, bringing the search back', async () => {
      render(<Picker layout={layout} width={width} />)
      const search = screen.getByRole('combobox', { name: 'Search and filter' })
      await userEvent.type(search, 'Julia')
      await userEvent.keyboard('{Escape}')
      await userEvent.click(pick('Julia Jacklin 1'))
      await pickFromMenu('View selected')
      expect(search).toHaveValue('')
      await pickFromMenu('Show all')
      expect(screen.queryByRole('button', { name: 'Show all' })).toBeNull()
      expect(search).toHaveValue('Julia')
    })
  }
)

describe('the selection bar with selectable: always and no Records.BulkActions', () => {
  it('shows the count and View on its own', async () => {
    render(
      <div style={{ width: 720 }}>
        <ShowRecords
          data={shows}
          getRowId={(row) => row.id}
          selectable='always'
          defaultPosition={ALL}
          layouts={[listLayout(card)]}
          caption='Shows'
        >
          <Records.Header />
          <Records.Content />
        </ShowRecords>
      </div>
    )
    await userEvent.click(pick('Ocean Alley 1'))
    await expect.poll(() => bar().textContent).toContain('1 selected')
    await userEvent.click(countMenu())
    expect(
      await screen.findByRole('menuitem', { name: 'View selected' })
    ).toBeVisible()
  })
})

describe('selectable: always, beyond the layouts', { timeout: 30_000 }, () => {
  it('gives an action every selected record, a hidden one too', async () => {
    const onExport = vi.fn()
    render(<Picker layout={listLayout(card)} width={720} onExport={onExport} />)
    await userEvent.click(pick('Ocean Alley 1'))
    const search = screen.getByRole('combobox', { name: 'Search and filter' })
    await userEvent.type(search, 'Julia')
    await userEvent.keyboard('{Escape}')
    await userEvent.click(pick('Julia Jacklin 1'))
    await userEvent.click(screen.getByRole('button', { name: /Export/ }))
    await expect.poll(() => onExport.mock.calls.length).toBe(1)
    const sent = onExport.mock.calls[0]![0] as { ids: string[] }
    expect(sent.ids).toHaveLength(2)
  })

  it('returns focus to the count when Show all closes the view', async () => {
    render(<Picker layout={listLayout(card)} width={720} />)
    await userEvent.click(pick('Ocean Alley 1'))
    await pickFromMenu('View selected')
    await userEvent.click(screen.getByRole('button', { name: 'Show all' }))
    await expect.poll(() => document.activeElement).toBe(countMenu())
  })

  it('reaches the actions with the arrows in a table header’s bar', async () => {
    render(<Picker layout={tableLayout(wideColumns)} width={720} />)
    await userEvent.click(pick('Ocean Alley 1'))
    const count = await expect
      .poll(() => screen.getByRole('button', { name: /1 selected/ }))
      .toBeTruthy()
    void count
    screen.getByRole('button', { name: /1 selected/ }).focus()
    await userEvent.keyboard('{ArrowRight}')
    expect(document.activeElement).toBe(
      screen.getByRole('button', { name: /Export/ })
    )
  })

  it('leaves Escape to the page from the bar', async () => {
    const onKeyDown = vi.fn()
    render(
      <div onKeyDown={(event) => onKeyDown(event.defaultPrevented)}>
        <Picker layout={listLayout(card)} width={720} />
      </div>
    )
    await userEvent.click(pick('Ocean Alley 1'))
    countMenu().focus()
    await userEvent.keyboard('{Escape}')
    expect(onKeyDown).toHaveBeenLastCalledWith(false)
    expect(pick('Ocean Alley 1')).toBeChecked()
  })
})
