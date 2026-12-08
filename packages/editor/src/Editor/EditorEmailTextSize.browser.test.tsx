import { cleanup, render, screen, waitFor } from '@testing-library/react'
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
import type { EditorValue, JSONContent } from '../schema'
import { MOD, selectParagraph } from './testUtils'

const LABEL = 'Newsletter'

const p = (text: string): JSONContent => ({
  type: 'paragraph',
  content: [{ type: 'text', text }]
})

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

function renderEmail(...content: JSONContent[]) {
  const onValueChange = vi.fn()
  render(
    <Editor
      aria-label={LABEL}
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

const blockType = () => screen.getByRole('button', { name: /^Block type/ })

async function choose(item: string) {
  const from = await screen.findByRole('button', { name: /^Block type/ })
  await pickMenuItem(userEvent, { from, item, role: 'menuitemradio' })
}

describe('Editor email text size', () => {
  it('sets a paragraph small from the Block type menu, and back', async () => {
    const onValueChange = renderEmail(p('Unsubscribe'))
    await screen.findByRole('textbox', { name: LABEL })
    await selectParagraph(await screen.findByText('Unsubscribe'))

    await choose('Small text')
    await waitFor(() =>
      expect(lastDoc(onValueChange)[0]!.attrs).toEqual({ size: 'small' })
    )
    expect(blockType()).toHaveAccessibleName('Block type: Small text')
    const line = getComputedStyle(await screen.findByText('Unsubscribe'))
    expect([line.fontSize, line.lineHeight]).toEqual(['14px', '20px'])

    await choose('Paragraph')
    await waitFor(() =>
      expect(lastDoc(onValueChange)[0]!.attrs).toBe(undefined)
    )
    expect(blockType()).toHaveAccessibleName('Block type: Paragraph')
    expect(
      getComputedStyle(await screen.findByText('Unsubscribe')).fontSize
    ).toBe('16px')
  })

  it('puts small text back to body size with the Paragraph shortcut', async () => {
    const onValueChange = renderEmail({
      ...p('Unsubscribe'),
      attrs: { size: 'small' }
    })
    await screen.findByRole('textbox', { name: LABEL })
    await selectParagraph(await screen.findByText('Unsubscribe'))

    await userEvent.keyboard(`{${MOD}>}{Alt>}{Digit0}{/Alt}{/${MOD}}`)
    await waitFor(() =>
      expect(lastDoc(onValueChange)[0]!.attrs).toBe(undefined)
    )
  })

  it('takes a list’s line out of the list to set it small, as a heading does', async () => {
    const onValueChange = renderEmail({
      type: 'bulletList',
      content: [{ type: 'listItem', content: [p('Unsubscribe')] }]
    })
    await screen.findByRole('textbox', { name: LABEL })
    await selectParagraph(await screen.findByText('Unsubscribe'))

    await choose('Small text')
    await waitFor(() =>
      expect(lastDoc(onValueChange)[0]).toEqual({
        ...p('Unsubscribe'),
        attrs: { size: 'small' }
      })
    )
  })

  it('turns a heading into small text', async () => {
    const onValueChange = renderEmail({
      type: 'heading',
      attrs: { level: 2, align: 'center' },
      content: [{ type: 'text', text: 'Legal' }]
    })
    await screen.findByRole('textbox', { name: LABEL })
    await selectParagraph(await screen.findByText('Legal'))

    await choose('Small text')
    await waitFor(() =>
      expect(lastDoc(onValueChange)[0]).toEqual({
        type: 'paragraph',
        attrs: { align: 'center', size: 'small' },
        content: [{ type: 'text', text: 'Legal' }]
      })
    )
  })
})
