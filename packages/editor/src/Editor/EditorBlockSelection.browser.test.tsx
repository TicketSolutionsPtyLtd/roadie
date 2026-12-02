import { render, screen, waitFor, within } from '@testing-library/react'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { server, userEvent } from 'vitest/browser'

import { pickMenuItem } from '@oztix/roadie-browser-testing'
import { Dialog } from '@oztix/roadie-components/dialog'

import { Editor } from '.'
import roadieCss from '../../vitest.browser.css?inline'
import type { EditorValue } from '../schema'
import {
  LINE_END,
  LINE_START,
  MOD,
  clickIntoEditor,
  selectParagraph
} from './testUtils'

const LABEL = 'Page'

let style: HTMLStyleElement
beforeAll(() => {
  style = document.createElement('style')
  style.textContent = `${roadieCss} body { padding-inline: 64px; }`
  document.head.append(style)
})
afterAll(() => style.remove())

const block = (blockId: string, text: string) => ({
  type: 'paragraph',
  attrs: { blockId },
  content: [{ type: 'text', text }]
})

const lineup: EditorValue = {
  version: 1,
  preset: 'blocks',
  doc: {
    type: 'doc',
    content: [
      block('doors', 'Doors 7pm'),
      block('support', 'Support 8pm'),
      block('headliner', 'Headliner 9pm'),
      block('curfew', 'Curfew 11pm')
    ]
  }
}

function renderLineup() {
  const onValueChange = vi.fn()
  render(
    <Editor
      aria-label={LABEL}
      defaultValue={lineup}
      onValueChange={onValueChange}
    />
  )
  return onValueChange
}

const ids = (onValueChange: ReturnType<typeof vi.fn>) =>
  (onValueChange.mock.lastCall![0] as EditorValue).doc.content!.map(
    (node) => node.attrs?.blockId
  )

async function row(text: string) {
  const textbox = await screen.findByRole('textbox', { name: LABEL })
  return within(textbox).getByText(text)
}

const tinted = async () =>
  Array.from(
    (await screen.findByRole('textbox', { name: LABEL })).querySelectorAll(
      '[data-selected-block]'
    ),
    (element) => element.textContent
  )

const moveDown = `{${MOD}>}{Shift>}{ArrowDown}{/Shift}{/${MOD}}`

