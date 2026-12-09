import { useState } from 'react'

import {
  cleanup,
  render,
  screen,
  waitFor,
  within
} from '@testing-library/react'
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

import { Editor } from '.'
import roadieCss from '../../vitest.browser.css?inline'
import type { EditorValue, EditorVariable, JSONContent } from '../schema'
import { LINE_END, LINE_START, MOD, clickIntoEditor } from './testUtils'

const LABEL = 'Newsletter'

let style: HTMLStyleElement
beforeAll(() => {
  style = document.createElement('style')
  style.textContent = roadieCss
  document.head.append(style)
})
afterAll(() => style.remove())

afterEach(() => {
  cleanup()
  document.body.innerHTML = ''
})

const variables: EditorVariable[] = [
  {
    key: 'unsubscribe_url',
    label: 'Unsubscribe page',
    kind: 'url',
    tokens: { ae: '#OptOut#' }
  }
]

const p = (text: string, attrs?: JSONContent['attrs']): JSONContent => ({
  type: 'paragraph',
  ...(attrs && { attrs }),
  content: [{ type: 'text', text }]
})

const unsubscribe: JSONContent = {
  type: 'paragraph',
  attrs: { lock: 'all' },
  content: [
    { type: 'text', text: 'You bought tickets on Oztix. ' },
    {
      type: 'text',
      text: 'Unsubscribe',
      marks: [{ type: 'link', attrs: { variable: 'unsubscribe_url' } }]
    }
  ]
}

// A footer that stays, with an address to edit and a legal line that's fixed.
const footer: JSONContent = {
  type: 'section',
  attrs: { lock: 'remove' },
  content: [p('Ochre Kite Presents, Brisbane'), unsubscribe]
}

const email = (...content: JSONContent[]): EditorValue => ({
  version: 1,
  preset: 'email',
  doc: { type: 'doc', content }
})

const design = email(p('Doors open 7pm'), p('All ages'), footer)

function renderEmail(defaultValue = design) {
  const onValueChange = vi.fn()
  render(
    <Editor
      aria-label={LABEL}
      preset='email'
      toolbar='docked'
      variables={variables}
      defaultValue={defaultValue}
      onValueChange={onValueChange}
    />
  )
  return onValueChange
}

const textbox = () => screen.getByRole('textbox', { name: LABEL })

const saved = (onValueChange: ReturnType<typeof vi.fn>): JSONContent[] =>
  (onValueChange.mock.lastCall?.[0] as EditorValue | undefined)?.doc.content ??
  design.doc.content!

// Each lock in the doc, in order, as its block's type and lock.
function locks(content: readonly JSONContent[]): string[] {
  return content.flatMap((node) => [
    ...(node.attrs?.lock ? [`${node.type}:${String(node.attrs.lock)}`] : []),
    ...locks(node.content ?? [])
  ])
}

const FOOTER_LOCKS = ['section:remove', 'paragraph:all']

async function expectFooterKept(onValueChange: ReturnType<typeof vi.fn>) {
  // The footer's own text, as a reader sees it.
  await waitFor(() =>
    expect(textbox()).toHaveTextContent(
      'Ochre Kite Presents, BrisbaneYou bought tickets on Oztix. Unsubscribe'
    )
  )
  const content = saved(onValueChange)
  expect(content.at(-1)).toEqual(footer)
  expect(locks(content)).toEqual(FOOTER_LOCKS)
}

// Firefox ignores the clipboardData a ClipboardEvent is made with, so the data
// is set on the event itself.
function clipboard(type: 'copy' | 'paste', data: DataTransfer) {
  const event = new ClipboardEvent(type, { bubbles: true, cancelable: true })
  Object.defineProperty(event, 'clipboardData', { value: data })
  textbox().dispatchEvent(event)
}

async function openSectionMenu() {
  await userEvent.hover(
    await screen.findByText('Ochre Kite Presents, Brisbane')
  )
  await userEvent.click(
    await screen.findByRole('button', { name: 'Block actions' })
  )
  await pickMenuItem(userEvent, { item: 'Select section', staysOpen: true })
  await waitFor(() =>
    expect(screen.getByRole('menu')).toHaveTextContent('Section')
  )
  return screen.getByRole('menu')
}

