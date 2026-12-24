import type { StoredEmailContent } from '../schema/emailContent'

/** The most characters an email can hold, without its embedded images. */
export const MAX_CHARACTERS = 2_000_000

/** The most blocks and runs of text a design can hold. */
export const MAX_NODES = 10_000

/** The deepest a design's blocks can nest. */
export const MAX_DESIGN_DEPTH = 100

/** The deepest an HTML email's elements can nest, as in Chrome and Safari. */
export const MAX_HTML_DEPTH = 512

/** The most characters an email can hold with its embedded images. */
export const MAX_CHARACTERS_WITH_IMAGES = 10_000_000

const count = (limit: number) => limit.toLocaleString('en-AU')

/** An error an app can tell from others by its `code`, which stays the same. */
export const tooLarge = (message: string) =>
  Object.assign(new RangeError(message), { code: 'EMAIL_TOO_LARGE' })

const tooLong = () =>
  tooLarge(`An email can’t hold more than ${count(MAX_CHARACTERS)} characters.`)

// An image written into the HTML itself: long, but one attribute to read.
const EMBEDDED_IMAGE = /\bdata:image\/[\w+/=%.,;:~!*()-]+/gi

function characterCounter() {
  let all = 0
  let images = 0
  return (text: string) => {
    all += text.length
    if (all > MAX_CHARACTERS_WITH_IMAGES) {
      throw tooLarge(
        `An email can’t hold more than ${count(MAX_CHARACTERS_WITH_IMAGES)} characters with its embedded images.`
      )
    }
    for (const [image] of text.matchAll(EMBEDDED_IMAGE)) images += image.length
    if (all - images > MAX_CHARACTERS) throw tooLong()
  }
}

export function checkHtmlSize(html: string) {
  characterCounter()(html)
}

type DesignNode = {
  text?: unknown
  attrs?: unknown
  marks?: unknown
  content?: unknown
}

/** Throws on a design past a limit. */
export function checkDesignSize({
  value
}: Extract<StoredEmailContent, { kind: 'design' }>) {
  const add = characterCounter()
  // Text, links, alt text and the preheader all end up in the email.
  const addStrings = (values: unknown[]) => {
    for (let next = values.pop(); next != null; next = values.pop()) {
      if (typeof next === 'string') add(next)
      else if (typeof next === 'object') {
        for (const value of Object.values(next)) {
          if (value != null) values.push(value)
        }
      }
    }
  }
  // The document itself isn't one of its blocks.
  let nodes = -1
  const left: { node: DesignNode; depth: number }[] = [
    { node: { content: [value?.doc] }, depth: 0 }
  ]
  for (let next = left.pop(); next; next = left.pop()) {
    const { node, depth } = next
    if (depth > MAX_DESIGN_DEPTH + 1) {
      throw tooLarge(
        `An email’s blocks can’t nest more than ${MAX_DESIGN_DEPTH} deep.`
      )
    }
    addStrings([node.text ?? '', node.attrs ?? '', node.marks ?? ''])
    if (!Array.isArray(node.content)) continue
    nodes += node.content.length
    if (nodes > MAX_NODES) {
      throw tooLarge(
        `An email can’t hold more than ${count(MAX_NODES)} blocks and runs of text.`
      )
    }
    for (const child of node.content) {
      if (child && typeof child === 'object') {
        left.push({ node: child, depth: depth + 1 })
      }
    }
  }
}
