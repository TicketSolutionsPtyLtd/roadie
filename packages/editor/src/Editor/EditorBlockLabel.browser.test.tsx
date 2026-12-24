import { TicketIcon } from '@phosphor-icons/react'
import { render, screen, waitFor, within } from '@testing-library/react'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { userEvent } from 'vitest/browser'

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
import { clickIntoEditor } from './testUtils'

const LABEL = 'Page'

let style: HTMLStyleElement
beforeAll(() => {
  style = document.createElement('style')
  style.textContent = `${roadieCss} body { padding: 64px; }`
  document.head.append(style)
})
afterAll(() => style.remove())

function FeaturedView({ node }: EditorNodeViewProps) {
  return (
    <NodeViewWrapper>
      <p>{String(node.attrs.title)}</p>
    </NodeViewWrapper>
  )
}

const featured: EditorBlock = {
  label: 'Featured events',
  icon: TicketIcon,
  status: (attrs) =>
    attrs.source === 'recipient' ? 'Per recipient' : 'Chosen',
  content: (attrs) => {
    if (attrs.source === 'recipient') {
      return { type: 'dynamic', label: 'Filled per recipient' }
    }
    if (attrs.source === 'none') {
      return {
        type: 'empty',
        label: 'No events chosen',
        description: 'Choose the events to feature.'
      }
    }
    return { type: 'filled' }
  },
  settings: [{ name: 'title', label: 'Title', type: 'text' }],
  node: Node.create({
    name: 'featured',
    group: 'block',
    atom: true,
    addAttributes: () => ({
      title: { default: 'Ochre Kite Weekender' },
      source: { default: 'chosen' }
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

function renderPage(
  attrs: Record<string, unknown> = {},
  { readOnly = false } = {}
) {
  const onValueChange = vi.fn()
  render(
    <Editor
      aria-label={LABEL}
      readOnly={readOnly}
      extensions={[featured]}
      defaultValue={pageWith(attrs)}
      onValueChange={onValueChange}
    />
  )
  return onValueChange
}

// Hidden until the block's hovered or selected, which leaves a role query
// no name to match, so it's found by its label.
const settingsButton = () =>
  screen.findByLabelText('Featured events settings', { selector: 'button' })

describe('Editor block label', () => {
  it('names a block, with its status and Settings, while it’s hovered', async () => {
    renderPage()
    const settings = await settingsButton()
    expect(settings).not.toBeVisible()

    await userEvent.hover(await screen.findByText('Ochre Kite Weekender'))

    await waitFor(() => expect(settings).toBeVisible())
    const label = settings.closest<HTMLElement>(
      '[data-slot=editor-block-label]'
    )!
    expect(within(label).getByText('Featured events')).toBeVisible()
    expect(within(label).getByText('Chosen')).toBeVisible()
    await userEvent.click(settings)
    expect(
      await screen.findByRole('dialog', { name: 'Featured events settings' })
    ).toBeVisible()
  })

  it('names a block while it’s selected', async () => {
    renderPage()
    const settings = await settingsButton()
    await clickIntoEditor(await screen.findByText('Doors 7pm'))
    expect(settings).not.toBeVisible()

    await userEvent.keyboard('{End}{ArrowDown}')

    await waitFor(() => expect(settings).toBeVisible())
  })

  it('never saves or renders the label', async () => {
    const onValueChange = renderPage()
    await userEvent.hover(await screen.findByText('Ochre Kite Weekender'))
    await userEvent.click(await settingsButton())
    const drawer = await screen.findByRole('dialog', {
      name: 'Featured events settings'
    })

    await userEvent.type(
      within(drawer).getByRole('textbox', { name: 'Title' }),
      '!'
    )

    await waitFor(() => expect(onValueChange).toHaveBeenCalled())
    const value = onValueChange.mock.lastCall![0] as EditorValue
    expect(JSON.stringify(value)).not.toContain('Featured events')
    const { container } = render(
      renderEditorValue(value, {
        nodeMapping: {
          featured: ({ attrs }) => <p>{String(attrs.title)}</p>
        }
      })
    )
    expect(container).toHaveTextContent('Ochre Kite Weekender!')
    expect(container.textContent).not.toMatch(/Featured events|Chosen/)
    expect(container.querySelector('button')).toBe(null)
  })
})

describe('Editor block content', () => {
  it('shows a dynamic block’s label in place of its view', async () => {
    renderPage({ source: 'recipient' })

    const block = await screen.findByRole('group', { name: 'Featured events' })

    expect(within(block).getByText('Filled per recipient')).toBeVisible()
    expect(screen.queryByText('Ochre Kite Weekender')).toBe(null)
  })

  it('opens an empty block’s settings from its prompt', async () => {
    renderPage({ source: 'none' })
    const block = await screen.findByRole('group', { name: 'Featured events' })
    expect(within(block).getByText('No events chosen')).toBeVisible()

    await userEvent.click(
      within(block).getByRole('button', { name: 'Open settings' })
    )

    expect(
      await screen.findByRole('dialog', { name: 'Featured events settings' })
    ).toBeVisible()
  })

  it('offers no settings in an editor that can’t be edited', async () => {
    renderPage({ source: 'none' }, { readOnly: true })
    const block = await screen.findByRole('group', { name: 'Featured events' })
    expect(within(block).getByText('No events chosen')).toBeVisible()
    expect(within(block).queryByRole('button')).toBe(null)

    await userEvent.hover(block)

    // Its label stays hidden, and holds no Settings.
    expect(screen.getByText('Featured events')).not.toBeVisible()
    expect(
      screen.queryByLabelText('Featured events settings', {
        selector: 'button'
      })
    ).toBe(null)
  })

  it('shows a filled block’s own view', async () => {
    renderPage()

    expect(await screen.findByText('Ochre Kite Weekender')).toBeVisible()
    expect(screen.queryByRole('group', { name: 'Featured events' })).toBe(null)
  })
})
