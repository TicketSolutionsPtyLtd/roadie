import { useState } from 'react'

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
import { page, userEvent } from 'vitest/browser'

import {
  STILL,
  loadBrandFont,
  useStylesheet
} from '@oztix/roadie-browser-testing/stylesheet'
import type { RecordView } from '@oztix/roadie-core/records'

import roadieCss from '../../../vitest.browser.css?inline'
import { RecordGrid } from '../RecordGrid'
import { RecordTable, tableColumns } from '../RecordTable'
import {
  type TestShow,
  actionsMenu,
  showFields,
  startSelecting,
  testShows
} from './testUtils'
import type { RecordsViewHandlers } from './viewHandlers'

const TIMEOUT = { timeout: 20_000 }

let removeStylesheets = () => {}
beforeAll(async () => {
  const removeRoadie = useStylesheet(roadieCss)
  const removeStill = useStylesheet(STILL)
  removeStylesheets = () => {
    removeStill()
    removeRoadie()
  }
  await loadBrandFont()
})
afterAll(() => removeStylesheets())
afterEach(async () => {
  cleanup()
  await page.viewport(1280, 800)
})

const column = tableColumns<TestShow>(showFields)
const columns = [column.field('show', { pin: true }), column.field('city')]
const upcoming: RecordView = {
  id: 'upcoming',
  name: 'Upcoming',
  query: { search: '', filters: [], sort: [] },
  layout: { type: 'table' }
}
const changed: RecordView = {
  ...upcoming,
  query: { ...upcoming.query, search: 'Perth' }
}

/** An app that keeps its saved views, the open one first. */
function Shows({
  view: initialView = changed,
  baseline: initialBaseline = upcoming,
  saved = true,
  ...handlers
}: RecordsViewHandlers & {
  view?: RecordView
  baseline?: RecordView
  /** Whether the screen opened a saved view. */
  saved?: boolean
}) {
  const [baseline, setBaseline] = useState(initialBaseline)
  const [view, setView] = useState(initialView)
  const open = (next: RecordView) => {
    setBaseline(next)
    setView(next)
  }
  return (
    <RecordTable
      caption='Shows'
      data={testShows(20)}
      fields={showFields}
      columns={columns}
      view={view}
      onViewChange={setView}
      baseline={saved ? baseline : undefined}
      bulkActions={[{ label: 'Export', onAction: () => {} }]}
      actions={[
        { label: 'Export CSV', onAction: () => {} },
        { label: 'Print door list', onAction: () => {} }
      ]}
      viewActions={{
        onSave: setBaseline,
        onSaveAs: (next) => open({ ...next, id: 'new' }),
        onRename: setBaseline,
        onDuplicate: (next) => open({ ...next, id: 'copy' }),
        onSetDefault: () => {},
        onDelete: () => open({ ...upcoming, id: 'all', name: 'All' }),
        ...handlers
      }}
    />
  )
}

/** A table whose app decides which saved view is open. */
const Opened = ({
  baseline,
  ...viewActions
}: RecordsViewHandlers & { baseline?: RecordView }) => (
  <RecordTable
    caption='Shows'
    data={testShows(20)}
    fields={showFields}
    columns={columns}
    baseline={baseline}
    viewActions={viewActions}
  />
)

const strip = () => screen.queryByRole('group', { name: 'Unsaved changes' })
const inStrip = (name: string) => within(strip()!).getByRole('button', { name })
const viewButton = () => screen.getByRole('button', { name: 'View' })
const header = () =>
  document.querySelector<HTMLElement>('[data-slot="records-header"]')!
const rect = (element: Element) => element.getBoundingClientRect()

/** The controls that show in the header's row, not the strip's. */
const rowControls = () =>
  [
    header().querySelector('[data-slot="query-field"]')!,
    ...header().querySelectorAll('button')
  ].filter(
    (control) =>
      rect(control).width > 0 &&
      !strip()?.contains(control) &&
      !(
        control.matches('button') &&
        control.closest('[data-slot="query-field"]')
      )
  )

async function manage(name: string) {
  await userEvent.click(viewButton())
  const drawer = await screen.findByRole('dialog', { name: 'View' })
  await userEvent.click(
    await within(drawer).findByRole('button', { name }, TIMEOUT)
  )
  return drawer
}
const nameField = async (dialog: string) =>
  within(
    await screen.findByRole('dialog', { name: dialog })
  ).getByRole<HTMLInputElement>('textbox', { name: 'Name' })

