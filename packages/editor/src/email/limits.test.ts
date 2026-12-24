import { describe, expect, it } from 'vitest'

import type { JSONContent } from '../schema'
import {
  MAX_CHARACTERS,
  MAX_CHARACTERS_WITH_IMAGES,
  MAX_DESIGN_DEPTH,
  MAX_HTML_DEPTH,
  MAX_NODES
} from './limits'
import { renderEmail } from './renderEmail'

const p = (text: string): JSONContent => ({
  type: 'paragraph',
  content: [{ type: 'text', text }]
})
const design = (...content: JSONContent[]) =>
  renderEmail({
    kind: 'design',
    value: { version: 1, preset: 'email', doc: { type: 'doc', content } }
  })
const quoted = (levels: number) => {
  let node = p('Doors 7pm')
  for (let level = 0; level < levels; level++) {
    node = { type: 'blockquote', content: [node] }
  }
  return node
}

describe('the size of an email', () => {
  // The document, its paragraph, and that paragraph's text are levels too.
  it('renders a design as deep as the limit, and refuses one deeper', async () => {
    const deepest = MAX_DESIGN_DEPTH - 2
    await expect(design(quoted(deepest))).resolves.toBeTruthy()
    await expect(design(quoted(deepest + 1))).rejects.toThrow(
      /blocks can’t nest more than 100 deep/
    )
  })

  it('renders a design of as many blocks as the limit, and refuses one more', async () => {
    const blocks = Array.from({ length: MAX_NODES / 2 }, () => p('Hi'))
    await expect(design(...blocks)).resolves.toBeTruthy()
    await expect(design(...blocks, { type: 'horizontalRule' })).rejects.toThrow(
      /more than 10,000 blocks and runs of text/
    )
  })

  it('refuses a design of too much text', async () => {
    await expect(design(p('a'.repeat(MAX_CHARACTERS + 1)))).rejects.toThrow(
      /more than 2,000,000 characters/
    )
  })

  it.each<[string, JSONContent]>([
    ['preheader', { attrs: { preheader: 'a'.repeat(MAX_CHARACTERS) } }],
    [
      'links',
      {
        content: [
          {
            type: 'paragraph',
            content: [
              {
                type: 'text',
                text: 'Tickets',
                marks: [
                  {
                    type: 'link',
                    attrs: {
                      href: `https://example.com/${'a'.repeat(MAX_CHARACTERS)}`
                    }
                  }
                ]
              }
            ]
          }
        ]
      }
    ]
  ])('counts a design’s %s', async (_, doc) => {
    await expect(
      renderEmail({
        kind: 'design',
        value: {
          version: 1,
          preset: 'email',
          doc: { type: 'doc', content: [p('Hi')], ...doc }
        }
      })
    ).rejects.toThrow(/more than 2,000,000 characters/)
  })

  it('renders HTML as long as the limit, and refuses any longer', async () => {
    const html = 'a'.repeat(MAX_CHARACTERS)
    await expect(renderEmail({ kind: 'html', html })).resolves.toBeTruthy()
    await expect(
      renderEmail({ kind: 'html', html: `${html}a` })
    ).rejects.toThrow(/more than 2,000,000 characters/)
  })

  it('leaves embedded images out of the count, up to a limit of their own', async () => {
    const image = `<img alt="Poster" src="data:image/png;base64,${'iVBORw0KGgo+/'.repeat(100_000)}">`
    const html = `<p>Doors 7pm</p>${image.repeat(3)}`
    expect(html.length).toBeGreaterThan(MAX_CHARACTERS)
    const { text } = await renderEmail({ kind: 'html', html })
    expect(text).toBe('Doors 7pm')
    await expect(
      renderEmail({
        kind: 'html',
        html: image.repeat(
          Math.ceil(MAX_CHARACTERS_WITH_IMAGES / image.length) + 1
        )
      })
    ).rejects.toThrow(/more than 10,000,000 characters with its embedded/)
  })

  it('renders HTML as deep as the limit, and refuses any deeper', async () => {
    const nested = (levels: number) =>
      renderEmail({ kind: 'html', html: `${'<div>'.repeat(levels)}Hi` })
    await expect(nested(MAX_HTML_DEPTH)).resolves.toMatchObject({ text: 'Hi' })
    await expect(nested(MAX_HTML_DEPTH + 1)).rejects.toThrow(/512 deep/)
  })

  it('gives every refusal the same code', async () => {
    const refused = { name: 'RangeError', code: 'EMAIL_TOO_LARGE' }
    await expect(design(quoted(MAX_DESIGN_DEPTH))).rejects.toMatchObject(
      refused
    )
    await expect(
      renderEmail({ kind: 'html', html: 'a'.repeat(MAX_CHARACTERS + 1) })
    ).rejects.toMatchObject(refused)
    await expect(
      renderEmail({ kind: 'html', html: '<b>'.repeat(MAX_HTML_DEPTH + 1) })
    ).rejects.toMatchObject(refused)
  })
})
