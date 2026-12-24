import {
  ListBulletsIcon,
  SquaresFourIcon,
  TicketIcon
} from '@phosphor-icons/react'
import { render, screen, waitFor, within } from '@testing-library/react'
import {
  afterAll,
  beforeAll,
  describe,
  expect,
  it,
  onTestFinished,
  vi
} from 'vitest'
import { userEvent, page as viewport } from 'vitest/browser'

import { pickMenuItem } from '@oztix/roadie-browser-testing'
import { recordFields } from '@oztix/roadie-core/records'

import { Editor } from '.'
import roadieCss from '../../vitest.browser.css?inline'
import {
  type EditorBlock,
  type EditorNodeViewProps,
  Node,
  NodeViewWrapper,
  mergeAttributes,
  reactNodeView
} from '../extensions'
import type { EditorValue } from '../schema'
import { clickIntoEditor } from './testUtils'

const LABEL = 'Page'

let style: HTMLStyleElement
beforeAll(async () => {
  style = document.createElement('style')
  style.textContent = `${roadieCss} body { padding: 64px; }`
  document.head.append(style)
  // Lazy in the drawer, so a cold load can outlast the first wait for it.
  await import('./EditorRecordsPicker')
})
afterAll(() => style.remove())

const names = [
  'Marzipan Thunderclap',
  'Ochre Kite Weekender',
  'Lampshade Disco'
]
const venues = ['Kazoo Hollow Room', 'Antler Kettle Hall']
// Enough for more than one page, so a search finds what isn't on screen.
const events = Array.from({ length: 60 }, (_, index) => ({
  id: `event-${index}`,
  name: `${names[index % names.length]} ${Math.floor(index / names.length) + 1}`,
  venue: venues[index % venues.length]!
}))

const field = recordFields()
const fields = [
  field.text('name', { label: 'Event' }),
  field.text('venue', { label: 'Venue' })
]

function FeaturedView({ node }: EditorNodeViewProps) {
  return (
    <NodeViewWrapper>
      <p>Featured: {String(node.attrs.layout)}</p>
    </NodeViewWrapper>
  )
}

const featured: EditorBlock = {
  label: 'Featured events',
  icon: TicketIcon,
  settings: [
    {
      name: 'layout',
      label: 'Layout',
      type: 'choice',
      options: [
        {
          value: 'card',
          label: 'Card',
          icon: SquaresFourIcon,
          description: 'An image above each event.'
        },
        {
          value: 'list',
          label: 'List',
          icon: ListBulletsIcon,
          description: 'One line for each event.'
        }
      ]
    },
    {
      name: 'count',
      label: 'How many',
      type: 'choice',
      options: [
        { value: '3', label: '3' },
        { value: '6', label: '6' },
        { value: '9', label: '9' }
      ]
    },
    {
      name: 'events',
      label: 'Events',
      type: 'records',
      data: events,
      fields,
      row: { title: 'name', description: 'venue' },
      recordName: { one: 'event', other: 'events' },
      max: 3
    }
  ],
  node: Node.create({
    name: 'featured',
    group: 'block',
    atom: true,
    addAttributes: () => ({
      layout: { default: 'card' },
      count: { default: '3' },
      events: { default: [] }
    }),
    parseHTML: () => [{ tag: 'div[data-featured]' }],
    renderHTML: ({ HTMLAttributes }) => [
      'div',
      mergeAttributes(HTMLAttributes, { 'data-featured': '' })
    ],
    addNodeView: () => reactNodeView(FeaturedView)
  })
}

const pageWith = (attrs: Record<string, unknown>): EditorValue => ({
  version: 1,
  preset: 'blocks',
  doc: {
    type: 'doc',
    content: [
      {
        type: 'paragraph',
        attrs: { blockId: 'intro' },
        content: [{ type: 'text', text: 'Doors 7pm' }]
      },
      { type: 'featured', attrs: { blockId: 'featured', ...attrs } }
    ]
  }
})

