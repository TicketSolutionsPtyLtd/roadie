import { TicketIcon } from '@phosphor-icons/react'
import { cleanup, render, screen } from '@testing-library/react'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import { commands, userEvent } from 'vitest/browser'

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
import { clickIntoEditor } from './testUtils'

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
    ).toBeCloseTo(32, 0)

    const html = await commands.sentEmail(value)
    const sent = await openEmail(html)
    const line = [...sent.querySelectorAll('h2')][0]!
    expect(getComputedStyle(line.closest('td')!).paddingTop).toBe('8px')
  })
})

describe('Email card and footer edges', () => {
  const page = (...content: JSONContent[]) =>
    section({ look: 'page' }, ...content)
  const vip = (node: JSONContent): JSONContent => ({
    ...node,
    attrs: { ...node.attrs, showWhen: { key: 'vip', op: 'exists' } }
  })
  const small = (value: string): JSONContent => ({
    ...p(value),
    attrs: { size: 'small', align: 'center' }
  })

  /** Where the sent email's lines, its card, and the page end. */
  async function sentEdges(content: JSONContent[], width: number) {
    const sent = await openEmail(
      await commands.sentEmail(email(...content), outputs),
      width
    )
    const corner = (radius: string) =>
      sent
        .querySelector(`[style*="border-radius:${radius}"]`)!
        .getBoundingClientRect()
    return {
      lines: [...sent.querySelectorAll('h2, p')]
        .filter((line) => line.textContent?.trim())
        .map((line) => line.getBoundingClientRect()),
      top: corner('6px 6px 0 0').top,
      bottom: corner('0 0 6px 6px').bottom,
      end: sent.body.getBoundingClientRect().bottom
    }
  }

  it.each([600, 375])(
    'keeps 32px inside the card’s edges and around the footer at %ipx',
    async (width) => {
      const { lines, end, ...card } = await sentEdges(
        [
          p('First'),
          p('Last'),
          page(small('Why you got this'), small('Unsubscribe'))
        ],
        width
      )
      const [first, last, why, unsubscribe] = lines
      expect({
        top: Math.round(first!.top - card.top),
        bottom: Math.round(card.bottom - last!.bottom),
        aboveFooter: Math.round(why!.top - card.bottom),
        inFooter: Math.round(unsubscribe!.top - why!.bottom),
        belowFooter: Math.round(end - unsubscribe!.bottom)
      }).toEqual({
        top: 32,
        bottom: 32,
        aboveFooter: 32,
        inFooter: 16,
        belowFooter: 48
      })
    }
  )

  it('sends no gap for an empty footer', async () => {
    const empty = await sentEdges([p('Last'), page({ type: 'paragraph' })], 600)
    const none = await sentEdges([p('Last')], 600)
    expect(empty.end).toBe(none.end)
    expect(Math.round(none.end - none.lines[0]!.bottom)).toBe(56)
  })

  const edges: [string, JSONContent[], number][] = [
    ['text above a footer', [p('Above'), page(p('Below'))], 64],
    ['a data block above a footer', [events, page(p('Below'))], 64],
    ['a spacer above a footer', [p('Above'), spacer, page(p('Below'))], 96],
    [
      'a section above a footer',
      [section({}, p('Above')), page(p('Below'))],
      80
    ],
    [
      'a filled section above a footer',
      [section({ look: 'tint' }, p('Above')), page(p('Below'))],
      62
    ],
    [
      'a roomy footer',
      [p('Above'), section({ look: 'page', spacing: 'roomy' }, p('Below'))],
      80
    ],
    [
      'a tight footer',
      [p('Above'), section({ look: 'page', spacing: 'tight' }, p('Below'))],
      56
    ],
    ['a logo above the card', [page(p('Above')), h(2, 'Below')], 64],
    [
      'a logo above a filled section',
      [page(p('Above')), section({ look: 'tint' }, p('Below'))],
      62
    ],
    ['two page sections', [page(p('Above')), page(p('Below'))], 48],
    [
      'a tight page section above a roomy one',
      [
        section({ look: 'page', spacing: 'tight' }, p('Above')),
        section({ look: 'page', spacing: 'roomy' }, p('Below'))
      ],
      56
    ],
    [
      'a filled section with a rule above a footer',
      [vip(section({ look: 'tint' }, p('Above'))), page(p('Below'))],
      80
    ],
    [
      'a filled section with a rule below a logo',
      [page(p('Above')), vip(section({ look: 'tint' }, p('Below')))],
      80
    ],
    ['columns above a footer', [columnsOf(p('Above')), page(p('Below'))], 64]
  ]

  it.each(edges)('spaces %s as the email sends it', async (_, content, px) => {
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
    const sent = await openEmail(await commands.sentEmail(value, outputs))
    expect({
      canvas: gap(canvas, 'Above', 'Below', 'h2, p'),
      sent: gap(sent, 'Above', 'Below', 'h2, p')
    }).toEqual({ canvas: px, sent: px })
  })

  const ends: [string, JSONContent[], number, number][] = [
    ['text', [p('First'), p('Last')], 32, 32],
    ['a section', [section({}, p('First'), p('Last'))], 48, 48],
    [
      'a filled section',
      [section({ look: 'tint' }, p('First'), p('Last'))],
      30,
      30
    ],
    [
      'a filled section with a rule',
      [vip(section({ look: 'tint' }, p('First'), p('Last')))],
      48,
      48
    ],
    ['a spacer at the start', [spacer, p('First'), p('Last')], 64, 32]
  ]

  /** Where each block and line sits down the canvas, and the canvas's height. */
  const places = (canvas: HTMLElement) => {
    const { top, height } = canvas.getBoundingClientRect()
    return [
      height,
      ...[
        ...canvas.querySelectorAll(':scope > :not(.ProseMirror-gapcursor), p')
      ].map((block) => Math.round(block.getBoundingClientRect().top - top))
    ]
  }

  it.each<[string, JSONContent[], string, string]>([
    [
      'before a filled section',
      [section({ look: 'tint' }, p('Doors 7pm'))],
      'Doors 7pm',
      '{Home}{ArrowUp}'
    ],
    [
      'before a page section',
      [page(p('Logo')), p('Doors 7pm')],
      'Logo',
      '{Home}{ArrowUp}'
    ],
    [
      'between two page sections',
      [page(p('Logo')), page(p('Unsubscribe'))],
      'Unsubscribe',
      '{Home}{ArrowUp}'
    ],
    [
      'between a filled and a page section',
      [section({ look: 'tint' }, p('Doors 7pm')), page(p('Unsubscribe'))],
      'Unsubscribe',
      '{Home}{ArrowUp}'
    ],
    [
      'after a page section',
      [p('Doors 7pm'), page(p('Unsubscribe'))],
      'Unsubscribe',
      '{End}{ArrowDown}'
    ]
  ])('moves no block with the caret %s', async (_, content, line, keys) => {
    render(
      <Editor
        aria-label={LABEL}
        preset='email'
        defaultValue={email(...content)}
      />
    )
    const canvas = await screen.findByRole('textbox', { name: LABEL })
    await clickIntoEditor(await screen.findByText(line))
    const resting = places(canvas)
    await userEvent.keyboard(keys)
    await expect
      .poll(() => canvas.querySelector('.ProseMirror-gapcursor'))
      .not.toBeNull()
    expect(places(canvas)).toEqual(resting)
  })

  it.each(ends)(
    'sits %s as far from the card’s edges as it sends',
    async (_, content, top, bottom) => {
      const value = email(...content)
      render(<Editor aria-label={LABEL} preset='email' defaultValue={value} />)
      const canvas = await screen.findByRole('textbox', { name: LABEL })
      const box = (await screen.findByText('First')).getBoundingClientRect()
      const lastBox = screen.getByText('Last').getBoundingClientRect()
      const start = canvas.getBoundingClientRect().top
      const { paddingBottom } = getComputedStyle(canvas)
      const lastBlock = canvas.lastElementChild!
      const end =
        lastBlock.getBoundingClientRect().bottom +
        parseFloat(getComputedStyle(lastBlock).marginBottom) +
        parseFloat(paddingBottom)
      const sent = await sentEdges(content, 600)

      expect({
        top: Math.round(box.top - start),
        bottom: Math.round(end - lastBox.bottom)
      }).toEqual({ top, bottom })
      expect({
        top: Math.round(sent.lines[0]!.top - sent.top),
        bottom: Math.round(sent.bottom - sent.lines[1]!.bottom)
      }).toEqual({ top, bottom })
    }
  )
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