describe('Editor email locks', () => {
  it('keeps a locked footer through select all and delete', async () => {
    const onValueChange = renderEmail()
    await clickIntoEditor(await screen.findByText('Doors open 7pm'))
    await userEvent.keyboard(`{${MOD}>}a{/${MOD}}{Backspace}`)
    await expectFooterKept(onValueChange)
    expect(textbox()).toHaveTextContent('Doors open 7pm')
  })

  it('keeps a locked footer through Delete on it selected whole', async () => {
    const onValueChange = renderEmail()
    await clickIntoEditor(
      await screen.findByText('Ochre Kite Presents, Brisbane')
    )
    // The paragraph, then the section holding it.
    await userEvent.keyboard('{Escape}{Escape}{Delete}{Backspace}')
    await expectFooterKept(onValueChange)
  })

  it('keeps a locked footer in place through the move and duplicate keys', async () => {
    const onValueChange = renderEmail()
    await clickIntoEditor(
      await screen.findByText('Ochre Kite Presents, Brisbane')
    )
    await userEvent.keyboard(
      `{Escape}{Escape}{${MOD}>}{Shift>}{ArrowUp}{/Shift}{/${MOD}}{${MOD}>}d{/${MOD}}`
    )
    await expectFooterKept(onValueChange)
    expect(saved(onValueChange)).toHaveLength(3)
  })

  it('keeps the frozen line when Delete runs from the line before it', async () => {
    const onValueChange = renderEmail()
    await clickIntoEditor(
      await screen.findByText('Ochre Kite Presents, Brisbane')
    )
    await userEvent.keyboard(`${LINE_END}{Delete}{Delete}`)
    await expectFooterKept(onValueChange)
  })

  it('edits the footer’s open lines, and nothing in its frozen one', async () => {
    const onValueChange = renderEmail()
    await clickIntoEditor(
      await screen.findByText('Ochre Kite Presents, Brisbane')
    )
    await userEvent.keyboard(`${LINE_END}, QLD`)
    await waitFor(() =>
      expect(saved(onValueChange).at(-1)?.content?.[0]).toEqual(
        p('Ochre Kite Presents, Brisbane, QLD')
      )
    )
    expect(saved(onValueChange).at(-1)?.content?.[1]).toEqual(unsubscribe)
    expect(
      (await screen.findByText(/You bought tickets/)).closest(
        '[contenteditable="false"]'
      )
    ).not.toBeNull()
  })

  it('breaks a line in a top-level block that stays, which keeps the lock', async () => {
    const onValueChange = renderEmail(
      email(p('Doors open 7pm'), p('Ochre Kite Presents', { lock: 'remove' }))
    )
    await clickIntoEditor(await screen.findByText('Ochre Kite Presents'))
    await userEvent.keyboard(`${LINE_END}${'{ArrowLeft}'.repeat(8)}`)
    await userEvent.keyboard('{Enter}')
    // The lock stays with the line's start, and the rest is an ordinary line.
    await waitFor(() =>
      expect(
        saved(onValueChange).map((block) => [
          block.content?.[0]?.text,
          block.attrs?.lock
        ])
      ).toEqual([
        ['Doors open 7pm', undefined],
        ['Ochre Kite ', 'remove'],
        ['Presents', undefined]
      ])
    )
  })

  it('adds a line before a top-level block that stays from its start', async () => {
    const onValueChange = renderEmail(
      email(p('Doors open 7pm'), p('Ochre Kite Presents', { lock: 'remove' }))
    )
    await clickIntoEditor(await screen.findByText('Ochre Kite Presents'))
    await userEvent.keyboard(LINE_START)
    await userEvent.keyboard('{Enter}')
    await waitFor(() =>
      expect(
        saved(onValueChange).map((block) => [
          block.content?.[0]?.text,
          block.attrs?.lock
        ])
      ).toEqual([
        ['Doors open 7pm', undefined],
        [undefined, undefined],
        ['Ochre Kite Presents', 'remove']
      ])
    )
  })

  it('breaks a line from a selection that runs on from a block that stays', async () => {
    const onValueChange = renderEmail(
      email(p('Ochre Kite Presents', { lock: 'remove' }), p('Doors open 7pm'))
    )
    await clickIntoEditor(await screen.findByText('Ochre Kite Presents'))
    await userEvent.keyboard(`${LINE_END}${'{ArrowLeft}'.repeat(8)}`)
    // From "Presents" to "Doors ", across the line break.
    await userEvent.keyboard(`{Shift>}${'{ArrowRight}'.repeat(15)}{/Shift}`)
    await userEvent.keyboard('{Enter}')
    await waitFor(() =>
      expect(
        saved(onValueChange).map((block) => [
          block.content?.[0]?.text,
          block.attrs?.lock
        ])
      ).toEqual([
        ['Ochre Kite ', 'remove'],
        ['open 7pm', undefined]
      ])
    )
  })

  it('starts an ordinary paragraph from the end of a locked heading', async () => {
    const onValueChange = renderEmail(
      email({
        type: 'heading',
        attrs: { level: 2, lock: 'remove' },
        content: [{ type: 'text', text: 'Ochre Kite Presents' }]
      })
    )
    await clickIntoEditor(await screen.findByText('Ochre Kite Presents'))
    await userEvent.keyboard(LINE_END)
    await userEvent.keyboard('{Enter}')
    await userEvent.keyboard('Doors')
    await waitFor(() =>
      expect(saved(onValueChange).slice(0, 2)).toEqual([
        {
          type: 'heading',
          attrs: { level: 2, lock: 'remove' },
          content: [{ type: 'text', text: 'Ochre Kite Presents' }]
        },
        p('Doors')
      ])
    )
  })

  it('breaks a list item in a list that stays into two items', async () => {
    const item = (text: string): JSONContent => ({
      type: 'listItem',
      content: [p(text)]
    })
    const onValueChange = renderEmail(
      email(p('Doors open 7pm'), {
        type: 'bulletList',
        attrs: { lock: 'remove' },
        content: [item('Gates open')]
      })
    )
    await clickIntoEditor(await screen.findByText('Gates open'))
    await userEvent.keyboard(`${LINE_END}{ArrowLeft}{ArrowLeft}`)
    await userEvent.keyboard('{Enter}')
    await waitFor(() =>
      expect(saved(onValueChange)[1]).toEqual({
        type: 'bulletList',
        attrs: { lock: 'remove' },
        content: [item('Gates op'), item('en')]
      })
    )
  })

  it('keeps a top-level block that stays out of a list, where its lock would be lost', async () => {
    const onValueChange = renderEmail(
      email(p('Doors open 7pm'), p('Ochre Kite Presents', { lock: 'remove' }))
    )
    await clickIntoEditor(await screen.findByText('Ochre Kite Presents'))
    await userEvent.click(screen.getByRole('button', { name: 'Bulleted list' }))
    // Typed after, so a refused wrap still leaves a change to read.
    await userEvent.keyboard('!')
    await waitFor(() =>
      expect(saved(onValueChange).map((block) => block.type)).toEqual([
        'paragraph',
        'paragraph'
      ])
    )
    expect(locks(saved(onValueChange))).toEqual(['paragraph:remove'])
  })

  it('offers no Turn into or drag for a locked line, as it does for an open one', async () => {
    renderEmail(
      email(p('Doors open 7pm'), p('Ochre Kite Presents', { lock: 'remove' }))
    )
    const menuOf = async (text: string) => {
      await userEvent.hover(await screen.findByText(text))
      return screen.findByRole('button', { name: 'Block actions' })
    }
    const open = await menuOf('Doors open 7pm')
    expect(open).toHaveAttribute('draggable', 'true')
    await userEvent.click(open)
    expect(
      await within(await screen.findByRole('menu')).findByRole('menuitem', {
        name: 'Turn into'
      })
    ).toBeInTheDocument()
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull())

    const locked = await menuOf('Ochre Kite Presents')
    expect(locked).toHaveAttribute('draggable', 'false')
    await userEvent.click(locked)
    const menu = await screen.findByRole('menu')
    // Read once the menu holds its items.
    await within(menu).findByRole('menuitem', { name: 'Delete' })
    expect(
      within(menu).queryByRole('menuitem', { name: 'Turn into' })
    ).toBeNull()
  })

  it('offers no Settings for a frozen section, in its menu or its toolbar', async () => {
    renderEmail(
      email(p('Doors open 7pm'), { ...footer, attrs: { lock: 'all' } })
    )
    const menu = await openSectionMenu()
    expect(
      within(menu).queryByRole('menuitem', { name: 'Settings' })
    ).toBeNull()
    await userEvent.keyboard('{Escape}')
    expect(await screen.findByText('Locked')).toBeVisible()
    // Shown only with the caret in the section, which a frozen one never has.
    expect(
      document.querySelector('button[aria-label="Section settings"]')
    ).toBeNull()
  })

  it('offers no way to move, copy, or delete a locked footer from its menu', async () => {
    renderEmail()
    const menu = await openSectionMenu()
    for (const name of ['Move up', 'Move down', 'Duplicate', 'Delete']) {
      expect(within(menu).getByRole('menuitem', { name })).toHaveAttribute(
        'aria-disabled',
        'true'
      )
    }
  })

  it('inserts below a frozen line in a footer that stays, but not in a frozen footer', async () => {
    const insertBelow = async () => {
      await userEvent.hover(await screen.findByText(/You bought tickets/))
      await userEvent.click(
        await screen.findByRole('button', { name: 'Block actions' })
      )
      return within(await screen.findByRole('menu')).getByRole('menuitem', {
        name: 'Insert below'
      })
    }
    renderEmail()
    expect(await insertBelow()).not.toHaveAttribute('aria-disabled', 'true')
    cleanup()
    renderEmail(
      email(p('Doors open 7pm'), { ...footer, attrs: { lock: 'all' } })
    )
    expect(await insertBelow()).toHaveAttribute('aria-disabled', 'true')
  })

  it('shows no actions for a frozen image, and does for an open one', async () => {
    const image = (lock?: string): JSONContent => ({
      type: 'image',
      attrs: {
        src: 'https://example.test/poster.webp',
        alt: lock ? 'Sponsor' : 'Poster',
        ...(lock && { lock })
      }
    })
    renderEmail(email(image(), p('Doors open 7pm'), image('all')))
    await userEvent.click(await screen.findByRole('img', { name: 'Sponsor' }))
    await expect(
      screen.findByRole('toolbar', { name: 'Image actions' }, { timeout: 300 })
    ).rejects.toThrow()
    // A second click, which opens an image's settings, opens none.
    await userEvent.click(screen.getByRole('img', { name: 'Sponsor' }))
    await expect(
      screen.findByRole('dialog', { name: 'Image settings' }, { timeout: 300 })
    ).rejects.toThrow()
    // The same click on an image that isn't locked shows them.
    await userEvent.click(screen.getByRole('img', { name: 'Poster' }))
    expect(
      await screen.findByRole('toolbar', { name: 'Image actions' })
    ).toBeVisible()
  })

  it('offers no way to move, copy, or delete a frozen column', async () => {
    const column = (text: string, lock?: string): JSONContent => ({
      type: 'column',
      ...(lock && { attrs: { lock } }),
      content: [p(text)]
    })
    renderEmail(
      email(p('Doors open 7pm'), {
        type: 'section',
        attrs: { lock: 'remove' },
        content: [
          {
            type: 'columns',
            content: [
              column('Legal line', 'all'),
              column('Address'),
              column('Phone')
            ]
          }
        ]
      })
    )
    await userEvent.hover(await screen.findByText('Legal line'))
    await userEvent.click(
      await screen.findByRole('button', { name: 'Column actions' })
    )
    const menu = await screen.findByRole('menu')
    for (const name of ['Move right', 'Duplicate', 'Delete']) {
      expect(within(menu).getByRole('menuitem', { name })).toHaveAttribute(
        'aria-disabled',
        'true'
      )
    }
  })

  it('keeps a frozen column in place when its grip is dragged', async () => {
    const column = (text: string, lock?: string): JSONContent => ({
      type: 'column',
      ...(lock && { attrs: { lock } }),
      content: [p(text)]
    })
    renderEmail(
      email(p('Doors open 7pm'), {
        type: 'section',
        attrs: { lock: 'remove' },
        content: [
          {
            type: 'columns',
            content: [column('Legal line', 'all'), column('Address')]
          }
        ]
      })
    )
    await userEvent.hover(await screen.findByText('Legal line'))
    const grip = await screen.findByRole('button', { name: 'Column actions' })
    const centre = (element: Element) => {
      const box = element.getBoundingClientRect()
      return { x: box.left + box.width / 2, y: box.top + box.height / 2 }
    }
    const fire = (type: string, at: { x: number; y: number }) =>
      grip.dispatchEvent(
        new PointerEvent(type, {
          bubbles: true,
          cancelable: true,
          pointerId: 1,
          pointerType: 'mouse',
          isPrimary: true,
          button: 0,
          buttons: type === 'pointerup' ? 0 : 1,
          clientX: at.x,
          clientY: at.y
        })
      )
    const from = centre(grip)
    const address = screen
      .getByText('Address')
      .closest('[data-type="column"]')!
      .getBoundingClientRect()
    const to = { x: address.right - 4, y: address.top + address.height / 2 }
    fire('pointerdown', from)
    for (let step = 1; step <= 8; step++) {
      fire('pointermove', {
        x: from.x + ((to.x - from.x) * step) / 8,
        y: from.y + ((to.y - from.y) * step) / 8
      })
    }
    fire('pointerup', to)
    // Typed after, so a refused drag still leaves a change to read.
    await clickIntoEditor(screen.getByText('Doors open 7pm'))
    await userEvent.keyboard(`${LINE_END}!`)
    await waitFor(() =>
      expect(textbox()).toHaveTextContent('Doors open 7pm!Legal lineAddress')
    )
  })

  it('offers no Show to for a footer that stays', async () => {
    renderEmail()
    const menu = await openSectionMenu()
    await userEvent.click(
      within(menu).getByRole('menuitem', { name: 'Settings' })
    )
    const settings = await screen.findByRole('dialog', {
      name: 'Section settings'
    })
    expect(within(settings).getByText('Look')).toBeVisible()
    expect(within(settings).queryByText('Show to')).toBeNull()
  })

  it('labels a locked section in its toolbar', async () => {
    renderEmail()
    await clickIntoEditor(
      await screen.findByText('Ochre Kite Presents, Brisbane')
    )
    expect(await screen.findByText('Locked')).toBeVisible()
  })

  it('pastes a copy of a locked footer as an ordinary section', async () => {
    const onValueChange = renderEmail()
    await clickIntoEditor(
      await screen.findByText('Ochre Kite Presents, Brisbane')
    )
    await userEvent.keyboard('{Escape}{Escape}')
    const data = new DataTransfer()
    clipboard('copy', data)
    await clickIntoEditor(await screen.findByText('Doors open 7pm'))
    await userEvent.keyboard(LINE_END)
    clipboard('paste', data)
    await waitFor(() =>
      expect(textbox().textContent?.match(/Ochre Kite Presents/g)).toHaveLength(
        2
      )
    )
    await waitFor(() =>
      expect(locks(saved(onValueChange))).toEqual(FOOTER_LOCKS)
    )
  })

  it('keeps a locked header first and footer last when an import replaces the email', async () => {
    const header = p('Ochre Kite Weekender', { lock: 'all' })
    const onValueChange = renderEmail(
      email(header, p('Doors open 7pm'), footer)
    )
    await pickMenuItem(userEvent, {
      from: await screen.findByRole('button', { name: 'More' }),
      item: 'Import HTML or MJML'
    })
    const dialog = await screen.findByRole('dialog', {
      name: 'Import HTML or MJML'
    })
    await Promise.all(dialog.getAnimations().map((fade) => fade.finished))
    await userEvent.click(
      within(dialog).getByText('In place of the whole email')
    )
    await userEvent.fill(
      within(dialog).getByRole('textbox', { name: 'Source' }),
      '<p>Gates 11am</p>'
    )
    await userEvent.click(
      within(dialog).getByRole('button', { name: 'Import' })
    )
    await waitFor(() =>
      expect(saved(onValueChange)).toEqual([header, p('Gates 11am'), footer])
    )
  })

  it('loads a new value from the app, even one without the footer', async () => {
    function App() {
      const [value, setValue] = useState(design)
      return (
        <>
          <button type='button' onClick={() => setValue(email(p('Fresh')))}>
            Load another
          </button>
          <Editor
            aria-label={LABEL}
            preset='email'
            value={value}
            onValueChange={setValue}
          />
        </>
      )
    }
    render(<App />)
    await userEvent.click(
      await screen.findByRole('button', { name: 'Load another' })
    )
    await waitFor(() => expect(textbox().textContent).toBe('Fresh'))
  })
})
