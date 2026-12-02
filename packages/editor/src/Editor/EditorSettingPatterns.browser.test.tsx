import {
  ListBulletsIcon,
  SquaresFourIcon,
  TicketIcon
} from '@phosphor-icons/react'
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
import type { EditorValue } from '../schema'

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
    }
  ],
  node: Node.create({
    name: 'featured',
    group: 'block',
    atom: true,
    addAttributes: () => ({
      layout: { default: 'card' },
      count: { default: '3' }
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
  await userEvent.click(await screen.findByText('Doors 7pm'))
  await userEvent.keyboard('{End}{ArrowDown}{Enter}')
  const drawer = await screen.findByRole('dialog', {
    name: 'Featured events settings'
  })
  return { drawer, onValueChange }
}

const savedAttrs = (onValueChange: ReturnType<typeof vi.fn>) =>
  (onValueChange.mock.lastCall![0] as EditorValue).doc.content![1]!.attrs

describe('Editor setting patterns', () => {
  it('picks a described choice from its list by keyboard', async () => {
    const { drawer, onValueChange } = await openSettings()
    const card = within(drawer).getByRole('button', { name: /^Card/ })
    const list = within(drawer).getByRole('button', { name: /^List/ })
    expect(card).toHaveAttribute('aria-current', 'true')
    expect(card).toHaveAccessibleDescription('An image above each event.')
    expect(list).toHaveAttribute('tabindex', '-1')

    card.focus()
    await userEvent.keyboard('{ArrowDown}')
    expect(list).toHaveFocus()
    await userEvent.keyboard('{Enter}')

    await waitFor(() => expect(list).toHaveAttribute('aria-current', 'true'))
    expect(card).not.toHaveAttribute('aria-current')
    expect(savedAttrs(onValueChange)).toMatchObject({ layout: 'list' })
    expect(await screen.findByText('Featured: list')).toBeVisible()

    await userEvent.keyboard('{ArrowUp} ')
    await waitFor(() =>
      expect(savedAttrs(onValueChange)).toMatchObject({ layout: 'card' })
    )
    expect(card).toHaveFocus()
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
})
