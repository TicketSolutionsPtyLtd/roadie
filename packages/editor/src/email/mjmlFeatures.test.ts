import mjml2html from 'mjml'
import { describe, expect, it } from 'vitest'

import type { MjmlNode } from './mjmlTree'

// The two MJML features that run domutils, through cheerio and juice.
// `renderEmail` uses neither, so its own tests miss a domutils that breaks them.
const node = (
  tagName: string,
  attributes: Record<string, string>,
  children: MjmlNode[] = []
): MjmlNode => ({ tagName, attributes, children })

const render = async (head: MjmlNode) => {
  const text = {
    ...node('mj-text', { 'css-class': 'note' }),
    content: 'Doors 7pm'
  }
  const { html } = await mjml2html(
    node('mjml', {}, [
      node('mj-head', {}, [head]),
      node('mj-body', {}, [
        node('mj-section', {}, [node('mj-column', {}, [text])])
      ])
    ])
  )
  return html
}

describe('MJML with the overridden domutils', () => {
  it('writes inline styles onto the elements they match', async () => {
    expect(
      await render({
        ...node('mj-style', { inline: 'inline' }),
        content: '.note { color: red }'
      })
    ).toMatch(/<td[^>]*class="note"[^>]*style="[^"]*color: red/)
  })

  it('writes html attributes onto the elements they match', async () => {
    expect(
      await render(
        node('mj-html-attributes', {}, [
          node('mj-selector', { path: '.note div' }, [
            {
              ...node('mj-html-attribute', { name: 'data-doors' }),
              content: '7pm'
            }
          ])
        ])
      )
    ).toContain('data-doors="7pm"')
  })
})