describe.each([375, 1280])('the standard header at %ipx', TIMEOUT, (width) => {
  const expectOneRow = () => {
    const controls = rowControls()
    const bounds = rect(header())
    expect(new Set(controls.map((control) => rect(control).top)).size).toBe(1)
    for (const control of controls) {
      expect(rect(control).left).toBeGreaterThanOrEqual(bounds.left - 0.5)
      expect(rect(control).right).toBeLessThanOrEqual(bounds.right + 0.5)
    }
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width)
  }

  it('fits the search, View and the actions on one row', async () => {
    await page.viewport(width, 800)
    render(<Shows view={upcoming} />)
    await expect.poll(actionsMenu).not.toBeNull()
    expectOneRow()
    expect(viewButton()).toBeVisible()
  })

  it('keeps the strip inside the header, under the row', async () => {
    await page.viewport(width, 800)
    render(<Shows />)
    await expect.poll(strip).not.toBeNull()
    expectOneRow()
    const row = Math.max(...rowControls().map((each) => rect(each).bottom))
    expect(rect(strip()!).top).toBeGreaterThanOrEqual(row)
    expect(rect(strip()!).right).toBeLessThanOrEqual(rect(header()).right)
  })
})

describe('Select in the standard header’s menu', TIMEOUT, () => {
  it('keeps one row on a phone in Select mode, and hands focus over and back', async () => {
    // A 375px phone, less the page's padding.
    await page.viewport(343, 800)
    render(<Shows view={upcoming} />)
    await startSelecting(userEvent)
    const done = screen.getByRole('button', { name: 'Done' })
    await expect.poll(() => document.activeElement).toBe(done)
    for (const label of ['Select all', 'Deselect all']) {
      const all = screen.getByRole('button', { name: label })
      const tops = rowControls().map((each) => rect(each).top)
      // A hovered button lifts by a pixel.
      expect(Math.max(...tops) - Math.min(...tops)).toBeLessThanOrEqual(1)
      await userEvent.click(all)
    }
    await userEvent.click(done)
    await expect.poll(() => document.activeElement).toBe(actionsMenu())
  })

  it('leaves Select out on a wide table, which has checkboxes', async () => {
    render(<Shows view={upcoming} />)
    await userEvent.click(actionsMenu()!)
    await screen.findByRole('menuitem', { name: 'Print door list' })
    expect(screen.queryByRole('menuitem', { name: 'Select' })).toBeNull()
  })

  it('keeps no empty menu in Select mode beside a wide grid’s one action', async () => {
    render(
      <RecordGrid
        caption='Shows'
        data={testShows(20)}
        fields={showFields}
        card={{ title: 'show' }}
        bulkActions={[{ label: 'Export', onAction: () => {} }]}
        actions={[{ label: 'Export CSV', onAction: () => {} }]}
      />
    )
    await startSelecting(userEvent)
    expect(screen.getByRole('button', { name: 'Export CSV' })).toBeVisible()
    expect(actionsMenu()).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Done' }))
    await expect.poll(() => document.activeElement).toBe(actionsMenu())
  })

  it('returns focus to Select page as a wide table’s selection clears', async () => {
    render(<Shows view={upcoming} />)
    const all = screen.getByRole('checkbox', { name: 'Select page' })
    await userEvent.click(all)
    await screen.findByRole('toolbar', { name: 'Bulk actions' })
    screen.getByRole('button', { name: 'Export' }).focus()
    await userEvent.keyboard('{Escape}')
    await expect
      .poll(() => screen.queryByRole('toolbar', { name: 'Bulk actions' }))
      .toBeNull()
    expect(document.activeElement).toBe(
      screen.getByRole('checkbox', { name: 'Select page' })
    )
  })

  it('moves no focus as a wide table’s last pick clears without it', async () => {
    render(<Shows view={upcoming} />)
    const [, first] = screen.getAllByRole('checkbox')
    await userEvent.click(first!)
    await screen.findByRole('toolbar', { name: 'Bulk actions' })
    first!.blur()
    // A click that takes no focus, as Safari's on a button.
    first!.click()
    await expect
      .poll(() => screen.queryByRole('toolbar', { name: 'Bulk actions' }))
      .toBeNull()
    expect(document.activeElement).toBe(document.body)
  })

  it('ends a wide table’s row at View with no actions to show', async () => {
    render(
      <RecordTable
        caption='Shows'
        data={testShows(20)}
        fields={showFields}
        columns={columns}
        bulkActions={[{ label: 'Export', onAction: () => {} }]}
      />
    )
    await expect
      .poll(() => rect(header()).right - rect(viewButton()).right)
      .toBeLessThan(1)
  })
})

