import { useState } from 'react'

import { TicketIcon } from '@phosphor-icons/react'
import { render, screen, waitFor, within } from '@testing-library/react'
import { renderToString } from 'react-dom/server'
import {
  afterAll,
  beforeAll,
  describe,
  expect,
  it,
  onTestFinished,
  vi
} from 'vitest'
import { server, userEvent } from 'vitest/browser'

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
import { renderEditorValue } from '../render'
import type { EditorValue } from '../schema'
import { MOD, clickIntoEditor } from './testUtils'

const LABEL = 'Page'

// The block handle sits outside the text, where a click lands only with
// styles, and a subtler editor's handle hangs past its start edge.
let style: HTMLStyleElement
beforeAll(() => {
  style = document.createElement('style')
  style.textContent = `${roadieCss} body { padding-inline: 64px; }`
  document.head.append(style)
})
afterAll(() => style.remove())

function EventCardView({
  node,
  updateAttributes,
  deleteNode,
  editable
}: EditorNodeViewProps) {
  return (
    <NodeViewWrapper data-slot='event-card'>
      <input
        aria-label='Event'
        readOnly={!editable}
        value={String(node.attrs.eventId ?? '')}
        onChange={(event) => updateAttributes({ eventId: event.target.value })}
      />
      <button type='button' onClick={deleteNode}>
        Remove
      </button>
    </NodeViewWrapper>
  )
}

const EventCard = Node.create({
  name: 'eventCard',
  group: 'block',
  atom: true,
  addAttributes: () => ({ eventId: { default: '' } }),
  parseHTML: () => [{ tag: 'div[data-event-card]' }],
  renderHTML: ({ HTMLAttributes }) => [
    'div',
    mergeAttributes(HTMLAttributes, { 'data-event-card': '' })
  ],
  addNodeView: () => reactNodeView(EventCardView)
})

const eventCard: EditorBlock = {
  node: EventCard,
  label: 'Event card',
  icon: TicketIcon,
  keywords: ['gig']
}

const nodeMapping = {
  eventCard: ({ attrs }: { attrs: Record<string, unknown> }) => (
    <aside>Event {String(attrs.eventId)}</aside>
  )
}

const extensions = [eventCard]

const lastValue = (onValueChange: ReturnType<typeof vi.fn>) =>
  onValueChange.mock.lastCall![0] as EditorValue

async function focusedTextbox() {
  const textbox = await screen.findByRole('textbox', { name: LABEL })
  await userEvent.click(textbox)
  await waitFor(() => expect(textbox).toHaveFocus())
  return textbox
}

