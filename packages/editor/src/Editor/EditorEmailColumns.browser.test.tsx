import {
  cleanup,
  render,
  screen,
  waitFor,
  within
} from '@testing-library/react'
import type { Editor as TiptapEditor } from '@tiptap/react'
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  onTestFinished,
  vi
} from 'vitest'
import { page, userEvent } from 'vitest/browser'

import { pickMenuItem } from '@oztix/roadie-browser-testing'

import { Editor } from '.'
import roadieCss from '../../vitest.browser.css?inline'
import type { EditorValue, JSONContent } from '../schema'
import { MOD, selectParagraph } from './testUtils'

const LABEL = 'Newsletter'

let style: HTMLStyleElement
beforeAll(() => {
  style = document.createElement('style')
  style.textContent = `${roadieCss} body { padding-inline: 96px; }`
  document.head.append(style)
})
afterAll(() => style.remove())
afterEach(() => {
  cleanup()
  document.body.innerHTML = ''
})

const p = (text: string): JSONContent => ({
  type: 'paragraph',
  content: [{ type: 'text', text }]
})
const column = (text: string): JSONContent => ({
  type: 'column',
  content: [p(text)]
})
const row = (...texts: string[]): JSONContent => ({
  type: 'columns',
  content: texts.map(column)
})

function renderEmail(...content: JSONContent[]) {
  const onValueChange = vi.fn()
  render(
    <Editor
      aria-label={LABEL}
      variables={[
        {
          key: 'tickets_left',
          label: 'Tickets left',
          tokens: { liquid: '{{ tickets_left }}' }
        }
      ]}
      defaultValue={{
        version: 1,
        preset: 'email',
        doc: { type: 'doc', content }
      }}
      onValueChange={onValueChange}
    />
  )
  return onValueChange
}

const lastDoc = (onValueChange: ReturnType<typeof vi.fn>) =>
  (onValueChange.mock.lastCall![0] as EditorValue).doc.content!

const texts = (node: JSONContent) =>
  (node.content ?? []).map((child) => child.content?.[0]?.content?.[0]?.text)

async function clickText(text: string) {
  await screen.findByRole('textbox', { name: LABEL })
  await userEvent.click(await screen.findByText(text))
}

/** Selects the row of columns holding `text`, climbing from its block. */
async function selectRow(text: string) {
  await clickText(text)
  await userEvent.keyboard('{Escape}{Escape}')
  await screen.findByRole('toolbar', { name: 'Columns actions' })
}

