import { afterEach, describe, expect, it } from 'vitest'
import { commands } from 'vitest/browser'

import type { EditorValue, JSONContent } from '../schema'

const text = (value: string) => [{ type: 'text', text: value }]
const h = (level: number, value: string): JSONContent => ({
  type: 'heading',
  attrs: { level },
  content: text(value)
})
const email = (...content: JSONContent[]): EditorValue => ({
  version: 1,
  preset: 'email',
  doc: { type: 'doc', content }
})

afterEach(() => {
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
      }).toEqual({ heading: 16, title: 12, detail: 4, action: 16, item: 40 })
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
      }).toEqual({ heading: 16, row: 20 })
    }
  )
})
