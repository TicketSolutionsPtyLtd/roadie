import { TicketIcon } from '@phosphor-icons/react'
import { cleanup, render, screen } from '@testing-library/react'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import { commands } from 'vitest/browser'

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
import type { EditorValue, JSONContent } from '../schema'

const LABEL = 'Newsletter'

const text = (value: string) => [{ type: 'text', text: value }]
const p = (value: string): JSONContent => ({
  type: 'paragraph',
  content: text(value)
})
const h = (level: number, value: string): JSONContent => ({
  type: 'heading',
  attrs: { level },
  content: text(value)
})
const spacer: JSONContent = { type: 'spacer', attrs: { height: 32 } }
const divider: JSONContent = { type: 'horizontalRule' }
const section = (
  attrs: Record<string, string>,
  ...content: JSONContent[]
): JSONContent => ({ type: 'section', attrs, content })
const column = (...content: JSONContent[]): JSONContent => ({
  type: 'column',
  content
})

const columnsOf = (...content: JSONContent[]): JSONContent => ({
  type: 'columns',
  content: [column(...content), column(p('Beside'))]
})

// An app's block, whose view draws the one title its resolver sends.
const dataBlock = (
  name: string,
  title: string,
  hasView = true
): EditorBlock => ({
  label: `${name} block`,
  icon: TicketIcon,
  node: Node.create({
    name,
    group: 'block',
    atom: true,
    parseHTML: () => [{ tag: `div[data-${name}]` }],
    renderHTML: ({ HTMLAttributes }) => [
      'div',
      mergeAttributes(HTMLAttributes, { [`data-${name}`]: '' }),
      ['p', title]
    ],
    ...(hasView && {
      addNodeView: () =>
        reactNodeView((_: EditorNodeViewProps) => (
          <NodeViewWrapper>
            <p>{title}</p>
          </NodeViewWrapper>
        ))
    })
  })
})
const extensions = [
  dataBlock('events', 'Above'),
  dataBlock('plainEvents', 'Above', false),
  dataBlock('venue', 'Below'),
  dataBlock('ownHtml', 'Below')
]
const list = (title: string) => ({
  layout: 'list' as const,
  items: [{ title }]
})
const outputs = {
  events: list('Above'),
  plainEvents: list('Above'),
  venue: list('Below'),
  // Opens with a comment, which takes no space.
  ownHtml: [
    { tagName: 'mj-raw', content: '<!-- Venue -->' },
    { tagName: 'mj-raw', content: '<p style="margin:0">Below</p>' }
  ]
}
const events: JSONContent = { type: 'events' }