describe('Editor block selection', () => {
  it('selects the caret’s block on Escape and grows it with Shift+ArrowDown', async () => {
    renderLineup()
    await clickIntoEditor(await row('Support 8pm'))

    await userEvent.keyboard('{Escape}')
    await waitFor(async () => expect(await tinted()).toEqual(['Support 8pm']))
    await userEvent.keyboard('{Shift>}{ArrowDown}{/Shift}')

    await waitFor(async () =>
      expect(await tinted()).toEqual(['Support 8pm', 'Headliner 9pm'])
    )
    await userEvent.keyboard('{Shift>}{ArrowUp}{ArrowUp}{/Shift}')
    await waitFor(async () =>
      expect(await tinted()).toEqual(['Doors 7pm', 'Support 8pm'])
    )
  })

  it('shrinks a selection grown upward with Shift+ArrowDown', async () => {
    renderLineup()
    await clickIntoEditor(await row('Support 8pm'))

    await userEvent.keyboard('{Escape}{Shift>}{ArrowUp}{/Shift}')
    await waitFor(async () =>
      expect(await tinted()).toEqual(['Doors 7pm', 'Support 8pm'])
    )
    await userEvent.keyboard('{Shift>}{ArrowDown}{/Shift}')

    await waitFor(async () => expect(await tinted()).toEqual(['Support 8pm']))
  })

  it('rings a selected block, as a selected node is, with no tint', async () => {
    renderLineup()
    await clickIntoEditor(await row('Support 8pm'))

    await userEvent.keyboard('{Escape}')

    const block = await row('Support 8pm')
    await waitFor(() =>
      expect(getComputedStyle(block).outlineStyle).toBe('solid')
    )
    expect(parseFloat(getComputedStyle(block).outlineWidth)).toBeGreaterThan(0)
    expect(getComputedStyle(block).backgroundColor).toBe('rgba(0, 0, 0, 0)')
  })

  it('carries on typing at a selected block’s end, and Enter goes back to it', async () => {
    const onValueChange = renderLineup()
    await clickIntoEditor(await row('Support 8pm'))
    await userEvent.keyboard('{Escape}x')
    await userEvent.keyboard('{Escape}{Enter}!')

    await waitFor(() =>
      expect(
        (onValueChange.mock.lastCall![0] as EditorValue).doc.content!.map(
          (node) => node.content?.[0]?.text
        )
      ).toEqual(['Doors 7pm', 'Support 8pmx!', 'Headliner 9pm', 'Curfew 11pm'])
    )
  })

  it('hides the floating toolbar over selected blocks', async () => {
    render(
      <Editor aria-label={LABEL} defaultValue={lineup} toolbar='floating'>
        <Editor.Content />
        <Editor.BubbleMenu />
      </Editor>
    )
    await selectParagraph(await row('Support 8pm'))
    await screen.findByRole('toolbar', { name: 'Selection formatting' })

    await userEvent.keyboard('{Escape}')

    await waitFor(() =>
      expect(
        screen.queryByRole('toolbar', { name: 'Selection formatting' })
      ).toBe(null)
    )
  })

  it('treats one selected block as that block in its menu', async () => {
    renderLineup()
    await clickIntoEditor(await row('Support 8pm'))
    await userEvent.keyboard(`{Escape}{${MOD}>}/{/${MOD}}`)

    const menu = await screen.findByRole('menu')

    await waitFor(() =>
      expect(
        within(menu).getByRole('group', { name: 'Paragraph' })
      ).toBeVisible()
    )
    expect(
      within(menu).getByRole('menuitem', { name: 'Copy link to block' })
    ).toBeVisible()
  })

  it('brings a deleted block back selected on undo, so typing goes on at its end', async () => {
    const onValueChange = renderLineup()
    await clickIntoEditor(await row('Support 8pm'))
    await userEvent.keyboard('{Escape}{Backspace}')
    await waitFor(() => expect(ids(onValueChange)).toHaveLength(3))

    await userEvent.keyboard(`{${MOD}>}z{/${MOD}}`)
    await waitFor(async () => expect(await tinted()).toEqual(['Support 8pm']))
    await userEvent.keyboard('x')

    await waitFor(() =>
      expect(
        (onValueChange.mock.lastCall![0] as EditorValue).doc.content!.map(
          (node) => node.content?.[0]?.text
        )
      ).toEqual(['Doors 7pm', 'Support 8pmx', 'Headliner 9pm', 'Curfew 11pm'])
    )
  })

  it('rounds a selected block’s ring as a section’s', async () => {
    renderLineup()
    await clickIntoEditor(await row('Support 8pm'))

    await userEvent.keyboard('{Escape}')

    const block = await row('Support 8pm')
    await waitFor(() =>
      expect(
        parseFloat(getComputedStyle(block).borderTopLeftRadius)
      ).toBeGreaterThan(0)
    )
  })

  it('moves every selected block with the move keys', async () => {
    const onValueChange = renderLineup()
    await clickIntoEditor(await row('Doors 7pm'))
    await userEvent.keyboard('{Escape}{Shift>}{ArrowDown}{/Shift}')

    await userEvent.keyboard(moveDown)

    await waitFor(() =>
      expect(ids(onValueChange)).toEqual([
        'headliner',
        'doors',
        'support',
        'curfew'
      ])
    )
    expect(await tinted()).toEqual(['Doors 7pm', 'Support 8pm'])
  })

  it('moves the blocks a text selection spans, not only the first', async () => {
    const onValueChange = renderLineup()
    await clickIntoEditor(await row('Doors 7pm'))
    await userEvent.keyboard(LINE_START)
    await userEvent.keyboard('{Shift>}{ArrowDown}{/Shift}')

    await userEvent.keyboard(moveDown)

    await waitFor(() =>
      expect(ids(onValueChange)).toEqual([
        'headliner',
        'doors',
        'support',
        'curfew'
      ])
    )
  })

  it('heads the block menu with the count, and deletes every selected block', async () => {
    const onValueChange = renderLineup()
    await clickIntoEditor(await row('Support 8pm'))
    await userEvent.keyboard('{Escape}{Shift>}{ArrowDown}{/Shift}')

    await userEvent.keyboard(`{${MOD}>}/{/${MOD}}`)
    const menu = await screen.findByRole('menu')
    await waitFor(() =>
      expect(
        within(menu).getByRole('group', { name: '2 blocks' })
      ).toBeVisible()
    )
    expect(
      within(menu).queryByRole('menuitem', { name: 'Copy link to block' })
    ).toBe(null)
    await userEvent.click(
      within(menu).getByRole('menuitem', { name: 'Delete' })
    )

    await waitFor(() => expect(ids(onValueChange)).toEqual(['doors', 'curfew']))
  })

  it('duplicates every selected block with Mod+D', async () => {
    const onValueChange = renderLineup()
    await clickIntoEditor(await row('Headliner 9pm'))
    await userEvent.keyboard('{Escape}{Shift>}{ArrowDown}{/Shift}')

    await userEvent.keyboard(`{${MOD}>}d{/${MOD}}`)

    await waitFor(() => expect(ids(onValueChange)).toHaveLength(6))
    const texts = (
      onValueChange.mock.lastCall![0] as EditorValue
    ).doc.content!.map((node) => node.content?.[0]?.text)
    expect(texts).toEqual([
      'Doors 7pm',
      'Support 8pm',
      'Headliner 9pm',
      'Curfew 11pm',
      'Headliner 9pm',
      'Curfew 11pm'
    ])
    expect(new Set(ids(onValueChange)).size).toBe(6)
  })

  it('turns every selected block into a heading from the menu', async () => {
    const onValueChange = renderLineup()
    await clickIntoEditor(await row('Doors 7pm'))
    await userEvent.keyboard('{Escape}{Shift>}{ArrowDown}{/Shift}')
    await userEvent.keyboard(`{${MOD}>}/{/${MOD}}`)

    await pickMenuItem(userEvent, { item: 'Turn into', staysOpen: true })
    await pickMenuItem(userEvent, {
      item: 'Heading 3',
      role: 'menuitemradio'
    })

    await waitFor(() =>
      expect(
        (onValueChange.mock.lastCall![0] as EditorValue).doc
          .content!.slice(0, 3)
          .map((node) => [node.type, node.attrs?.level])
      ).toEqual([
        ['heading', 3],
        ['heading', 3],
        ['paragraph', undefined]
      ])
    )
  })

  it('goes back to a caret on ArrowDown, after the selected blocks', async () => {
    const onValueChange = renderLineup()
    await clickIntoEditor(await row('Doors 7pm'))
    await userEvent.keyboard('{Escape}{Shift>}{ArrowDown}{/Shift}')

    await userEvent.keyboard('{ArrowDown}!')

    await waitFor(() =>
      expect(
        (onValueChange.mock.lastCall![0] as EditorValue).doc.content![1]!
          .content![0]!.text
      ).toBe('Support 8pm!')
    )
  })
})

