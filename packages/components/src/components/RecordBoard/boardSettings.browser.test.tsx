import { cleanup, render, screen, within } from '@testing-library/react'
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
  pickMenuItem,
  pickOption,
  waitPopupGone
} from '@oztix/roadie-browser-testing'
import {
  loadBrandFont,
  useStylesheet
} from '@oztix/roadie-browser-testing/stylesheet'
import {
  type RecordView,
  recordFields,
  recordViewFromSearchParams,
  recordViewToSearchParams
} from '@oztix/roadie-core/records'

import roadieCss from '../../../vitest.browser.css?inline'
import { releaseDragPointer } from '../../css/testUtils'
import {
  type TestShow,
  groupedShowFields,
  testShows
} from '../Records/testUtils'
import { Shows, cellTitles, lane, titles } from './boardTestUtils'

let removeStylesheet = () => {}
beforeAll(async () => {
  removeStylesheet = useStylesheet(roadieCss)
  await loadBrandFont()
})
afterAll(() => removeStylesheet())
afterEach(async () => {
  cleanup()
  await releaseDragPointer()
  window.scrollTo(0, 0)
})

const shows = testShows(4)
const columns = () =>
  [...document.querySelectorAll('[data-slot="record-board-column"]')].map(
    (one) => one.getAttribute('aria-label')
  )
const lanes = () =>
  [...document.querySelectorAll('[data-slot="record-board-lane"]')].map((one) =>
    one.getAttribute('aria-label')
  )
const lastLayout = (onViewChange: ReturnType<typeof vi.fn>) =>
  (onViewChange.mock.lastCall![0] as RecordView).layout

const configure = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(screen.getByRole('button', { name: 'Configure board' }))
  return screen.findByRole('dialog', { name: 'Configure board' })
}
const combobox = (panel: HTMLElement, name: string) =>
  within(panel).findByRole('combobox', { name }, { timeout: 5000 })