describe('Records.ViewChanges', TIMEOUT, () => {
  it('shows only while the view differs from its baseline', async () => {
    render(<Shows view={upcoming} />)
    expect(strip()).toBeNull()
    await userEvent.fill(
      screen.getByRole('combobox', { name: 'Search and filter' }),
      'Perth'
    )
    await userEvent.keyboard('{Enter}')
    await expect.poll(strip).not.toBeNull()
  })

  it('resets, handing focus to View', async () => {
    render(<Shows />)
    await userEvent.click(inStrip('Reset'))
    await expect.poll(strip).toBeNull()
    expect(
      screen.getByRole('combobox', { name: 'Search and filter' })
    ).toHaveValue('')
    expect(document.activeElement).toBe(viewButton())
  })

  it('saves under the baseline’s id and name', async () => {
    const onSave = vi.fn()
    render(<Shows view={{ ...changed, id: 'x', name: 'X' }} onSave={onSave} />)
    await userEvent.click(inStrip('Save'))
    await expect.poll(() => onSave.mock.calls).toEqual([[changed]])
  })

  it('goes once the app saves', async () => {
    render(<Shows />)
    await userEvent.click(inStrip('Save'))
    await expect.poll(strip).toBeNull()
    expect(document.activeElement).toBe(viewButton())
  })

  it('shows a rejection’s message, and keeps the changes', async () => {
    render(<Shows onSave={() => Promise.reject(new Error('You’re offline'))} />)
    await userEvent.click(inStrip('Save'))
    await expect
      .poll(() => screen.queryByRole('alert')?.textContent)
      .toBe('You’re offline')
    expect(inStrip('Save')).toBeEnabled()
  })

  it('saves as new under a name, without the id', async () => {
    const onSaveAs = vi.fn()
    render(<Shows onSaveAs={onSaveAs} />)
    await userEvent.click(inStrip('Save as new'))
    await userEvent.fill(await nameField('Save as new view'), 'Perth shows')
    await userEvent.keyboard('{Enter}')
    await expect
      .poll(() => onSaveAs.mock.calls)
      .toEqual([
        [{ query: changed.query, layout: changed.layout, name: 'Perth shows' }]
      ])
    await expect.poll(() => screen.queryByRole('dialog')).toBeNull()
    await expect.poll(() => document.activeElement).toBe(inStrip('Save as new'))
  })

  it('hands focus to View once the app opens the new view', async () => {
    render(<Shows />)
    await userEvent.click(inStrip('Save as new'))
    await userEvent.fill(await nameField('Save as new view'), 'Perth shows')
    await userEvent.keyboard('{Enter}')
    await expect.poll(() => screen.queryByRole('dialog')).toBeNull()
    expect(strip()).toBeNull()
    await expect.poll(() => document.activeElement).toBe(viewButton())
  })

  it('leaves out Save for a view people can’t change', async () => {
    render(<Shows onSave={undefined} />)
    expect(within(strip()!).queryByRole('button', { name: 'Save' })).toBeNull()
    expect(inStrip('Save as new')).toBeVisible()
  })
})