const email = (...content: JSONContent[]): EditorValue => ({
  version: 1,
  preset: 'email',
  doc: { type: 'doc', content }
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

/** The sent email in a frame, as a mail client shows it at `width`. */
async function openEmail(html: string, width = 600) {
  const frame = document.createElement('iframe')
  frame.style.cssText = `width: ${width}px; height: 2000px; border: 0`
  const loaded = new Promise((resolve) => {
    frame.addEventListener('load', resolve, { once: true })
  })
  frame.srcdoc = html
  document.body.append(frame)
  await loaded
  return frame.contentDocument!
}

/** The space between two lines of text, or whatever holds them. */
function gap(root: ParentNode, above: string, below: string, selector: string) {
  const box = (value: string) =>
    [...root.querySelectorAll(selector)]
      .find((element) => element.textContent?.trim() === value)!
      .getBoundingClientRect()
  return Math.round(box(below).top - box(above).bottom)
}

describe('Editor email spacing', () => {
  const cases: [string, JSONContent[], number][] = [
    ['a level 2 heading under text', [p('Above'), h(2, 'Below')], 40],
    ['a level 3 heading under text', [p('Above'), h(3, 'Below')], 32],
    ['a level 4 heading under text', [p('Above'), h(4, 'Below')], 24],
    ['text under a heading', [h(2, 'Above'), p('Below')], 8],
    ['a heading under a heading', [h(2, 'Above'), h(3, 'Below')], 8],
    ['text under text', [p('Above'), p('Below')], 16],
    ['a heading after a spacer', [p('Above'), spacer, h(2, 'Below')], 48],
    ['a spacer after a heading', [h(2, 'Above'), spacer, p('Below')], 48],
    ['a heading after a divider', [p('Above'), divider, h(2, 'Below')], 33],
    ['a divider after a heading', [h(2, 'Above'), divider, p('Below')], 25],
    [
      'a heading first in a section',
      [p('Above'), section({}, h(2, 'Below'))],
      32
    ],
    ['a section after a heading', [h(2, 'Above'), section({}, p('Below'))], 32],
    ['a heading after a section', [section({}, p('Above')), h(2, 'Below')], 56],
    [
      'a heading after a tight section',
      [section({ spacing: 'tight' }, p('Above')), h(2, 'Below')],
      48
    ],
    [
      'a heading after a roomy section',
      [section({ spacing: 'roomy' }, p('Above')), h(2, 'Below')],
      72
    ],
    [
      'a heading after a filled section',
      [section({ look: 'tint' }, p('Above')), h(2, 'Below')],
      56
    ],
    [
      'a filled section after a heading',
      [h(2, 'Above'), section({ look: 'tint' }, p('Below'))],
      32
    ],
    [
      'a heading inside a filled section',
      [section({ look: 'accent' }, p('Above'), h(2, 'Below'))],
      40
    ],
    [
      'a heading inside a column',
      [
        {
          type: 'columns',
          content: [column(p('Above'), h(2, 'Below')), column(p('Beside'))]
        }
      ],
      40
    ],
    [
      'a heading after columns',
      [
        { type: 'columns', content: [column(p('Above')), column(p('Beside'))] },
        h(2, 'Below')
      ],
      40
    ],
    [
      'columns after a heading',
      [
        h(2, 'Above'),
        { type: 'columns', content: [column(p('Below')), column(p('Beside'))] }
      ],
      8
    ],
    ['text after a data block', [events, p('Below')], 32],
    [
      'text after a data block with no view of its own',
      [{ type: 'plainEvents' }, p('Below')],
      32
    ],
    ['a data block after another', [events, { type: 'venue' }], 32],
    ['a block’s own HTML after another', [events, { type: 'ownHtml' }], 32],
    [
      'a block’s own HTML after a heading',
      [h(2, 'Above'), { type: 'ownHtml' }],
      8
    ],
    ['a data block after text', [p('Above'), { type: 'venue' }], 16],
    ['columns after a data block', [events, columnsOf(p('Below'))], 32],
    [
      'text after a data block in a column',
      [columnsOf(events, p('Below'))],
      32
    ],
    [
      'text after a data block in a filled section',
      [section({ look: 'tint' }, events, p('Below'))],
      32
    ],
    ['a level 2 heading after a data block', [events, h(2, 'Below')], 40],
    ['a level 4 heading after a data block', [events, h(4, 'Below')], 32],
    ['a spacer after a data block', [events, spacer, p('Below')], 48],
    ['a divider after a data block', [events, divider, p('Below')], 33],
    ['a section after a data block', [events, section({}, p('Below'))], 32],
    [
      'a filled section after a data block',
      [events, section({ look: 'tint' }, p('Below'))],
      32
    ],
    [
      'text after a section that ends in a data block',
      [section({}, events), p('Below')],
      32
    ]
  ]

  it.each(cases)('spaces %s as the email sends it', async (_, content, px) => {
    const value = email(...content)
    render(
      <Editor
        aria-label={LABEL}
        preset='email'
        extensions={extensions}
        defaultValue={value}
      />
    )
    const canvas = await screen.findByRole('textbox', { name: LABEL })
    await screen.findByText('Below')
    const html = await commands.sentEmail(value, outputs)
    const sent = await openEmail(html)

    const selector = 'h2, h3, h4, p'
    expect({
      canvas: gap(canvas, 'Above', 'Below', selector),
      sent: gap(sent, 'Above', 'Below', selector)
    }).toEqual({ canvas: px, sent: px })
  })

  it('starts the card again after a page section, with no extra space', async () => {
    const value = email(
      section({ look: 'page' }, p('Logo')),
      h(2, 'Lineup'),
      p('Doors 7pm')
    )
    render(<Editor aria-label={LABEL} defaultValue={value} />)
    const canvas = await screen.findByRole('textbox', { name: LABEL })
    const heading = await screen.findByText('Lineup')
    const page = canvas.querySelector('[data-look="page"]')!
    expect(
      heading.getBoundingClientRect().top - page.getBoundingClientRect().bottom
    ).toBeCloseTo(8, 0)

    const html = await commands.sentEmail(value)
    const sent = await openEmail(html)
    const line = [...sent.querySelectorAll('h2')][0]!
    expect(getComputedStyle(line.closest('td')!).paddingTop).toBe('8px')
  })
})

describe('Sent email layouts', () => {
  const show = (title: string) => ({
    title,
    detail: `${title} detail`,
    href: 'https://www.oztix.com.au/',
    action: `${title} tickets`,
    image: { src: 'https://example.test/show.jpg', alt: title }
  })
  const items = [show('Ochre Kite Weekender'), show('Velvet Dingo Fest')]
  const send = async (layout: 'card' | 'list', width: number) => {
    const value = email(h(2, 'Featured'), {
      type: 'events',
      attrs: { layout }
    })
    const html = await commands.sentEmail(value, { events: { layout, items } })
    const sent = await openEmail(html, width)
    // An image that can't load has no height of its own to measure from.
    for (const image of sent.querySelectorAll('img')) {
      image.style.height = '48px'
    }
    return sent
  }

  const boxes = (elements: Iterable<Element>) =>
    [...elements].map((element) => element.getBoundingClientRect())
  const between = (above: DOMRect, below: DOMRect) =>
    Math.round(below.top - above.bottom)

  it.each([600, 375])(
    'keeps a card’s parts nearer each other than the next item at %ipx',
    async (width) => {
      const sent = await send('card', width)
      const heading = sent.querySelector('h2')!.getBoundingClientRect()
      const images = boxes(sent.querySelectorAll('img'))
      const text = (value: string) =>
        boxes(
          [...sent.querySelectorAll('td > div')].filter(
            (element) => element.textContent?.trim() === value
          )
        )[0]!
      const [button] = boxes(
        [...sent.querySelectorAll('a')].filter(
          (link) => link.textContent?.trim() === 'Ochre Kite Weekender tickets'
        )
      )
      const title = text('Ochre Kite Weekender')
      const detail = text('Ochre Kite Weekender detail')

      expect({
        heading: between(heading, images[0]!),
        title: between(images[0]!, title),
        detail: between(title, detail),
        action: between(detail, button!),
        item: between(button!, images[1]!)
      }).toEqual({ heading: 8, title: 12, detail: 4, action: 16, item: 40 })
    }
  )

  it.each([600, 375])(
    'spaces a list’s rows, and not its first from its heading, at %ipx',
    async (width) => {
      const sent = await send('list', width)
      const heading = sent.querySelector('h2')!.getBoundingClientRect()
      const images = sent.querySelectorAll('img')
      const [first, second] = [...images].map(
        (image) => image.closest('tr')!.cells[1]!
      )
      const top = (cell: HTMLTableCellElement) =>
        cell.getBoundingClientRect().top +
        parseFloat(getComputedStyle(cell).paddingTop)

      expect({
        heading: Math.round(top(first!) - heading.bottom),
        row: Math.round(top(second!) - first!.getBoundingClientRect().bottom)
      }).toEqual({ heading: 8, row: 20 })
    }
  )
})
