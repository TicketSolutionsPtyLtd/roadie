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

// A computed colour can be `color(srgb …)`, so a canvas turns it into RGB.
function rgbOf(color: string) {
  const context = document.createElement('canvas').getContext('2d')!
  context.fillStyle = color
  context.fillRect(0, 0, 1, 1)
  return [...context.getImageData(0, 0, 1, 1).data.slice(0, 3)]
}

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
    // The floating toolbar draws again once the change lands.
    await screen.findByRole('button', { name: 'Block type: Small text' })
    const line = getComputedStyle(await screen.findByText('Unsubscribe'))
    // The text 70% over the white background, as the email sends it.
    expect([line.fontSize, line.lineHeight]).toEqual(['12px', '18px'])
    expect(rgbOf(line.color)).toEqual([92, 99, 106])

    await choose('Paragraph')
    await waitFor(() =>
      expect(lastDoc(onValueChange)[0]!.attrs).toBe(undefined)
    )
    // The floating toolbar draws again once the change lands.
    await screen.findByRole('button', { name: 'Block type: Paragraph' })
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

  it('draws a saved small line in a list at body size, as the email sends it', async () => {
    renderEmail({
      type: 'bulletList',
      content: [
        {
          type: 'listItem',
          content: [{ ...p('All ages'), attrs: { size: 'small' } }]
        }
      ]
    })
    await screen.findByRole('textbox', { name: LABEL })

    const line = getComputedStyle(await screen.findByText('All ages'))
    expect([line.fontSize, line.lineHeight]).toEqual(['16px', '24px'])
    expect(rgbOf(line.color)).toEqual([22, 32, 42])
  })

  it('draws small text in a tinted section in the text mixed over the tint', async () => {
    renderEmail({
      type: 'section',
      attrs: { look: 'tint' },
      content: [{ ...p('Legal'), attrs: { size: 'small' } }]
    })
    await screen.findByRole('textbox', { name: LABEL })

    // As renderEmail sends it on the tint, #565f68, give or take the browser
    // rounding a half (103.5) the other way.
    const color = rgbOf(
      getComputedStyle(await screen.findByText('Legal')).color
    )
    ;[86, 95, 104].forEach((channel, index) =>
      expect(Math.abs(color[index]! - channel)).toBeLessThanOrEqual(1)
    )
  })

  it('draws small text in an accent section in the section’s text colour', async () => {
    renderEmail({
      type: 'section',
      attrs: { look: 'accent' },
      content: [p('Doors 7pm'), { ...p('Legal'), attrs: { size: 'small' } }]
    })
    await screen.findByRole('textbox', { name: LABEL })

    // Mixed over the fill, it would fall under 3:1, so it keeps full colour.
    expect(
      rgbOf(getComputedStyle(await screen.findByText('Legal')).color)
    ).toEqual(
      rgbOf(getComputedStyle(await screen.findByText('Doors 7pm')).color)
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