describe('Records.View’s Manage section', TIMEOUT, () => {
  it('renames the baseline, not the changes, and stays open', async () => {
    const onRename = vi.fn()
    render(<Shows onRename={onRename} />)
    const drawer = await manage('Rename')
    const name = await nameField('Rename view')
    await expect.poll(() => document.activeElement).toBe(name)
    await userEvent.fill(name, 'Coming up')
    await userEvent.keyboard('{Enter}')
    await expect
      .poll(() => onRename.mock.calls)
      .toEqual([[{ ...upcoming, name: 'Coming up' }]])
    await expect
      .poll(() => document.activeElement)
      .toBe(within(drawer).getByRole('button', { name: 'Rename' }))
  })

  it('duplicates the baseline under a name, then closes', async () => {
    const onDuplicate = vi.fn()
    render(<Shows onDuplicate={onDuplicate} />)
    await manage('Duplicate')
    const name = await nameField('Duplicate view')
    expect(name.value).toBe('Upcoming copy')
    await expect.poll(() => document.activeElement).toBe(name)
    await userEvent.keyboard('{Enter}')
    await expect
      .poll(() => onDuplicate.mock.calls)
      .toEqual([
        [
          {
            query: upcoming.query,
            layout: upcoming.layout,
            name: 'Upcoming copy'
          }
        ]
      ])
    await expect.poll(() => screen.queryByRole('dialog')).toBeNull()
    await expect.poll(() => document.activeElement).toBe(viewButton())
  })

  it('sets the default, and shows a rejection’s message', async () => {
    const onSetDefault = vi
      .fn()
      .mockRejectedValueOnce(new Error('Only owners can do that'))
    render(<Shows onSetDefault={onSetDefault} />)
    const drawer = await manage('Set as default')
    expect(await within(drawer).findByRole('alert')).toHaveTextContent(
      'Only owners can do that'
    )
    await userEvent.click(
      within(drawer).getByRole('button', { name: 'Set as default' })
    )
    await expect.poll(() => within(drawer).queryByRole('alert')).toBeNull()
    expect(onSetDefault.mock.calls).toEqual([[upcoming], [upcoming]])
  })

  it('asks before deleting, keeps a failure in the dialog, then closes', async () => {
    const onDelete = vi
      .fn()
      .mockRejectedValueOnce(new Error('Someone else is using this view'))
    render(<Shows onDelete={onDelete} />)
    await manage('Delete')
    const confirm = await screen.findByRole('alertdialog', {
      name: 'Delete Upcoming?'
    })
    const remove = within(confirm).getByRole('button', { name: 'Delete view' })
    await userEvent.click(remove)
    expect(await within(confirm).findByRole('alert')).toHaveTextContent(
      'Someone else is using this view'
    )
    await userEvent.click(remove)
    await expect.poll(() => screen.queryByRole('alertdialog')).toBeNull()
    await expect.poll(() => screen.queryByRole('dialog')).toBeNull()
    expect(onDelete.mock.calls).toEqual([[upcoming], [upcoming]])
    await expect.poll(() => document.activeElement).toBe(viewButton())
  })

  it.each(['Rename', 'Delete'])(
    '%s acts on the view it opened for, though the app opens another',
    async (action) => {
      const handler = vi.fn()
      const props = { onRename: handler, onDelete: handler }
      const { rerender } = render(<Opened baseline={upcoming} {...props} />)
      await manage(action)
      const dialog = await screen.findByRole(
        action === 'Rename' ? 'dialog' : 'alertdialog',
        { name: action === 'Rename' ? 'Rename view' : 'Delete Upcoming?' }
      )
      const past = { ...upcoming, id: 'past', name: 'Past' }
      rerender(<Opened baseline={past} {...props} />)
      await userEvent.click(
        within(dialog).getByRole('button', {
          name: action === 'Rename' ? 'Rename' : 'Delete view'
        })
      )
      await expect.poll(() => handler.mock.calls).toEqual([[upcoming]])
    }
  )

  it.each([
    ['Rename', 'onRename', () => Promise.reject(new Error('Name taken'))],
    [
      'Duplicate',
      'onDuplicate',
      () => {
        throw new Error('Name taken')
      }
    ]
  ] as const)(
    '%s keeps its dialog open with the message when it fails',
    async (action, handler, fail) => {
      render(<Shows {...{ [handler]: fail }} />)
      await manage(action)
      const name = await nameField(`${action} view`)
      await userEvent.fill(name, 'Past')
      await userEvent.keyboard('{Enter}')
      await expect.poll(() => name.getAttribute('aria-invalid')).toBe('true')
      expect(screen.getByText('Name taken')).toBeVisible()
      expect(name).toHaveValue('Past')
    }
  )

  it('closes after deleting the last saved view', async () => {
    function LastView() {
      const [baseline, setBaseline] = useState<RecordView | undefined>(upcoming)
      return (
        <Opened
          baseline={baseline}
          onDelete={async () => setBaseline(undefined)}
        />
      )
    }
    render(<LastView />)
    await manage('Delete')
    await userEvent.click(
      await screen.findByRole('button', { name: 'Delete view' })
    )
    await expect.poll(() => screen.queryByRole('alertdialog')).toBeNull()
    await expect.poll(() => screen.queryByRole('dialog')).toBeNull()
    await expect.poll(() => document.activeElement).toBe(viewButton())
  })

  it('offers Save as new for a view no one has saved', async () => {
    const onSaveAs = vi.fn()
    render(<Shows saved={false} onSaveAs={onSaveAs} />)
    expect(strip()).toBeNull()
    await manage('Save as new')
    expect(screen.queryByRole('button', { name: 'Rename' })).toBeNull()
    await userEvent.fill(await nameField('Save as new view'), 'Perth shows')
    await userEvent.keyboard('{Enter}')
    await expect
      .poll(() => onSaveAs.mock.lastCall?.[0].name)
      .toBe('Perth shows')
  })
})