describe('Editor text selection across a section', () => {
  it('types in order after selecting from a section’s last line down to the next', async () => {
    const onValueChange = vi.fn()
    const p = (text: string) => ({
      type: 'paragraph',
      content: [{ type: 'text', text }]
    })
    render(
      <Editor
        aria-label={LABEL}
        defaultValue={{
          version: 1,
          preset: 'email',
          doc: {
            type: 'doc',
            content: [
              { type: 'section', content: [p('Doors 7pm')] },
              p('Gates 6pm')
            ]
          }
        }}
        onValueChange={onValueChange}
      />
    )
    await clickIntoEditor(await row('Doors 7pm'))
    await userEvent.keyboard(LINE_END)

    await userEvent.keyboard('{Shift>}{ArrowDown}{/Shift}')
    await userEvent.keyboard('xyz')

    await waitFor(() =>
      expect(
        JSON.stringify((onValueChange.mock.lastCall![0] as EditorValue).doc)
      ).toContain('Doors 7pmxyz')
    )
  })
})

// Not in WebKit, which userEvent's drag of the grip doesn't drive, as the
// other grip drag tests find.
describe.skipIf(server.browser === 'webkit')('Editor block drop', () => {
  async function dragOnto(from: string, to: string, half: 'top' | 'bottom') {
    await userEvent.hover(await row(from))
    const grip = await screen.findByRole('button', { name: 'Block actions' })
    const target = await row(to)
    const { offsetWidth, offsetHeight } = target
    // Near the end of the line, where ProseMirror's own drop point says after.
    await userEvent.dragAndDrop(grip, target, {
      targetPosition: {
        x: offsetWidth - 4,
        y: half === 'top' ? 2 : offsetHeight - 2
      }
    })
  }

  it('drops a block before the one under the pointer’s top half', async () => {
    const onValueChange = renderLineup()

    await dragOnto('Headliner 9pm', 'Doors 7pm', 'top')

    await waitFor(() =>
      expect(ids(onValueChange)).toEqual([
        'headliner',
        'doors',
        'support',
        'curfew'
      ])
    )
  })

  it('drops a block after the one under the pointer’s bottom half', async () => {
    const onValueChange = renderLineup()

    await dragOnto('Curfew 11pm', 'Doors 7pm', 'bottom')

    await waitFor(() =>
      expect(ids(onValueChange)).toEqual([
        'doors',
        'curfew',
        'support',
        'headliner'
      ])
    )
  })
})