describe('RecordBoard settings in a browser', { timeout: 30_000 }, () => {
  it('switches the columns to another option field, never to none, and writes the view', async () => {
    const user = userEvent.setup()
    const onViewChange = vi.fn()
    render(
      <Shows
        header
        shows={shows}
        fields={groupedShowFields}
        onViewChange={onViewChange}
      />
    )
    const panel = await configure(user)
    const columnsBox = await combobox(panel, 'Columns')
    expect(columnsBox).toHaveTextContent('Status')
    await user.click(columnsBox)
    const options = (await screen.findAllByRole('option')).map(
      (option) => option.textContent
    )
    // Option fields only, as a move writes the card's value, and no None.
    expect(options).toEqual(['Show', 'City', 'Status'])
    await user.keyboard('{Escape}')
    await waitPopupGone()
    await pickOption(user, { from: columnsBox, option: 'City' })
    expect(lastLayout(onViewChange)).toEqual({
      type: 'board',
      groupBy: ['city']
    })
    await expect
      .poll(columns)
      .toEqual([
        'Brisbane',
        'Melbourne',
        'Sydney',
        'Perth',
        'Hobart',
        'No city'
      ])
    expect(titles('Melbourne')).toEqual(['Ball Park Music 1'])
  })

  it('adds lanes from Lanes, leaving out the columns field, and removes them with None', async () => {
    const user = userEvent.setup()
    const onViewChange = vi.fn()
    render(
      <Shows
        header
        shows={shows}
        fields={groupedShowFields}
        onViewChange={onViewChange}
      />
    )
    const panel = await configure(user)
    const lanesBox = await combobox(panel, 'Lanes')
    expect(lanesBox).toHaveTextContent('None')
    await user.click(lanesBox)
    expect(
      (await screen.findAllByRole('option')).map((option) => option.textContent)
    ).toEqual(['None', 'Show', 'City'])
    await user.keyboard('{Escape}')
    await waitPopupGone()
    await pickOption(user, { from: lanesBox, option: 'City' })
    expect(lastLayout(onViewChange)).toEqual({
      type: 'board',
      groupBy: ['status', 'city']
    })
    await expect.poll(lanes).toContain('Melbourne')
    expect(cellTitles('Melbourne', 'Sold out')).toEqual(['Ball Park Music 1'])

    await pickOption(user, { from: lanesBox, option: 'None' })
    expect(lastLayout(onViewChange)).toEqual({
      type: 'board',
      groupBy: ['status']
    })
    await expect.poll(lanes).toEqual([])
    expect(titles('Sold out')).toEqual(['Ball Park Music 1'])
  })

  it('keeps a view’s third level while the lanes stay, and drops it with them', async () => {
    const user = userEvent.setup()
    const onViewChange = vi.fn()
    const fields = [
      ...groupedShowFields,
      recordFields<TestShow & { tier?: string }>().option('tier', {
        label: 'Tier',
        options: [{ value: 'headline', label: 'Headline' }]
      })
    ]
    render(
      <Shows
        header
        shows={shows}
        fields={fields}
        defaultView={{
          layout: { type: 'board', groupBy: ['status', 'city', 'show'] }
        }}
        onViewChange={onViewChange}
      />
    )
    const panel = await configure(user)
    // The board draws two levels, so it offers two.
    await combobox(panel, 'Columns')
    expect(
      within(panel)
        .getAllByRole('combobox')
        .filter((box) => box.closest('section'))
        .map(
          (box) =>
            box.closest('[data-slot="field"]')?.querySelector('label')
              ?.textContent
        )
    ).toEqual(['Columns', 'Lanes'])
    await pickOption(user, {
      from: await combobox(panel, 'Columns'),
      option: 'Tier'
    })
    expect(lastLayout(onViewChange)).toEqual({
      type: 'board',
      groupBy: ['tier', 'city', 'show']
    })
    await pickOption(user, {
      from: await combobox(panel, 'Lanes'),
      option: 'None'
    })
    expect(lastLayout(onViewChange)).toEqual({
      type: 'board',
      groupBy: ['tier']
    })
  })

  it('names a view’s third level once when it moves up to the lanes', async () => {
    const user = userEvent.setup()
    const onViewChange = vi.fn()
    render(
      <Shows
        header
        shows={shows}
        fields={groupedShowFields}
        defaultView={{
          layout: { type: 'board', groupBy: ['status', 'city', 'show'] }
        }}
        onViewChange={onViewChange}
      />
    )
    const panel = await configure(user)
    await pickOption(user, {
      from: await combobox(panel, 'Lanes'),
      option: 'Show'
    })
    expect(lastLayout(onViewChange)).toEqual({
      type: 'board',
      groupBy: ['status', 'show']
    })
  })

  it('drops the lanes when their field becomes the columns', async () => {
    const user = userEvent.setup()
    const onViewChange = vi.fn()
    render(
      <Shows
        header
        shows={shows}
        fields={groupedShowFields}
        groupBy={['status', 'city']}
        onViewChange={onViewChange}
      />
    )
    const panel = await configure(user)
    await pickOption(user, {
      from: await combobox(panel, 'Columns'),
      option: 'City'
    })
    expect(lastLayout(onViewChange)).toEqual({
      type: 'board',
      groupBy: ['city']
    })
    await expect.poll(lanes).toEqual([])
    expect(await combobox(panel, 'Lanes')).toHaveTextContent('None')
  })

  it('opens the new lanes and keeps the session’s collapsed ones for when their field comes back', async () => {
    const user = userEvent.setup()
    render(
      <Shows
        header
        shows={shows}
        fields={groupedShowFields}
        groupBy={['status', 'city']}
      />
    )
    const isOpen = (name: string) =>
      within(lane(name)).getByRole('heading').closest('details')!.open
    await user.click(
      within(lane('Melbourne')).getByRole('heading').closest('summary')!
    )
    expect(isOpen('Melbourne')).toBe(false)
    const panel = await configure(user)
    await pickOption(user, {
      from: await combobox(panel, 'Lanes'),
      option: 'Show'
    })
    await expect.poll(lanes).toContain('Ball Park Music 1')
    expect(isOpen('Ball Park Music 1')).toBe(true)
    await pickOption(user, {
      from: await combobox(panel, 'Lanes'),
      option: 'City'
    })
    await expect.poll(lanes).toContain('Melbourne')
    expect(isOpen('Melbourne')).toBe(false)
    expect(isOpen('Brisbane')).toBe(true)
  })

  it('keeps the columns and lanes in a saved view and the URL', async () => {
    const user = userEvent.setup()
    const onViewChange = vi.fn()
    const { unmount } = render(
      <Shows
        header
        shows={shows}
        fields={groupedShowFields}
        onViewChange={onViewChange}
      />
    )
    const panel = await configure(user)
    await pickOption(user, {
      from: await combobox(panel, 'Columns'),
      option: 'City'
    })
    await pickOption(user, {
      from: await combobox(panel, 'Lanes'),
      option: 'Status'
    })
    const view = onViewChange.mock.lastCall![0] as RecordView
    const params = recordViewToSearchParams(view)
    expect(params.get('layout')).toBe('board')
    expect(params.get('groupBy')).toBe('city,status')
    unmount()

    const restored = recordViewFromSearchParams(params, groupedShowFields).view
    render(
      <Shows
        header
        shows={shows}
        fields={groupedShowFields}
        defaultView={restored}
      />
    )
    expect(cellTitles('Sold out', 'Melbourne')).toEqual(['Ball Park Music 1'])
    const again = await configure(user)
    expect(await combobox(again, 'Columns')).toHaveTextContent('City')
    expect(await combobox(again, 'Lanes')).toHaveTextContent('Status')
  })

  it('draws the definition’s columns for a board view the URL gives no groupBy', () => {
    const { view } = recordViewFromSearchParams(
      new URLSearchParams('layout=board'),
      groupedShowFields
    )
    render(
      <Shows shows={shows} fields={groupedShowFields} defaultView={view} />
    )
    expect(columns()).toEqual(['On sale', 'Sold out', 'Cancelled', 'No status'])
  })

  it('keeps a card mid-move where it is going as the grouping changes', async () => {
    const user = userEvent.setup()
    let finish = () => {}
    const onMove = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          finish = resolve
        })
    )
    render(
      <Shows header shows={shows} fields={groupedShowFields} onMove={onMove} />
    )
    await pickMenuItem(user, {
      from: screen.getByRole('button', { name: 'Reorder Ocean Alley 1' }),
      item: 'Move Ocean Alley 1 to Sold out'
    })
    expect(onMove).toHaveBeenCalledOnce()
    const panel = await configure(user)
    await pickOption(user, {
      from: await combobox(panel, 'Columns'),
      option: 'City'
    })
    await pickOption(user, {
      from: await combobox(panel, 'Lanes'),
      option: 'Status'
    })
    await expect
      .poll(() => cellTitles('Sold out', 'Brisbane'))
      .toEqual(['Ocean Alley 1'])
    finish()
    await expect
      .poll(() => cellTitles('Sold out', 'Brisbane'))
      .toEqual(['Ocean Alley 1'])
    expect(cellTitles('On sale', 'Brisbane')).toEqual([])
  })
})
