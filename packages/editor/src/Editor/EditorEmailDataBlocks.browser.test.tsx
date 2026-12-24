import { TicketIcon } from '@phosphor-icons/react'
import { render, screen, waitFor, within } from '@testing-library/react'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { userEvent } from 'vitest/browser'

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
import type { EditorValue, JSONContent } from '../schema'
import { clickIntoEditor } from './testUtils'

const LABEL = 'Newsletter'

let style: HTMLStyleElement
beforeAll(() => {
  style = document.createElement('style')
  style.textContent = `${roadieCss} body { padding: 64px; }`
  document.head.append(style)
})
afterAll(() => style.remove())

const events = [
  {
    id: 'okw-2026',
    name: 'Ochre Kite Weekender',
    venue: 'Jumbuck Orchard Park'
  },
  { id: 'vdf-2026', name: 'Velvet Dingo Fest', venue: 'Lighthouse Fig Lawn' }
]
const field = recordFields()

const chosenEvents = ({ eventIds }: Readonly<Record<string, unknown>>) =>
  events.filter(({ id }) => Array.isArray(eventIds) && eventIds.includes(id))

function FeaturedEventsView({ node }: EditorNodeViewProps) {
  return (
    <NodeViewWrapper>
      {chosenEvents(node.attrs).map(({ id, name }) => (
        <p key={id}>{name}</p>
      ))}
    </NodeViewWrapper>
  )
}

const DEFAULTS = { source: 'chosen', eventIds: [], count: '3', layout: 'card' }

const featuredEvents: EditorBlock = {
  label: 'Featured events',
  icon: TicketIcon,
  keywords: ['gig'],
  group: 'Email',
  status: ({ source }) =>
    source === 'recommended' ? 'Per recipient' : undefined,
  content: (attrs) => {
    if (attrs.source === 'recommended') {
      return { type: 'dynamic', label: 'Filled for each recipient' }
    }
    return chosenEvents(attrs).length > 0
      ? { type: 'filled' }
      : { type: 'empty', label: 'No events chosen' }
  },
  settings: [
    {
      name: 'source',
      label: 'Events from',
      type: 'choice',
      options: [
        {
          value: 'chosen',
          label: 'Chosen events',
          description: 'The same events for everyone.'
        },
        {
          value: 'recommended',
          label: 'Recommended for them',
          description: 'Each recipient’s own picks.'
        }
      ]
    },
    {
      name: 'eventIds',
      label: 'Chosen',
      type: 'records',
      data: events,
      fields: [
        field.text('name', { label: 'Event' }),
        field.text('venue', { label: 'Venue' })
      ],
      row: { title: 'name', description: 'venue' },
      recordName: { one: 'event', other: 'events' },
      max: 3,
      available: ({ source }) => source === 'chosen'
    }
  ],
  node: Node.create({
    name: 'featuredEvents',
    group: 'block',
    atom: true,
    addAttributes: () => ({
      source: { default: DEFAULTS.source },
      eventIds: {
        default: DEFAULTS.eventIds,
        parseHTML: (element) =>
          JSON.parse(
            element.getAttribute('data-event-ids') ?? '[]'
          ) as string[],
        renderHTML: ({ eventIds }) => ({
          'data-event-ids': JSON.stringify(eventIds)
        })
      },
      count: { default: DEFAULTS.count },
      layout: { default: DEFAULTS.layout }
    }),
    parseHTML: () => [{ tag: 'div[data-featured-events]' }],
    renderHTML: ({ HTMLAttributes }) => [
      'div',
      mergeAttributes(HTMLAttributes, { 'data-featured-events': '' })
    ],
    addNodeView: () => reactNodeView(FeaturedEventsView)
  })
}

const block = (attrs: Record<string, unknown> = {}): JSONContent => ({
  type: 'featuredEvents',
  attrs: { ...DEFAULTS, ...attrs }
})

const p = (text: string): JSONContent => ({
  type: 'paragraph',
  content: [{ type: 'text', text }]
})

const email = (...content: JSONContent[]): EditorValue => ({
  version: 1,
  preset: 'email',
  doc: { type: 'doc', content }
})

function renderEmail(props: { defaultValue?: EditorValue } = {}) {
  const onValueChange = vi.fn()
  render(
    <Editor
      aria-label={LABEL}
      preset='email'
      toolbar='docked'
      extensions={[featuredEvents]}
      onValueChange={onValueChange}
      {...props}
    />
  )
  return onValueChange
}

const lastValue = (onValueChange: ReturnType<typeof vi.fn>) =>
  onValueChange.mock.lastCall![0] as EditorValue

async function focusedTextbox() {
  const textbox = await screen.findByRole('textbox', { name: LABEL })
  await userEvent.click(textbox)
  await waitFor(() => expect(textbox).toHaveFocus())
  return textbox
}