async function openSettings(attrs: Record<string, unknown> = {}) {
  const onValueChange = vi.fn()
  render(
    <Editor
      aria-label={LABEL}
      extensions={[featured]}
      defaultValue={pageWith(attrs)}
      onValueChange={onValueChange}
    />
  )
  await clickIntoEditor(await screen.findByText('Doors 7pm'))
  await userEvent.keyboard('{End}{ArrowDown}{Enter}')
  const drawer = await screen.findByRole('dialog', {
    name: 'Featured events settings'
  })
  return { drawer, onValueChange }
}

const pick = (picker: HTMLElement, title: string) =>
  within(picker).getByRole('checkbox', { name: `Select ${title}` })

// The records load as Choose opens them.
async function pickerOpened() {
  const picker = await screen.findByRole('dialog', { name: 'Choose events' })
  await within(picker).findByRole('combobox', { name: 'Search and filter' })
  return picker
}

const savedAttrs = (onValueChange: ReturnType<typeof vi.fn>) =>
  (onValueChange.mock.lastCall![0] as EditorValue).doc.content![1]!.attrs

describe('Editor setting patterns', () => {
  it('picks a described choice from its radio group by keyboard', async () => {
    const { drawer, onValueChange } = await openSettings()
    const group = within(drawer).getByRole('radiogroup', { name: 'Layout' })
    const card = within(group).getByRole('radio', { name: /^Card/ })
    const list = within(group).getByRole('radio', { name: /^List/ })
    expect(card).toBeChecked()
    expect(list).not.toBeChecked()
    expect(card).not.toHaveAttribute('aria-current')
    expect(card).toHaveAccessibleDescription('An image above each event.')
    expect(list).toHaveAttribute('tabindex', '-1')

    card.focus()
    await userEvent.keyboard('{ArrowDown}')
    expect(list).toHaveFocus()
    await waitFor(() => expect(list).toBeChecked())
    expect(card).not.toBeChecked()
    expect(list).toHaveAttribute('tabindex', '0')
    expect(savedAttrs(onValueChange)).toMatchObject({ layout: 'list' })
    expect(await screen.findByText('Featured: list')).toBeVisible()

    await userEvent.keyboard('{Home}')
    expect(card).toHaveFocus()
    await waitFor(() =>
      expect(savedAttrs(onValueChange)).toMatchObject({ layout: 'card' })
    )
    await userEvent.keyboard('{End}')
    expect(list).toHaveFocus()
    await waitFor(() => expect(list).toBeChecked())
    await userEvent.keyboard('{ArrowUp}')
    expect(card).toHaveFocus()
    await waitFor(() => expect(card).toBeChecked())
  })

  it('shows a choice of three numbers as buttons', async () => {
    const { drawer } = await openSettings({ count: '6' })

    const group = within(drawer).getByRole('group', { name: 'How many' })

    expect(
      within(group)
        .getAllByRole('button')
        .map((button) => [button.textContent, button.ariaPressed])
    ).toEqual([
      ['3', 'false'],
      ['6', 'true'],
      ['9', 'false']
    ])
  })

  it('adds, removes and limits the records chosen, keeping picks across a search', async () => {
    const { drawer, onValueChange } = await openSettings({
      events: ['event-1']
    })
    const chosen = () =>
      within(drawer)
        .getAllByRole('button', { name: /^Remove / })
        .map((remove) => remove.getAttribute('aria-label'))
    expect(chosen()).toEqual(['Remove Ochre Kite Weekender 1'])

    await userEvent.click(
      within(drawer).getByRole('button', { name: 'Choose events' })
    )
    const picker = await pickerOpened()
    expect(pick(picker, 'Ochre Kite Weekender 1')).toBeChecked()
    await userEvent.click(pick(picker, 'Marzipan Thunderclap 1'))
    const search = within(picker).getByRole('combobox', {
      name: 'Search and filter'
    })
    await userEvent.type(search, 'Lampshade')
    // Closes the suggestions, which hold the list inert while open.
    await userEvent.keyboard('{Escape}')
    expect(screen.getByRole('dialog', { name: 'Choose events' })).toBe(picker)
    await expect
      .poll(() => within(picker).queryByText('Marzipan Thunderclap 1'))
      .toBe(null)
    // A narrow header gives a focused search its own row, so leaving it
    // moves the records; leave it first, as a click there would mid-press.
    search.blur()
    await userEvent.click(pick(picker, 'Lampshade Disco 1'))
    await userEvent.clear(search)
    await expect
      .poll(() => pick(picker, 'Marzipan Thunderclap 1'))
      .toBeChecked()
    expect(pick(picker, 'Lampshade Disco 2')).toHaveAttribute(
      'aria-disabled',
      'true'
    )
    await userEvent.click(within(picker).getByRole('button', { name: 'Done' }))

    await waitFor(() =>
      expect(chosen()).toEqual([
        'Remove Ochre Kite Weekender 1',
        'Remove Marzipan Thunderclap 1',
        'Remove Lampshade Disco 1'
      ])
    )
    expect(savedAttrs(onValueChange)).toMatchObject({
      events: ['event-1', 'event-0', 'event-2']
    })
    await userEvent.click(
      within(drawer).getByRole('button', {
        name: 'Remove Marzipan Thunderclap 1'
      })
    )
    await waitFor(() =>
      expect(savedAttrs(onValueChange)).toMatchObject({
        events: ['event-1', 'event-2']
      })
    )

    await pickMenuItem(userEvent, {
      from: within(drawer).getAllByRole('button', { name: /^Reorder/ })[0]!,
      item: 'Move Ochre Kite Weekender 1 down'
    })
    await waitFor(() =>
      expect(savedAttrs(onValueChange)).toMatchObject({
        events: ['event-2', 'event-1']
      })
    )
  })

  it('keeps the picks on Done and drops them on Back', async () => {
    const { drawer, onValueChange } = await openSettings()
    const choose = within(drawer).getByRole('button', {
      name: 'Choose events'
    })

    await userEvent.click(choose)
    let picker = await pickerOpened()
    expect(within(picker).getByRole('button', { name: 'Back' })).toHaveFocus()
    await userEvent.click(pick(picker, 'Marzipan Thunderclap 1'))
    await userEvent.click(within(picker).getByRole('button', { name: 'Back' }))

    await waitFor(() => expect(choose).toHaveFocus())
    expect(within(drawer).queryByRole('button', { name: /^Remove / })).toBe(
      null
    )
    const savedEvents = () =>
      onValueChange.mock.lastCall ? savedAttrs(onValueChange)?.events : []
    expect(savedEvents()).toEqual([])

    await userEvent.click(choose)
    picker = await pickerOpened()
    expect(pick(picker, 'Marzipan Thunderclap 1')).not.toBeChecked()
    await userEvent.click(pick(picker, 'Lampshade Disco 1'))
    await userEvent.click(within(picker).getByRole('button', { name: 'Done' }))

    await waitFor(() =>
      expect(savedAttrs(onValueChange)).toMatchObject({ events: ['event-2'] })
    )
    expect(
      within(drawer).getByRole('button', { name: 'Remove Lampshade Disco 1' })
    ).toBeVisible()
  })

  it('opens the settings, not a step left open, when they open again', async () => {
    const { drawer } = await openSettings()
    await userEvent.click(
      within(drawer).getByRole('button', { name: 'Choose events' })
    )
    await pickerOpened()

    // Another block closes the drawer, as it has no settings. On its text,
    // where the browser places the caret, and away from openSettings' click,
    // which ProseMirror would pair with this one as a double-click.
    await userEvent.click(screen.getByText('Doors 7pm'), {
      position: { x: 4, y: 12 }
    })
    await waitFor(() => expect(screen.queryByRole('dialog')).toBe(null))
    await userEvent.keyboard('{End}{ArrowDown}{Enter}')

    expect(
      await screen.findByRole('dialog', { name: 'Featured events settings' })
    ).toBeVisible()
    expect(screen.queryByRole('dialog', { name: 'Choose events' })).toBe(null)
  })

  it('opens the settings, not a step, after a click away from the page closes them', async () => {
    const { drawer } = await openSettings()
    await userEvent.click(
      within(drawer).getByRole('button', { name: 'Choose events' })
    )
    await pickerOpened()

    // The body's padding, beside the editor.
    await userEvent.click(document.body, { position: { x: 8, y: 8 } })
    await waitFor(() => expect(screen.queryByRole('dialog')).toBe(null))
    await userEvent.keyboard('{Enter}')

    expect(
      await screen.findByRole('dialog', { name: 'Featured events settings' })
    ).toBeVisible()
    expect(screen.queryByRole('dialog', { name: 'Choose events' })).toBe(null)
  })

  it('opens the phone sheet on the settings, not a step left open', async () => {
    await viewport.viewport(390, 700)
    onTestFinished(() => viewport.viewport(1280, 800))
    const { drawer } = await openSettings()
    await userEvent.click(
      within(drawer).getByRole('button', { name: 'Choose events' })
    )
    await pickerOpened()

    // A tap above the sheet, on the page, closes it.
    await userEvent.click(document.body, { position: { x: 4, y: 4 } })
    await waitFor(() => expect(screen.queryByRole('dialog')).toBe(null))
    await userEvent.click(screen.getByText('Doors 7pm'), {
      position: { x: 4, y: 12 }
    })
    await userEvent.keyboard('{End}{ArrowDown}{Enter}')

    expect(
      await screen.findByRole('dialog', { name: 'Featured events settings' })
    ).toBeVisible()
    expect(screen.queryByRole('dialog', { name: 'Choose events' })).toBe(null)
  })

  it('shows the settings, not a step, when a new value moves the block and back', async () => {
    const props = { 'aria-label': LABEL, extensions: [featured] }
    const { rerender } = render(<Editor {...props} value={pageWith({})} />)
    await clickIntoEditor(await screen.findByText('Doors 7pm'))
    await userEvent.keyboard('{End}{ArrowDown}{Enter}')
    const drawer = await screen.findByRole('dialog', {
      name: 'Featured events settings'
    })
    await userEvent.click(
      within(drawer).getByRole('button', { name: 'Choose events' })
    )
    await pickerOpened()

    const moved = pageWith({})
    moved.doc.content!.unshift({
      type: 'paragraph',
      attrs: { blockId: 'ages' },
      content: [{ type: 'text', text: 'All ages' }]
    })
    rerender(<Editor {...props} value={moved} />)
    await screen.findByText('All ages')

    expect(
      await screen.findByRole('dialog', { name: 'Featured events settings' })
    ).toBeVisible()
    expect(screen.queryByRole('dialog', { name: 'Choose events' })).toBe(null)

    // Back where the step opened, it stays the settings.
    rerender(<Editor {...props} value={pageWith({})} />)
    await waitFor(() => expect(screen.queryByText('All ages')).toBe(null))
    expect(
      screen.getByRole('dialog', { name: 'Featured events settings' })
    ).toBeVisible()
    expect(screen.queryByRole('dialog', { name: 'Choose events' })).toBe(null)
  })

  it('goes back to the settings on Escape, keeping the drawer open', async () => {
    const { drawer } = await openSettings()
    await userEvent.click(
      within(drawer).getByRole('button', { name: 'Choose events' })
    )
    const picker = await pickerOpened()
    await userEvent.click(pick(picker, 'Marzipan Thunderclap 1'))

    await userEvent.keyboard('{Escape}')

    expect(
      await screen.findByRole('dialog', { name: 'Featured events settings' })
    ).toBe(drawer)
    expect(within(drawer).queryByRole('button', { name: /^Remove / })).toBe(
      null
    )
  })
})