describe('Editor email columns', () => {
  it('keeps a block’s grip in the gap before its column, with no add button', async () => {
    renderEmail(row('Lineup', 'Tickets'))
    await clickText('Tickets')

    const grip = await screen.findByRole('button', { name: 'Block actions' })
    const textbox = screen.getByRole('textbox', { name: LABEL })
    const [left, right] = [
      ...textbox.querySelectorAll('[data-type="column"]')
    ].map((element) => element.getBoundingClientRect())

    await waitFor(() => {
      const box = grip.getBoundingClientRect()
      expect(box.left).toBeGreaterThanOrEqual(left!.right)
      expect(box.right).toBeLessThanOrEqual(right!.left + 1)
    })
    expect(screen.queryByRole('button', { name: 'Add block' })).toBe(null)
  })

  it('sets a stacked column’s grip off its text by the grip’s usual gap on a phone', async () => {
    await page.viewport(390, 700)
    onTestFinished(() => page.viewport(1280, 800))
    renderEmail(p('Doors 7pm'), row('Lineup', 'Tickets'))
    await clickText('Doors 7pm')
    const grip = await screen.findByRole('button', { name: 'Block actions' })
    const body = (await screen.findByText('Doors 7pm')).getBoundingClientRect()
    let bodyGap = 0
    await waitFor(() => {
      bodyGap = body.left - grip.getBoundingClientRect().right
      expect(bodyGap).toBeGreaterThan(0)
    })

    await clickText('Tickets')

    const text = (await screen.findByText('Tickets')).getBoundingClientRect()
    await waitFor(() =>
      expect(text.left - grip.getBoundingClientRect().right).toBeCloseTo(
        bodyGap,
        0
      )
    )
  })

  it('moves, copies and deletes a whole column from its grip', async () => {
    const onValueChange = renderEmail(row('Lineup', 'Tickets'))
    await clickText('Lineup')

    await userEvent.click(
      await screen.findByRole('button', { name: 'Column actions' })
    )
    const menu = await screen.findByRole('menu')
    expect(
      within(menu).getByRole('menuitem', { name: 'Delete' })
    ).toHaveAttribute('aria-disabled', 'true')
    await userEvent.click(
      within(menu).getByRole('menuitem', { name: 'Move right' })
    )
    await waitFor(() =>
      expect(texts(lastDoc(onValueChange)[0]!)).toEqual(['Tickets', 'Lineup'])
    )
    await userEvent.click(
      within(await screen.findByRole('menu')).getByRole('menuitem', {
        name: 'Duplicate'
      })
    )
    await waitFor(() =>
      expect(texts(lastDoc(onValueChange)[0]!)).toEqual([
        'Tickets',
        'Lineup',
        'Lineup'
      ])
    )

    await userEvent.click(await screen.findByText('Tickets'))
    await userEvent.click(
      await screen.findByRole('button', { name: 'Column actions' })
    )
    await userEvent.click(
      within(await screen.findByRole('menu')).getByRole('menuitem', {
        name: 'Delete'
      })
    )
    await waitFor(() =>
      expect(texts(lastDoc(onValueChange)[0]!)).toEqual(['Lineup', 'Lineup'])
    )
  })

  it('reaches the column’s actions by keyboard, from the block menu', async () => {
    const onValueChange = renderEmail(row('Lineup', 'Tickets'))
    await clickText('Lineup')

    await userEvent.keyboard(`{${MOD}>}/{/${MOD}}`)
    await pickMenuItem(userEvent, { item: 'Column actions', staysOpen: true })
    const menu = await screen.findByRole('menu')
    await waitFor(() =>
      expect(within(menu).getByRole('group', { name: 'Column' })).toBeVisible()
    )
    await userEvent.click(
      within(menu).getByRole('menuitem', { name: 'Move right' })
    )

    await waitFor(() =>
      expect(texts(lastDoc(onValueChange)[0]!)).toEqual(['Tickets', 'Lineup'])
    )
  })

  it('sets the columns’ layout and their order on a phone from their toolbar', async () => {
    const onValueChange = renderEmail(row('Lineup', 'Tickets'))
    await selectRow('Lineup')

    await userEvent.click(
      await screen.findByRole('button', { name: 'Layout: Equal' })
    )
    const layoutMenu = await screen.findByRole('menu')
    await pickMenuItem(userEvent, {
      item: 'Wide left (2:1)',
      role: 'menuitemradio'
    })
    await waitFor(() =>
      expect(lastDoc(onValueChange)[0]!.attrs).toEqual({ layout: 'wide-left' })
    )
    const stackTrigger = await screen.findByRole('button', {
      name: 'Stack on phone: Left first'
    })
    await userEvent.click(stackTrigger)
    await screen.findByRole('menuitemradio', { name: 'Right first' })
    // Its focus hand-back runs on unmount, after the exit, not on close.
    await waitFor(() => expect(layoutMenu).not.toBeInTheDocument())
    expect(stackTrigger).toBeInTheDocument()
    await pickMenuItem(userEvent, {
      item: 'Right first',
      role: 'menuitemradio'
    })

    await waitFor(() =>
      expect(lastDoc(onValueChange)[0]!.attrs).toEqual({
        layout: 'wide-left',
        stack: 'reverse'
      })
    )
  })

  it('heads each of the columns’ toolbar menus with what it sets', async () => {
    renderEmail(row('Lineup', 'Tickets'))
    await selectRow('Lineup')

    for (const [trigger, heading] of [
      ['Columns: 2 columns', 'Columns'],
      ['Layout: Equal', 'Layout'],
      ['Stack on phone: Left first', 'Stack on phone']
    ] as const) {
      await userEvent.click(
        await screen.findByRole('button', { name: trigger })
      )
      const menu = await screen.findByRole('menu')
      await waitFor(() =>
        expect(within(menu).getByRole('group', { name: heading })).toBeVisible()
      )
      expect(within(menu).getByText(heading)).toBeVisible()
      await userEvent.keyboard('{Escape}')
      await waitFor(() => expect(screen.queryByRole('menu')).toBe(null))
    }
  })

  it.each([
    [undefined, ['Lineup', 'Tickets', 'Doors']],
    ['reverse', ['Doors', 'Tickets', 'Lineup']]
  ] as const)(
    'moves a stacked column up and down on a phone (stack %s)',
    async (stack, shown) => {
      await page.viewport(390, 700)
      document.body.style.paddingInline = '0'
      onTestFinished(() => {
        document.body.style.paddingInline = ''
        return page.viewport(1280, 800)
      })
      const onValueChange = renderEmail({
        ...row('Lineup', 'Tickets', 'Doors'),
        attrs: { ...(stack && { stack }) }
      })
      await clickText('Tickets')
      const top = (text: string) =>
        screen.getByText(text).getBoundingClientRect().top
      expect([...shown].sort((a, b) => top(a) - top(b))).toEqual(shown)

      await userEvent.click(
        await screen.findByRole('button', { name: 'Column actions' })
      )
      const menu = await screen.findByRole('menu')
      expect(
        within(menu)
          .getAllByRole('menuitem')
          .map((item) => item.textContent)
      ).toEqual(['Move up', 'Move down', 'Duplicate', 'Delete'])
      await userEvent.click(
        within(menu).getByRole('menuitem', { name: 'Move up' })
      )

      // Up the screen, whichever way the row stacks.
      await waitFor(() => expect(top('Tickets')).toBeLessThan(top(shown[0])))
      expect(texts(lastDoc(onValueChange)[0]!)).toEqual(
        stack ? ['Lineup', 'Doors', 'Tickets'] : ['Tickets', 'Lineup', 'Doors']
      )
    }
  )

  it('puts the columns’ menus in one Layout menu on a phone, in about 200px', async () => {
    await page.viewport(390, 700)
    onTestFinished(() => page.viewport(1280, 800))
    const onValueChange = renderEmail(row('Lineup', 'Tickets'))
    await selectRow('Lineup')

    const toolbar = await screen.findByRole('toolbar', {
      name: 'Columns actions'
    })
    await waitFor(() =>
      expect(toolbar.getBoundingClientRect().width).toBeLessThanOrEqual(200)
    )
    expect(within(toolbar).getAllByRole('button')).toHaveLength(1)
    await userEvent.click(
      within(toolbar).getByRole('button', { name: 'Layout' })
    )
    const menu = await screen.findByRole('menu')
    await waitFor(() => expect(menu).toBeVisible())
    for (const name of ['Columns', 'Layout', 'Stack on phone']) {
      expect(within(menu).getByRole('group', { name })).toBeVisible()
    }
    for (const name of ['2 columns', 'Equal', 'Left first']) {
      expect(within(menu).getByRole('menuitemradio', { name })).toHaveAttribute(
        'aria-checked',
        'true'
      )
    }
    await userEvent.click(
      within(menu).getByRole('menuitemradio', { name: 'Wide right (1:2)' })
    )

    await waitFor(() =>
      expect(lastDoc(onValueChange)[0]!.attrs).toEqual({
        layout: 'wide-right'
      })
    )
  })

  it('centres a paragraph from the toolbar, and back', async () => {
    const onValueChange = renderEmail(p('Gates 11am'))
    await screen.findByRole('textbox', { name: LABEL })
    await selectParagraph(await screen.findByText('Gates 11am'))
    const centre = await screen.findByRole('button', { name: 'Centre' })

    await userEvent.click(centre)
    await waitFor(() =>
      expect(lastDoc(onValueChange)[0]!.attrs).toEqual({ align: 'center' })
    )
    expect(centre).toHaveAttribute('aria-pressed', 'true')
    expect(
      getComputedStyle(await screen.findByText('Gates 11am')).textAlign
    ).toBe('center')

    await userEvent.click(centre)
    await waitFor(() =>
      expect(lastDoc(onValueChange)[0]!.attrs).toBe(undefined)
    )
  })
})