describe('Editor data blocks in an email', () => {
  it('inserts an app’s block from /, prompts for its events, and saves only its inputs', async () => {
    const onValueChange = renderEmail()
    await focusedTextbox()

    await userEvent.keyboard('/gig')
    await screen.findByRole('option', { name: 'Featured events' })
    await userEvent.keyboard('{Enter}')

    const group = await screen.findByRole('group', { name: 'Featured events' })
    expect(within(group).getByText('No events chosen')).toBeVisible()
    await waitFor(() =>
      expect(lastValue(onValueChange).doc.content![0]).toEqual(block())
    )
  })

  it('chooses events in its settings, and saves their ids', async () => {
    const onValueChange = renderEmail({ defaultValue: email(block()) })

    await userEvent.click(
      await screen.findByRole('button', { name: 'Open settings' })
    )
    const drawer = await screen.findByRole('dialog', {
      name: 'Featured events settings'
    })
    await userEvent.click(
      within(drawer).getByRole('button', { name: 'Choose events' })
    )
    const picker = await screen.findByRole('dialog', { name: 'Choose events' })
    await userEvent.click(
      await within(picker).findByRole('checkbox', {
        name: 'Select Velvet Dingo Fest'
      })
    )
    await userEvent.click(within(picker).getByRole('button', { name: 'Done' }))

    await waitFor(() =>
      expect(lastValue(onValueChange).doc.content![0]).toEqual(
        block({ eventIds: ['vdf-2026'] })
      )
    )
  })

  it('shows a block filled per recipient as a placeholder, saving neither it nor its label', async () => {
    const onValueChange = renderEmail({ defaultValue: email(block()) })
    await userEvent.click(
      await screen.findByRole('button', { name: 'Open settings' })
    )
    const drawer = await screen.findByRole('dialog', {
      name: 'Featured events settings'
    })
    await userEvent.click(
      within(drawer).getByRole('radio', { name: /^Recommended for them/ })
    )

    expect(await screen.findByText('Filled for each recipient')).toBeVisible()
    expect(screen.getByText('Per recipient')).toBeInTheDocument()
    await waitFor(() =>
      expect(lastValue(onValueChange).doc.content![0]).toEqual(
        block({ source: 'recommended' })
      )
    )
  })

  it('offers no settings on a block in a frozen section', async () => {
    renderEmail({
      defaultValue: email(p('Doors 7pm'), {
        type: 'section',
        attrs: { lock: 'all' },
        content: [block()]
      })
    })

    expect(await screen.findByText('No events chosen')).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Open settings' })).toBe(null)
  })

  it('lists an app’s block in the Blocks drawer, under the group it names', async () => {
    renderEmail({ defaultValue: email(p('Doors 7pm')) })
    await userEvent.click(await screen.findByText('Doors 7pm'))

    const bar = await screen.findByRole('toolbar', { name: 'Formatting' })
    await userEvent.click(within(bar).getByRole('button', { name: 'Blocks' }))
    const drawer = await screen.findByRole('dialog', { name: 'Blocks' })

    const group = within(drawer)
      .getAllByRole('group')
      .find(
        (each) =>
          document.getElementById(each.getAttribute('aria-labelledby')!)
            ?.textContent === 'Email'
      )!
    expect(
      within(group)
        .getAllByRole('button')
        .map((tile) => tile.textContent)
    ).toEqual(['Button', 'Featured events'])
  })

  it('previews a saved block in a section and a column through its view', async () => {
    renderEmail({
      defaultValue: email(
        {
          type: 'section',
          content: [block({ eventIds: ['okw-2026'] })]
        },
        {
          type: 'columns',
          content: [
            {
              type: 'column',
              content: [block({ eventIds: ['vdf-2026'] })]
            },
            { type: 'column', content: [p('Doors 7pm')] }
          ]
        }
      )
    })

    expect(await screen.findByText('Ochre Kite Weekender')).toBeVisible()
    expect(screen.getByText('Velvet Dingo Fest')).toBeVisible()
  })

  it('offers no app’s block in a list item, where an email block can’t sit', async () => {
    renderEmail({
      defaultValue: email({
        type: 'bulletList',
        content: [{ type: 'listItem', content: [p('Doors 7pm')] }]
      })
    })
    await clickIntoEditor(await screen.findByText('Doors 7pm'))
    await userEvent.keyboard('{End}{Enter}/')
    const menu = await screen.findByRole('listbox', { name: 'Insert' })
    expect(within(menu).getAllByRole('option').length).toBeGreaterThan(0)
    expect(
      within(menu).queryByRole('option', { name: /Featured events/ })
    ).toBe(null)
  })

  it('moves a block pasted in a list item out of the list', async () => {
    const onValueChange = renderEmail({
      defaultValue: email({
        type: 'bulletList',
        content: [{ type: 'listItem', content: [p('Doors 7pm')] }]
      })
    })
    await clickIntoEditor(await screen.findByText('Doors 7pm'))
    await userEvent.keyboard('{End}')

    const clipboardData = new DataTransfer()
    clipboardData.setData(
      'text/html',
      '<div data-featured-events="" data-event-ids="[&quot;okw-2026&quot;]"></div>'
    )
    const paste = new ClipboardEvent('paste', {
      bubbles: true,
      cancelable: true
    })
    Object.defineProperty(paste, 'clipboardData', { value: clipboardData })
    screen.getByRole('textbox', { name: LABEL }).dispatchEvent(paste)

    await waitFor(() =>
      expect(lastValue(onValueChange).doc.content!.slice(0, 2)).toEqual([
        {
          type: 'bulletList',
          content: [{ type: 'listItem', content: [p('Doors 7pm')] }]
        },
        block({ eventIds: ['okw-2026'] })
      ])
    )
  })
})
