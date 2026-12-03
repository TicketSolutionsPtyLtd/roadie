import { cleanup, render, screen, within } from '@testing-library/react'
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

const shows = testShows(9)
const card = { title: 'show', description: 'city' } as const

// A wide table selects with its checkboxes; a list selects through Select mode.
const LAYOUTS: [string, AnyRecordLayout, boolean][] = [
  ['RecordTable wide', tableLayout(wideColumns), false],
  ['RecordList', listLayout(card), true]
]

function Bulk({
  layout,
  onExport,
  onDelete
}: {
  layout: AnyRecordLayout
  onExport: (ids: unknown) => void
  onDelete: (ids: unknown) => void
}) {
  return (
    <div style={{ width: 720 }}>
      <ShowRecords
        data={shows}
        getRowId={(row) => row.id}
        selectable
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
            },
            {
              label: 'Delete',
              intent: 'danger',
              onAction: ({ selection }) => onDelete(selection)
            }
          ]}
        />
      </ShowRecords>
    </div>
  )
}

const box = (show: string) =>
  screen.getByRole('checkbox', { name: `Select ${show}` })
const bar = () => screen.getByLabelText('Bulk actions')
const countMenu = () => screen.getByRole('button', { name: /^\d+ selected$/ })
// View lives in the count's menu.
const pickFromMenu = (item: string) =>
  pickMenuItem(userEvent, { from: countMenu(), item })

async function selectThenHide(selectMode: boolean) {
  if (selectMode)
    await userEvent.click(screen.getByRole('button', { name: 'Select' }))
  await userEvent.click(box('Ocean Alley 1'))
  const search = screen.getByRole('combobox', { name: 'Search and filter' })
  await userEvent.type(search, 'Julia')
  // Closes the suggestions, which hold the page inert while open.
  await userEvent.keyboard('{Escape}')
  await userEvent.click(box('Julia Jacklin 1'))
  return search
}

describe.each(LAYOUTS)(
  '%s bulk selection across a search',
  { timeout: 30_000 },
  (_, layout, selectMode) => {
    it('keeps what a search hides, says so, and View shows it', async () => {
      render(<Bulk layout={layout} onExport={vi.fn()} onDelete={vi.fn()} />)
      const search = await selectThenHide(selectMode)
      await expect.poll(() => bar().textContent).toContain('2 selected')
      expect(bar().textContent).toContain('1 hidden by search')
      await pickFromMenu('View selected')
      await expect
        .poll(() =>
          screen
            .getAllByRole('checkbox', { name: /^Select (?!page|loaded)/ })
            .map((one) => one.getAttribute('aria-label'))
            .sort()
        )
        .toEqual(['Select Julia Jacklin 1', 'Select Ocean Alley 1'])
      await userEvent.click(screen.getByRole('button', { name: 'Show all' }))
      expect(search).toHaveValue('Julia')
    })

    it('acts on every selected record, and its confirm says some are hidden', async () => {
      const onExport = vi.fn()
      const onDelete = vi.fn()
      render(<Bulk layout={layout} onExport={onExport} onDelete={onDelete} />)
      await selectThenHide(selectMode)
      await userEvent.click(
        within(bar()).getByRole('button', { name: /Delete/ })
      )
      const dialog = await screen.findByRole('alertdialog')
      expect(dialog.textContent).toMatch(/^Delete 2\W+records\?/)
      expect(dialog.textContent).toContain('Includes 1 hidden by your search.')
      await userEvent.click(
        within(dialog).getByRole('button', { name: 'Cancel' })
      )
      await userEvent.click(
        within(bar()).getByRole('button', { name: /Export/ })
      )
      await expect.poll(() => onExport.mock.calls.length).toBe(1)
      expect(
        (onExport.mock.calls[0]![0] as { ids: string[] }).ids
      ).toHaveLength(2)
    })
  }
)