describe('Editor extensions', () => {
  it('lists an app’s block in the group it names', async () => {
    render(
      <Editor
        aria-label={LABEL}
        preset='blocks'
        extensions={[{ ...eventCard, group: 'Media' }]}
      />
    )
    await focusedTextbox()

    await userEvent.keyboard('/')

    const media = await screen.findByRole('group', { name: 'Media' })
    expect(
      within(media)
        .getAllByRole('option')
        .map((option) => option.textContent)
    ).toEqual(['Image', 'Embed', 'Event card'])
  })

  it('lists an app’s block named as one of the preset’s beside it', async () => {
    const errors = vi.spyOn(console, 'error')
    onTestFinished(() => errors.mockRestore())
    render(
      <Editor
        aria-label={LABEL}
        preset='blocks'
        extensions={[{ ...eventCard, label: 'Embed', group: 'Media' }]}
      />
    )
    await focusedTextbox()

    await userEvent.keyboard('/')

    const media = await screen.findByRole('group', { name: 'Media' })
    expect(
      within(media)
        .getAllByRole('option')
        .map((option) => option.textContent)
    ).toEqual(['Image', 'Embed', 'Embed'])
    expect(errors.mock.calls.flat().map(String).join('\n')).not.toContain(
      'same key'
    )
  })

  it('inserts an app’s block from the insert menu, found by a keyword', async () => {
    const onValueChange = vi.fn()
    render(
      <Editor
        aria-label={LABEL}
        preset='blocks'
        extensions={[eventCard]}
        onValueChange={onValueChange}
      />
    )
    await focusedTextbox()

    await userEvent.keyboard('/gig')
    const option = await screen.findByRole('option', { name: 'Event card' })
    expect(option.querySelector('svg')).not.toBe(null)
    expect(
      within(screen.getByRole('group', { name: 'More' })).getByRole('option')
    ).toBe(option)
    await userEvent.keyboard('{Enter}')

    expect(await screen.findByRole('textbox', { name: 'Event' })).toBeVisible()
    await waitFor(() =>
      expect(lastValue(onValueChange).doc.content![0]).toMatchObject({
        type: 'eventCard',
        attrs: { eventId: '', blockId: expect.any(String) }
      })
    )
  })

  it('lists an app’s blocks after the preset’s', async () => {
    render(
      <Editor aria-label={LABEL} preset='blocks' extensions={[eventCard]} />
    )
    await focusedTextbox()

    await userEvent.keyboard('/')

    const options = within(
      await screen.findByRole('listbox', { name: 'Insert' })
    ).getAllByRole('option')
    expect(options.map((option) => option.textContent).slice(-2)).toEqual([
      'Table',
      'Event card'
    ])
  })

  it('undoes an app’s block in one step, back to the line before the /', async () => {
    const onValueChange = vi.fn()
    render(
      <Editor
        aria-label={LABEL}
        preset='blocks'
        extensions={[eventCard]}
        onValueChange={onValueChange}
      />
    )
    await focusedTextbox()

    await userEvent.keyboard('/gig{Enter}')
    await screen.findByRole('textbox', { name: 'Event' })
    await userEvent.keyboard(`{${MOD}>}z{/${MOD}}`)

    await waitFor(() => {
      const [line, ...rest] = lastValue(onValueChange).doc.content!
      expect(line).toMatchObject({ type: 'paragraph' })
      expect(line!.content).toBeUndefined()
      expect(rest).toEqual([])
    })
  })

  it('offers no app’s block in a table cell', async () => {
    render(
      <Editor aria-label={LABEL} preset='blocks' extensions={[eventCard]} />
    )
    await focusedTextbox()
    await userEvent.keyboard('/table{Enter}')
    await waitFor(() => expect(screen.queryByRole('listbox')).toBe(null))

    await userEvent.keyboard('/')

    expect(
      within(await screen.findByRole('listbox', { name: 'Insert' }))
        .getAllByRole('option')
        .map((option) => option.textContent)
    ).toEqual(['Paragraph'])
  })

  it('saves what its view edits, and renders it through /render', async () => {
    const onValueChange = vi.fn()
    render(
      <Editor
        aria-label={LABEL}
        preset='blocks'
        extensions={[eventCard]}
        onValueChange={onValueChange}
        defaultValue={{
          version: 1,
          preset: 'blocks',
          doc: {
            type: 'doc',
            content: [{ type: 'eventCard', attrs: { eventId: 'okw' } }]
          }
        }}
      />
    )

    const input = await screen.findByRole('textbox', { name: 'Event' })
    await userEvent.type(input, '-2026')

    await waitFor(() =>
      expect(lastValue(onValueChange).doc.content![0]!.attrs).toMatchObject({
        eventId: 'okw-2026'
      })
    )
    expect(
      renderToString(
        renderEditorValue(lastValue(onValueChange), { nodeMapping })
      )
    ).toContain('<aside>Event <!-- -->okw-2026</aside>')
  })

  it('tells an app’s block’s view whether it can be edited, as that changes', async () => {
    const page = (readOnly: boolean) => (
      <Editor
        aria-label={LABEL}
        preset='blocks'
        readOnly={readOnly}
        extensions={extensions}
        defaultValue={{
          version: 1,
          preset: 'blocks',
          doc: {
            type: 'doc',
            content: [{ type: 'eventCard', attrs: { eventId: '42' } }]
          }
        }}
      />
    )
    const { rerender } = render(page(true))
    const field = await screen.findByRole('textbox', { name: 'Event' })
    expect(field).toHaveAttribute('readonly')

    rerender(page(false))
    await waitFor(() => expect(field).not.toHaveAttribute('readonly'))

    rerender(page(true))
    await waitFor(() => expect(field).toHaveAttribute('readonly'))
  })

  it('undoes and redoes typing in an app’s block’s field', async () => {
    render(
      <Editor
        aria-label={LABEL}
        extensions={[eventCard]}
        defaultValue={{
          version: 1,
          preset: 'blocks',
          doc: {
            type: 'doc',
            content: [{ type: 'eventCard', attrs: { eventId: 'okw' } }]
          }
        }}
      />
    )
    const input = await screen.findByRole('textbox', { name: 'Event' })
    await userEvent.type(input, '-2026')
    await waitFor(() => expect(input).toHaveValue('okw-2026'))

    await userEvent.keyboard(`{${MOD}>}z{/${MOD}}`)

    await waitFor(() => expect(input).toHaveValue('okw'))
    expect(input).toHaveFocus()

    await userEvent.keyboard(`{${MOD}>}{Shift>}z{/Shift}{/${MOD}}`)

    await waitFor(() => expect(input).toHaveValue('okw-2026'))
  })

  it('undoes typing in the field of an app’s block inserted from the menu', async () => {
    const onValueChange = vi.fn()
    render(
      <Editor
        aria-label={LABEL}
        preset='blocks'
        extensions={[eventCard]}
        onValueChange={onValueChange}
      />
    )
    await focusedTextbox()
    await userEvent.keyboard('/gig{Enter}')
    const input = await screen.findByRole('textbox', { name: 'Event' })
    await userEvent.type(input, 'okw')
    await waitFor(() => expect(input).toHaveValue('okw'))

    await userEvent.keyboard(`{${MOD}>}z{/${MOD}}`)

    // Typed straight after the insert, it may undo with it, in one step.
    await waitFor(() =>
      expect(JSON.stringify(lastValue(onValueChange).doc)).not.toContain('okw')
    )
  })

  it.each([
    ['read-only', { readOnly: true }],
    ['disabled', { disabled: true }]
  ])('leaves an app’s block as it is in a %s editor', async (_, props) => {
    const onValueChange = vi.fn()
    render(
      <Editor
        aria-label={LABEL}
        {...props}
        extensions={[eventCard]}
        onValueChange={onValueChange}
        defaultValue={{
          version: 1,
          preset: 'blocks',
          doc: {
            type: 'doc',
            content: [{ type: 'eventCard', attrs: { eventId: 'okw' } }]
          }
        }}
      />
    )

    const input = await screen.findByRole('textbox', { name: 'Event' })
    await userEvent.type(input, '-2026')
    // A disabled editor can't be clicked, so this calls the view's handler.
    screen.getByRole('button', { name: 'Remove' }).click()

    expect(input).toHaveValue('okw')
    expect(input).toBeInTheDocument()
    const savedIds = onValueChange.mock.calls.map(
      ([saved]) => (saved as EditorValue).doc.content![0]!.attrs!.eventId
    )
    expect(savedIds.filter((id) => id !== 'okw')).toEqual([])
  })

  it('rings a selected app’s block as the preset’s own are', async () => {
    render(
      <Editor
        aria-label={LABEL}
        extensions={[eventCard]}
        defaultValue={{
          version: 1,
          preset: 'blocks',
          doc: {
            type: 'doc',
            content: [
              { type: 'paragraph', content: [{ type: 'text', text: 'Doors' }] },
              { type: 'eventCard', attrs: { eventId: 'okw' } }
            ]
          }
        }}
      />
    )
    const textbox = await screen.findByRole('textbox', { name: LABEL })
    await clickIntoEditor(within(textbox).getByText('Doors'))

    await userEvent.keyboard('{ArrowDown}')

    const card = document.querySelector<HTMLElement>(
      '[data-slot="event-card"]'
    )!
    await waitFor(() =>
      expect(getComputedStyle(card).outlineStyle).toBe('solid')
    )
  })

  it('heads an app’s block menu with its label', async () => {
    render(
      <Editor
        aria-label={LABEL}
        preset='blocks'
        extensions={[eventCard]}
        defaultValue={{
          version: 1,
          preset: 'blocks',
          doc: {
            type: 'doc',
            content: [{ type: 'eventCard', attrs: { eventId: 'okw' } }]
          }
        }}
      />
    )
    await userEvent.hover(await screen.findByRole('textbox', { name: 'Event' }))

    await userEvent.click(
      await screen.findByRole('button', { name: 'Block actions' })
    )

    const menu = await screen.findByRole('menu')
    await waitFor(() =>
      expect(
        within(menu).getByRole('group', { name: 'Event card' })
      ).toBeVisible()
    )
  })

  it('keeps an app’s block through a controlled value', async () => {
    function Controlled() {
      const [value, setValue] = useState<EditorValue>({
        version: 1,
        preset: 'blocks',
        doc: {
          type: 'doc',
          content: [
            { type: 'eventCard', attrs: { eventId: 'okw' } },
            { type: 'paragraph' }
          ]
        }
      })
      return (
        <Editor
          aria-label={LABEL}
          extensions={[eventCard]}
          value={value}
          onValueChange={setValue}
        />
      )
    }
    render(<Controlled />)
    const textbox = await screen.findByRole('textbox', { name: LABEL })
    await userEvent.click(textbox.querySelector('p')!)

    await userEvent.keyboard('Doors 7pm')

    await waitFor(() => expect(textbox).toHaveTextContent('Doors 7pm'))
    expect(within(textbox).getByRole('textbox', { name: 'Event' })).toHaveValue(
      'okw'
    )
  })

  it('submits an app’s block before the editor loads', () => {
    const html = renderToString(
      <Editor
        aria-label={LABEL}
        name='page'
        extensions={[eventCard]}
        defaultValue={{
          version: 1,
          preset: 'blocks',
          doc: {
            type: 'doc',
            content: [{ type: 'eventCard', attrs: { eventId: 'okw' } }]
          }
        }}
      />
    )

    expect(html).toContain('eventCard')
  })

  it('leaves out a block named for one of the preset’s own nodes', async () => {
    vi.stubGlobal('process', { env: { NODE_ENV: 'development' } })
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const taken: EditorBlock = {
      ...eventCard,
      node: EventCard.extend({ name: 'paragraph' })
    }
    const onValueChange = vi.fn()
    render(
      <Editor
        aria-label={LABEL}
        preset='blocks'
        extensions={[taken]}
        onValueChange={onValueChange}
      />
    )
    await focusedTextbox()

    await userEvent.keyboard('Doors 7pm')

    await waitFor(() =>
      expect(lastValue(onValueChange).doc.content![0]).toMatchObject({
        type: 'paragraph',
        content: [{ type: 'text', text: 'Doors 7pm' }]
      })
    )
    expect(screen.queryByRole('textbox', { name: 'Event' })).toBe(null)
    expect(warn).toHaveBeenCalledWith(
      expect.stringMatching(/already has paragraph/)
    )
    warn.mockRestore()
    vi.unstubAllGlobals()
  })

  it('leaves an app’s blocks out of other presets', async () => {
    // A browser has no `process`; a consumer's bundler supplies NODE_ENV.
    vi.stubGlobal('process', { env: { NODE_ENV: 'development' } })
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const onValueChange = vi.fn()
    render(
      <Editor
        aria-label={LABEL}
        preset='rich'
        extensions={[eventCard]}
        onValueChange={onValueChange}
        defaultValue={{
          version: 1,
          preset: 'rich',
          doc: {
            type: 'doc',
            content: [
              { type: 'eventCard', attrs: { eventId: 'okw' } },
              { type: 'paragraph' }
            ]
          }
        }}
      />
    )
    await focusedTextbox()

    await userEvent.keyboard('Doors')

    await waitFor(() =>
      expect(lastValue(onValueChange).doc.content).toMatchObject([
        { type: 'paragraph', content: [{ type: 'text', text: 'Doors' }] }
      ])
    )
    expect(screen.queryByRole('textbox', { name: 'Event' })).toBe(null)
    expect(warn).toHaveBeenCalledWith(
      expect.stringMatching(/extensions are for the blocks and email presets/)
    )
    warn.mockRestore()
    vi.unstubAllGlobals()
  })

  it('warns that extensions changed after the editor was created', async () => {
    vi.stubGlobal('process', { env: { NODE_ENV: 'development' } })
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const { rerender } = render(<Editor aria-label={LABEL} preset='blocks' />)
    await focusedTextbox()

    rerender(
      <Editor aria-label={LABEL} preset='blocks' extensions={[eventCard]} />
    )

    await waitFor(() =>
      expect(warn).toHaveBeenCalledWith(
        expect.stringMatching(/reads extensions once/)
      )
    )
    warn.mockRestore()
    vi.unstubAllGlobals()
  })

  it.each([
    ['as written', EventCard],
    ['with empty content', EventCard.extend({ content: '' })]
  ])(
    'doesn’t warn of a leaf block, %s, in a new list each render',
    async (_, node) => {
      vi.stubGlobal('process', { env: { NODE_ENV: 'development' } })
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
      const { rerender } = render(
        <Editor
          aria-label={LABEL}
          preset='blocks'
          extensions={[{ ...eventCard, node }]}
        />
      )
      await focusedTextbox()

      rerender(
        <Editor
          aria-label={LABEL}
          preset='blocks'
          extensions={[{ ...eventCard, node }]}
        />
      )

      expect(warn).not.toHaveBeenCalledWith(expect.stringMatching(/^Editor:/))
      warn.mockRestore()
      vi.unstubAllGlobals()
    }
  )

  it('warns of a block that holds content, which it can’t save', async () => {
    vi.stubGlobal('process', { env: { NODE_ENV: 'development' } })
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const holding: EditorBlock = {
      ...eventCard,
      node: Node.create({ name: 'panel', group: 'block', content: 'block+' })
    }
    render(<Editor aria-label={LABEL} preset='blocks' extensions={[holding]} />)
    await focusedTextbox()

    await waitFor(() =>
      expect(warn).toHaveBeenCalledWith(expect.stringMatching(/panel/))
    )
    warn.mockRestore()
    vi.unstubAllGlobals()
  })

  it('duplicates and moves an app’s block from the block handle', async () => {
    const onValueChange = vi.fn()
    render(
      <Editor
        aria-label={LABEL}
        preset='blocks'
        extensions={[eventCard]}
        onValueChange={onValueChange}
        defaultValue={{
          version: 1,
          preset: 'blocks',
          doc: {
            type: 'doc',
            content: [
              { type: 'eventCard', attrs: { eventId: 'okw', blockId: 'card' } },
              {
                type: 'paragraph',
                attrs: { blockId: 'doors' },
                content: [{ type: 'text', text: 'Doors 7pm' }]
              }
            ]
          }
        }}
      />
    )
    const blocks = () =>
      lastValue(onValueChange).doc.content!.map((node) => [
        node.type,
        node.attrs?.blockId
      ])
    const openMenu = async () => {
      const [first] = await screen.findAllByRole('textbox', { name: 'Event' })
      await userEvent.hover(first!)
      await userEvent.click(
        await screen.findByRole('button', { name: 'Block actions' })
      )
      return screen.findByRole('menu')
    }

    await openMenu()
    await userEvent.click(screen.getByRole('menuitem', { name: 'Duplicate' }))

    await waitFor(() => expect(blocks()).toHaveLength(3))
    const [card, copy] = blocks()
    expect(card).toEqual(['eventCard', 'card'])
    expect(copy![0]).toBe('eventCard')
    expect(copy![1]).not.toBe('card')
    expect(lastValue(onValueChange).doc.content![1]!.attrs!.eventId).toBe('okw')

    await openMenu()
    await userEvent.click(screen.getByRole('menuitem', { name: 'Move down' }))

    await waitFor(() =>
      expect(blocks().map(([, id]) => id)).toEqual([copy![1], 'card', 'doors'])
    )
  })

  // A WebKit drag leaves the mouse pressed for the next file
  // (docs/solutions/test-failures/webkit-native-drag-leaves-mouse-pressed.md).
  it.skipIf(server.browser === 'webkit')(
    'moves an app’s block dragged by its handle, keeping its id',
    async () => {
      const onValueChange = vi.fn()
      render(
        <Editor
          aria-label={LABEL}
          preset='blocks'
          extensions={[eventCard]}
          onValueChange={onValueChange}
          defaultValue={{
            version: 1,
            preset: 'blocks',
            doc: {
              type: 'doc',
              content: [
                {
                  type: 'eventCard',
                  attrs: { eventId: 'okw', blockId: 'card' }
                },
                {
                  type: 'paragraph',
                  attrs: { blockId: 'doors' },
                  content: [{ type: 'text', text: 'Doors 7pm' }]
                }
              ]
            }
          }}
        />
      )
      await userEvent.hover(
        await screen.findByRole('textbox', { name: 'Event' })
      )
      const handle = await screen.findByRole('button', {
        name: 'Block actions'
      })
      const target = await screen.findByText('Doors 7pm')

      await userEvent.dragAndDrop(handle, target, {
        targetPosition: {
          x: target.offsetWidth - 2,
          // In its lower half, so it lands after it.
          y: target.offsetHeight - 2
        }
      })

      // An atom dropped at a line's end splits it, leaving an empty line after.
      await waitFor(() =>
        expect(
          lastValue(onValueChange)
            .doc.content!.slice(0, 2)
            .map((node) => [
              node.type,
              node.attrs?.blockId,
              node.attrs?.eventId
            ])
        ).toEqual([
          ['paragraph', 'doors', undefined],
          ['eventCard', 'card', 'okw']
        ])
      )
    }
  )
})