describe('Editor email column chrome', () => {
  const section = (
    content: JSONContent[],
    attrs?: Record<string, unknown>
  ): JSONContent => ({ type: 'section', ...(attrs && { attrs }), content })
  const ruled = { showWhen: { key: 'tickets_left', op: 'exists' } }

  const columnOf = (text: string) =>
    screen.getByText(text).closest<HTMLElement>('[data-type="column"]')!
  const outlined = (element: Element) =>
    getComputedStyle(element).outlineColor !== 'rgba(0, 0, 0, 0)'
  const centre = (element: Element) => {
    const box = element.getBoundingClientRect()
    return { x: box.left + box.width / 2, y: box.top + box.height / 2 }
  }
  const overlaps = (a: DOMRect, b: DOMRect) =>
    a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom

  /** Presses the grip, moves to (x, y) in steps, and lets go there. */
  function drag(grip: Element, x: number, y: number, letGo = true) {
    const from = centre(grip)
    const fire = (type: string, at: { x: number; y: number }) =>
      grip.dispatchEvent(
        new PointerEvent(type, {
          bubbles: true,
          cancelable: true,
          composed: true,
          pointerId: 1,
          pointerType: 'mouse',
          isPrimary: true,
          button: 0,
          buttons: type === 'pointerup' ? 0 : 1,
          clientX: at.x,
          clientY: at.y
        })
      )
    fire('pointerdown', from)
    for (let step = 1; step <= 8; step++) {
      fire('pointermove', {
        x: from.x + ((x - from.x) * step) / 8,
        y: from.y + ((y - from.y) * step) / 8
      })
    }
    if (!letGo) return
    fire('pointerup', { x, y })
    // A browser clicks the grip it was pressed and let go on.
    grip.dispatchEvent(
      new MouseEvent('click', { bubbles: true, clientX: x, clientY: y })
    )
  }

  it('outlines only the column holding the caret, not its section or a hovered column', async () => {
    renderEmail(section([p('The lineup'), row('Lineup', 'Tickets')]))
    await clickText('Lineup')
    await userEvent.hover(screen.getByText('Tickets'))

    const textbox = screen.getByRole('textbox', { name: LABEL })
    await waitFor(() => {
      expect(outlined(columnOf('Lineup'))).toBe(true)
      // Once their outlines have faded.
      expect(outlined(columnOf('Tickets'))).toBe(false)
      expect(outlined(textbox.querySelector('[data-type="section"]')!)).toBe(
        false
      )
    })
  })

  it('puts the column grip on its column’s top edge, clear of the section’s toolbar', async () => {
    renderEmail(section([row('Lineup', 'Tickets')], ruled))
    const textbox = await screen.findByRole('textbox', { name: LABEL })
    // Its badge renders apart from the editor, once it has mounted.
    await waitFor(() =>
      expect(
        textbox.querySelector(
          '[data-slot="editor-section-toolbar"] [data-slot="badge"]'
        )
      ).not.toBe(null)
    )
    await clickText('Tickets')

    const grip = await screen.findByRole('button', { name: 'Column actions' })
    const column = columnOf('Tickets').getBoundingClientRect()
    await waitFor(() => {
      const box = grip.getBoundingClientRect()
      // Across the outline, which sits 4px out from the column.
      expect(box.top).toBeLessThan(column.top - 4)
      expect(box.bottom).toBeGreaterThan(column.top - 4)
    })
    const toolbar = textbox.querySelector(
      '[data-slot="editor-section-toolbar"]'
    )!
    for (const part of toolbar.querySelectorAll('*')) {
      const box = part.getBoundingClientRect()
      if (box.width === 0 || !part.checkVisibility()) continue
      expect(overlaps(box, grip.getBoundingClientRect())).toBe(false)
    }
    const { x, y } = centre(grip)
    expect(document.elementFromPoint(x, y)?.closest('button')).toBe(grip)
  })

  it('hides the section’s Settings while the caret is in one of its columns', async () => {
    renderEmail(section([p('The lineup'), row('Lineup', 'Tickets')]))
    await clickText('The lineup')
    const settings = await screen.findByRole('button', {
      name: 'Section settings'
    })
    await waitFor(() => expect(settings).toBeVisible())

    await userEvent.click(screen.getByText('Lineup'))

    await waitFor(() => expect(settings).not.toBeVisible())
  })

  it('drags a column by its grip to a new place in its row', async () => {
    const onValueChange = renderEmail(row('Lineup', 'Tickets', 'Doors'))
    await clickText('Lineup')
    const grip = await screen.findByRole('button', { name: 'Column actions' })
    await waitFor(() => expect(grip).toBeVisible())

    const doors = columnOf('Doors').getBoundingClientRect()
    drag(grip, doors.right - 4, doors.top + doors.height / 2)

    await waitFor(() =>
      expect(texts(lastDoc(onValueChange)[0]!)).toEqual([
        'Tickets',
        'Doors',
        'Lineup'
      ])
    )
    // A drag isn't a click, so its menu stays shut.
    expect(screen.queryByRole('menu')).toBe(null)
  })

  it('keeps the grip, and the editor its focus, and shows where the column lands mid-drag', async () => {
    renderEmail(row('Lineup', 'Tickets', 'Doors'))
    await clickText('Lineup')
    const grip = await screen.findByRole('button', { name: 'Column actions' })
    await waitFor(() => expect(grip).toBeVisible())
    const textbox = screen.getByRole('textbox', { name: LABEL })

    // A press would take focus from the editor, and the grip with it.
    expect(
      grip.dispatchEvent(
        new MouseEvent('mousedown', { bubbles: true, cancelable: true })
      )
    ).toBe(false)
    const doors = columnOf('Doors').getBoundingClientRect()
    drag(grip, doors.right - 4, doors.top + doors.height / 2, false)
    // Over another column's text, whose block takes the block grip.
    await userEvent.hover(screen.getByText('Doors'))

    const line = await waitFor(() => {
      const found = document.querySelector('[data-slot="editor-column-drop"]')
      expect(found).not.toBe(null)
      return found!.getBoundingClientRect()
    })
    expect(line.left).toBeGreaterThan(
      columnOf('Lineup').getBoundingClientRect().right
    )
    expect(line.height).toBeGreaterThan(doors.height / 2)
    expect(textbox).toHaveFocus()
    window.dispatchEvent(new PointerEvent('pointercancel', { pointerId: 1 }))
  })

  const editorOf = () =>
    (
      screen.getByRole('textbox', { name: LABEL }) as unknown as {
        editor: TiptapEditor
      }
    ).editor
  const rowTexts = (editor: TiptapEditor) => {
    const found: string[] = []
    editor.state.doc.descendants((node) => {
      if (node.type.name === 'column') found.push(node.textContent)
      return true
    })
    return found
  }
  const letGo = (x: number, y: number) =>
    window.dispatchEvent(
      new PointerEvent('pointerup', { pointerId: 1, clientX: x, clientY: y })
    )

  it('drags the same column on when an edit before it moves it mid-drag', async () => {
    renderEmail(p('Intro'), row('Lineup', 'Tickets', 'Doors'))
    await clickText('Lineup')
    const grip = await screen.findByRole('button', { name: 'Column actions' })
    await waitFor(() => expect(grip).toBeVisible())
    const editor = editorOf()

    const doors = columnOf('Doors').getBoundingClientRect()
    drag(grip, doors.right - 4, doors.top + doors.height / 2, false)
    editor.view.dispatch(editor.state.tr.insertText('New ', 1))
    letGo(doors.right - 4, doors.top + doors.height / 2)

    expect(editor.state.doc.firstChild!.textContent).toBe('New Intro')
    expect(rowTexts(editor)).toEqual(['Tickets', 'Doors', 'Lineup'])
  })

  it('drops nothing once the editor turns read-only mid-drag', async () => {
    renderEmail(row('Lineup', 'Tickets', 'Doors'))
    await clickText('Lineup')
    const grip = await screen.findByRole('button', { name: 'Column actions' })
    await waitFor(() => expect(grip).toBeVisible())
    const editor = editorOf()

    const doors = columnOf('Doors').getBoundingClientRect()
    drag(grip, doors.right - 4, doors.top + doors.height / 2, false)
    editor.setEditable(false)
    letGo(doors.right - 4, doors.top + doors.height / 2)

    expect(rowTexts(editor)).toEqual(['Lineup', 'Tickets', 'Doors'])
  })

  it('lets go of a drag when the editor unmounts mid-way', async () => {
    renderEmail(row('Lineup', 'Tickets', 'Doors'))
    await clickText('Lineup')
    const grip = await screen.findByRole('button', { name: 'Column actions' })
    await waitFor(() => expect(grip).toBeVisible())
    const editor = editorOf()
    const doors = columnOf('Doors').getBoundingClientRect()
    drag(grip, doors.right - 4, doors.top + doors.height / 2, false)
    cleanup()
    const dispatch = vi.spyOn(editor.view, 'dispatch')
    letGo(doors.right - 4, doors.top + doors.height / 2)

    expect(dispatch).not.toHaveBeenCalled()
  })

  it('stops following the pointer once the editor is destroyed mid-drag', async () => {
    renderEmail(row('Lineup', 'Tickets', 'Doors'))
    await clickText('Lineup')
    const grip = await screen.findByRole('button', { name: 'Column actions' })
    await waitFor(() => expect(grip).toBeVisible())
    const editor = editorOf()
    const doors = columnOf('Doors').getBoundingClientRect()
    drag(grip, doors.right - 4, doors.top + doors.height / 2, false)

    const removed = vi.spyOn(window, 'removeEventListener')
    onTestFinished(() => removed.mockRestore())
    cleanup()

    await waitFor(() => expect(editor.isDestroyed).toBe(true))
    expect(removed).toHaveBeenCalledWith('pointermove', expect.any(Function))
  })

  it('keeps dragging when another pointer is cancelled', async () => {
    const onValueChange = renderEmail(row('Lineup', 'Tickets', 'Doors'))
    await clickText('Lineup')
    const grip = await screen.findByRole('button', { name: 'Column actions' })
    await waitFor(() => expect(grip).toBeVisible())

    const doors = columnOf('Doors').getBoundingClientRect()
    drag(grip, doors.right - 4, doors.top + doors.height / 2, false)
    window.dispatchEvent(new PointerEvent('pointercancel', { pointerId: 2 }))
    letGo(doors.right - 4, doors.top + doors.height / 2)

    await waitFor(() =>
      expect(texts(lastDoc(onValueChange)[0]!)).toEqual([
        'Tickets',
        'Doors',
        'Lineup'
      ])
    )
  })

  it('gives the grip a thumb’s target above it on a phone, clear of the text', async () => {
    await page.viewport(390, 700)
    onTestFinished(() => page.viewport(1280, 800))
    renderEmail(p('Doors 7pm'), p('All ages'), row('Lineup', 'Tickets'))
    await clickText('Lineup')
    const grip = await screen.findByRole('button', { name: 'Column actions' })
    const hit = (x: number, y: number) =>
      grip.contains(document.elementFromPoint(x, y))
    const middle = (box: DOMRect) => box.left + box.width / 2

    await waitFor(() => {
      const box = grip.getBoundingClientRect()
      expect(hit(middle(box), box.top - 18)).toBe(true)
      expect(hit(box.left - 8, box.top + 4)).toBe(true)
      expect(hit(middle(box), box.bottom + 2)).toBe(false)
    })

    // Under another column, it stops short of that column's text.
    await clickText('Tickets')
    const above = (await screen.findByText('Lineup')).getBoundingClientRect()
    await waitFor(() => {
      const box = grip.getBoundingClientRect()
      expect(box.top).toBeGreaterThan(above.top)
      expect(hit(middle(box), above.bottom - 2)).toBe(false)
    })
  })

  it('keeps the grip’s thumb target off its section’s toolbar on a phone', async () => {
    await page.viewport(390, 700)
    onTestFinished(() => page.viewport(1280, 800))
    document.body.style.paddingInline = '0'
    onTestFinished(() => {
      document.body.style.paddingInline = ''
    })
    renderEmail(p('Doors 7pm'), {
      type: 'section',
      content: [row('Lineup', 'Tickets')]
    })
    await clickText('Lineup')
    const grip = await screen.findByRole('button', { name: 'Column actions' })
    const pill = document.querySelector(
      '[data-slot="editor-section-toolbar"] > *'
    )!

    await waitFor(() => {
      const box = grip.getBoundingClientRect()
      const bar = pill.getBoundingClientRect()
      // Near enough that the full target would cover the toolbar's edge.
      expect(bar.left - box.right).toBeGreaterThanOrEqual(0)
      expect(bar.left - box.right).toBeLessThan(8)
      expect(bar.bottom).toBeGreaterThan(box.top)
      const y =
        (Math.max(bar.top, box.top) + Math.min(bar.bottom, box.bottom)) / 2
      expect(grip.contains(document.elementFromPoint(box.left - 8, y))).toBe(
        true
      )
      expect(grip.contains(document.elementFromPoint(bar.left + 1, y))).toBe(
        false
      )
    })
  })

  it('drags a stacked column up its row on a phone', async () => {
    await page.viewport(390, 700)
    document.body.style.paddingInline = '0'
    onTestFinished(() => {
      document.body.style.paddingInline = ''
      return page.viewport(1280, 800)
    })
    const onValueChange = renderEmail(row('Lineup', 'Tickets', 'Doors'))
    await clickText('Doors')
    const grip = await screen.findByRole('button', { name: 'Column actions' })
    await waitFor(() => expect(grip).toBeVisible())

    const lineup = columnOf('Lineup').getBoundingClientRect()
    drag(grip, lineup.left + lineup.width / 2, lineup.top + 2)

    await waitFor(() =>
      expect(texts(lastDoc(onValueChange)[0]!)).toEqual([
        'Doors',
        'Lineup',
        'Tickets'
      ])
    )
  })

  it('shows the columns’ toolbar once the row is selected, not while typing in it', async () => {
    renderEmail(section([p('The lineup'), row('Lineup', 'Tickets')]))
    await clickText('Lineup')
    // Once the caret's chrome has caught up with the click.
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: 'Column actions' })
      ).toBeVisible()
    )
    expect(screen.queryByRole('toolbar', { name: 'Columns actions' })).toBe(
      null
    )

    // From the block to the row.
    await userEvent.keyboard('{Escape}{Escape}')

    await screen.findByRole('toolbar', { name: 'Columns actions' })
    expect(screen.getByRole('button', { name: 'Layout: Equal' })).toBeVisible()
  })
})