describe('Editor email containers', () => {
  const p = (text: string) => ({
    type: 'paragraph',
    content: [{ type: 'text', text }]
  })
  const newsletter: EditorValue = {
    version: 1,
    preset: 'email',
    doc: {
      type: 'doc',
      content: [
        {
          type: 'section',
          content: [
            p('The lineup'),
            {
              type: 'columns',
              content: [
                { type: 'column', content: [p('Velvet Kookaburra')] },
                { type: 'column', content: [p('Marri Lane')] }
              ]
            }
          ]
        },
        p('See you there')
      ]
    }
  }

  async function renderNewsletter() {
    render(
      <div style={{ width: 760 }}>
        <Editor aria-label={LABEL} defaultValue={newsletter} />
      </div>
    )
    return screen.findByRole('textbox', { name: LABEL })
  }

  const selectedTypes = (textbox: HTMLElement) =>
    Array.from(
      textbox.querySelectorAll('[data-selected-block]'),
      (element) => element.getAttribute('data-type') ?? element.tagName
    )

  it('selects a section from a click in its own padding', async () => {
    const textbox = await renderNewsletter()
    const section = textbox.querySelector<HTMLElement>('[data-type=section]')!
    const box = section.getBoundingClientRect()

    // Its top padding, above its first line.
    await userEvent.click(section, {
      position: { x: box.width / 2, y: 4 }
    })

    await waitFor(() => expect(selectedTypes(textbox)).toEqual(['section']))
    expect(
      within(section).getByRole('button', { name: 'Section settings' })
    ).toBeVisible()
  })

  it('selects the columns from a click between them', async () => {
    const textbox = await renderNewsletter()
    const columns = textbox.querySelector<HTMLElement>('[data-type=columns]')!
    const [first, second] = Array.from(
      columns.querySelectorAll<HTMLElement>('[data-type=column]'),
      (column) => column.getBoundingClientRect()
    )
    const box = columns.getBoundingClientRect()
    expect(second!.left).toBeGreaterThan(first!.right)

    await userEvent.click(columns, {
      position: {
        x: (first!.right + second!.left) / 2 - box.left,
        y: box.height / 2
      }
    })

    await waitFor(() => expect(selectedTypes(textbox)).toEqual(['columns']))
  })

  it('still puts the caret in a section’s text from a click on it', async () => {
    const textbox = await renderNewsletter()

    await clickIntoEditor(within(textbox).getByText('The lineup'))

    await userEvent.keyboard('!')
    expect(within(textbox).getByText('The lineup!')).toBeVisible()
    expect(selectedTypes(textbox)).toEqual([])
  })

  it.each(['blockquote', 'ul'])(
    'leaves a click in a %s’s gutter to the caret, outside the email',
    async (tag) => {
      render(
        <Editor
          aria-label={LABEL}
          defaultValue={{
            version: 1,
            preset: 'blocks',
            doc: {
              type: 'doc',
              content: [
                { type: 'blockquote', content: [p('Gates 6pm')] },
                {
                  type: 'bulletList',
                  content: [{ type: 'listItem', content: [p('Doors 7pm')] }]
                }
              ]
            }
          }}
        />
      )
      const textbox = await screen.findByRole('textbox', { name: LABEL })
      const block = textbox.querySelector<HTMLElement>(tag)!
      const box = block.getBoundingClientRect()

      // Its inline-start padding, beside its text.
      await userEvent.click(block, { position: { x: 2, y: box.height / 2 } })

      await expect
        .poll(() => textbox.contains(document.activeElement))
        .toBe(true)
      expect(selectedTypes(textbox)).toEqual([])
    }
  )

  it('climbs from a block to its columns, then its section, on Escape', async () => {
    const textbox = await renderNewsletter()
    await clickIntoEditor(within(textbox).getByText('Marri Lane'))

    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(selectedTypes(textbox)).toEqual(['P']))
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(selectedTypes(textbox)).toEqual(['columns']))
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(selectedTypes(textbox)).toEqual(['section']))
    // Its Settings shows while it's selected, not only under the pointer.
    await userEvent.hover(within(textbox).getByText('See you there'))
    expect(
      screen.getByRole('button', { name: 'Section settings' })
    ).toBeVisible()
    // The top: it stays, and the Escape goes on to whatever's around it.
    await userEvent.keyboard('{Escape}')
    expect(selectedTypes(textbox)).toEqual(['section'])
  })

  it('keeps a dialog around it open while Escape climbs, closing it at the top', async () => {
    const onOpenChange = vi.fn()
    render(
      <Dialog defaultOpen onOpenChange={onOpenChange}>
        <Dialog.Content>
          <Dialog.Title>Compose</Dialog.Title>
          <div style={{ width: 760 }}>
            <Editor aria-label={LABEL} defaultValue={newsletter} />
          </div>
        </Dialog.Content>
      </Dialog>
    )
    const textbox = await screen.findByRole('textbox', { name: LABEL })
    await clickIntoEditor(within(textbox).getByText('Marri Lane'))

    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(selectedTypes(textbox)).toEqual(['P']))
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(selectedTypes(textbox)).toEqual(['columns']))
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(selectedTypes(textbox)).toEqual(['section']))
    expect(onOpenChange).not.toHaveBeenCalled()

    await userEvent.keyboard('{Escape}')
    await waitFor(() =>
      expect(onOpenChange).toHaveBeenCalledWith(false, expect.anything())
    )
  })
})
