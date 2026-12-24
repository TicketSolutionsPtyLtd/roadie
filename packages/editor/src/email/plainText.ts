import { ITEM_IMAGE_CLASS } from './blockLayouts'
import { MAX_HTML_DEPTH, tooLarge } from './limits'
import { Parser } from './vendor'

type Element = {
  name: string
  attributes: Attributes
  children: HtmlNode[]
  /** Whether it's straight inside a list item, as a nested list is. */
  isInItem: boolean
}
type HtmlNode = Element | string
type Attributes = Readonly<Record<string, string>>

/** The width text wraps at, which leaves room for a reply's quote marks. */
const WIDTH = 78

// Lists and quotes sit in no further once this little width is left.
const MIN_WIDTH = 20

// Shared, as most elements have none.
const NO_ATTRIBUTES: Attributes = {}

const attributesOf = (attributes: Attributes) => {
  for (const _ in attributes) return attributes
  return NO_ATTRIBUTES
}

// What a page holds that isn't words.
const UNSEEN = new Set(['script', 'style'])

/** The page's elements and text, with no comments, scripts, or styles. */
function parsed(html: string): HtmlNode[] {
  const root: Element = {
    name: '',
    attributes: {},
    children: [],
    isInItem: false
  }
  const bodies: Element[] = []
  const open = [root]
  let bodyDepth = 0
  const parser = new Parser({
    onopentag(name, attributes) {
      if (open.length > MAX_HTML_DEPTH) {
        throw tooLarge(
          `An email’s HTML can’t nest elements more than ${MAX_HTML_DEPTH} deep.`
        )
      }
      const parent = open.at(-1)!
      const isInItem = parent.name === 'li'
      const element: Element = {
        name,
        attributes: attributesOf(attributes),
        children: [],
        isInItem
      }
      if (!UNSEEN.has(name)) parent.children.push(element)
      if (name === 'body' && bodyDepth === 0) {
        bodies.push(element)
        bodyDepth = open.length
      }
      open.push(element)
    },
    onclosetag() {
      open.pop()
      if (open.length === bodyDepth) bodyDepth = 0
    },
    ontext(text) {
      const { children } = open.at(-1)!
      if (typeof children.at(-1) === 'string') {
        children[children.length - 1] += text
      } else {
        children.push(text)
      }
    }
  })
  parser.end(html)
  return bodies.length > 0 ? bodies : root.children
}

// HTML's own spaces, plus the zero-width one. A no-break space is a character.
const WORDS = /[^ \t\r\n\f\u200b]+/g
const SPACES = new Set(' \t\r\n\f\u200b')

const NO_WORDS: readonly string[] = []

// Text set in is marked, then its lines get their prefixes in one go. The
// marks are control characters, which addText takes out of a page's own text.
const OPEN = '\u0001'
const FIRST = '\u0002'
const CLOSE = '\u0003'
// oxlint-disable-next-line no-control-regex
const MARKS = /[\u0001-\u0003]/g
// oxlint-disable-next-line no-control-regex
const BREAK_OR_MARK = /[\u0001\u0003\n]/g
const QUOTE = '> '

const setIn = (text: string, prefix: string) =>
  OPEN + prefix + FIRST + text + CLOSE

/** Marked text as it reads, with no more than one blank line in a row. */
function written(marked: string) {
  const insets: string[] = []
  let inset = ''
  let text = ''
  let line = ''
  let breaks = 0
  const endLine = () => {
    const words = line.trimEnd()
    if (words) {
      if (text) text += '\n'.repeat(Math.min(breaks, 2))
      text += words
      breaks = 0
    }
    breaks++
    line = ''
  }
  let from = 0
  for (const { 0: found, index } of marked.matchAll(BREAK_OR_MARK)) {
    if (index < from) continue
    line += marked.slice(from, index)
    from = index + 1
    if (found === '\n') {
      endLine()
      line = inset
    } else if (found === CLOSE) {
      inset = inset.slice(0, inset.length - insets.pop()!.length)
    } else {
      from = marked.indexOf(FIRST, index) + 1
      const prefix = marked.slice(index + 1, from - 1)
      line += prefix
      insets.push(prefix === QUOTE ? QUOTE : ' '.repeat(prefix.length))
      inset += insets.at(-1)!
    }
  }
  line += marked.slice(from)
  endLine()
  return text
}

/** Text wrapped to a width, with the line breaks owed around it. */
class Block {
  /** The blocks inside it so far, or all of its text where it keeps spaces. */
  private text = ''
  /** The lines filled since the last of those blocks. */
  private lines = ''
  /** The line being filled, up to its last word, which text may still join. */
  private line = ''
  private word = ''
  private isSpaced = false
  private mayBreak = false
  /** The line breaks owed after what's been added. */
  private owed = 0

  constructor(
    readonly width: number,
    /** The line breaks owed before it. */
    public before: number,
    readonly keepsSpaces: boolean
  ) {}

  /** The line breaks owed after it, given how many its element asks for. */
  after(least: number) {
    return Math.max(this.owed, least)
  }

  /** Adds text to the line, wrapping it, and returns the words it wrapped. */
  addText(unmarked: string): readonly string[] {
    const text = unmarked.replace(MARKS, '')
    if (this.keepsSpaces) {
      this.text += text
      return NO_WORDS
    }
    const words = text.match(WORDS) ?? NO_WORDS
    if (text === '' || (words.length === 0 && this.owed > 0)) return words
    if (this.owed > 0) this.breakLine(this.owed)
    this.owed = 0
    let joins = !this.isSpaced && !SPACES.has(text[0]!)
    for (const word of words) {
      if (joins) this.joinWord(word)
      else this.addWord(word)
      joins = false
    }
    this.isSpaced = SPACES.has(text.at(-1)!)
    return words
  }

  private get room() {
    return this.width - this.line.length - this.word.length
  }

  private addWord(word: string) {
    if (this.word && word.length + 1 > this.room) this.breakLine()
    if (this.word) this.line += `${this.word} `
    this.word = word
  }

  private joinWord(word: string) {
    if (this.mayBreak && word.length > this.room) {
      this.mayBreak = false
      this.addWord(word)
      return
    }
    // A word that outgrows its line goes to the next one whole.
    if (this.line && word.length > this.room) {
      const joined = this.word + word
      this.word = ''
      this.line = this.line.slice(0, -1)
      this.breakLine()
      this.word = joined
      return
    }
    this.word += word
  }

  breakLine(count = 1) {
    if (this.keepsSpaces) {
      this.text += '\n'
      return
    }
    this.lines += this.line + this.word + '\n'.repeat(count)
    this.line = ''
    this.word = ''
  }

  /** Lets the next word start a line rather than overflow the one it joins. */
  allowBreak() {
    this.mayBreak = true
  }

  /** Adds the text of a block inside it, on lines of its own. */
  addBlock(text: string, before: number, after: number) {
    const above = this.toString()
    const breaks = Math.max(this.owed, before)
    this.lines = ''
    this.line = ''
    this.word = ''
    // With nothing above, what its first block asks for is asked of it.
    if (above) this.text = above + '\n'.repeat(breaks) + text
    else {
      this.text = text
      this.before = breaks
    }
    this.owed = after
  }

  toString() {
    return this.text + this.lines + this.line + this.word
  }
}

/** The line breaks before and after each block-level element. */
const BREAKS: Readonly<Record<string, readonly [number, number]>> = {
  ...Object.fromEntries(
    [
      'article',
      'aside',
      'div',
      'footer',
      'form',
      'header',
      'main',
      'nav',
      'section'
    ].map((name) => [name, [1, 1]])
  ),
  // A layout table's cells are columns, not words of one line, so `td` and
  // `th` are here too.
  ...Object.fromEntries(
    [
      'blockquote',
      'h4',
      'h5',
      'h6',
      'hr',
      'ol',
      'p',
      'pre',
      'table',
      'td',
      'th',
      'ul'
    ].map((name) => [name, [2, 2]])
  ),
  h1: [3, 2],
  h2: [3, 2],
  h3: [3, 2]
}

const hasClass = ({ attributes }: Element, name: string) =>
  attributes.class?.split(/\s+/).includes(name)

// The preheader, which inboxes read from the HTML only, and an item's image,
// which its title follows with the same name and link.
const isSkipped = (element: Element) =>
  (element.name === 'div' &&
    element.attributes.style?.includes('display:none')) ||
  (element.name === 'td' && hasClass(element, ITEM_IMAGE_CLASS))

const ROMAN: readonly (readonly [number, string])[] = [
  [1000, 'M'],
  [900, 'CM'],
  [500, 'D'],
  [400, 'CD'],
  [100, 'C'],
  [90, 'XC'],
  [50, 'L'],
  [40, 'XL'],
  [10, 'X'],
  [9, 'IX'],
  [5, 'V'],
  [4, 'IV'],
  [1, 'I']
]

function roman(count: number) {
  let left = count
  let text = ''
  for (const [value, numeral] of ROMAN) {
    text += numeral.repeat(Math.floor(left / value))
    left %= value
  }
  return text
}

function letters(count: number) {
  let left = count
  let text = ''
  while (left > 0) {
    text = String.fromCharCode(65 + ((left - 1) % 26)) + text
    left = Math.floor((left - 1) / 26)
  }
  return text
}

/** An item's number, as a browser writes it: digits past what its type can. */
function marker(count: number, type: string | undefined) {
  if (count < 1) return String(count)
  if (type === 'a') return letters(count).toLowerCase()
  if (type === 'A') return letters(count)
  if (count > 3999) return String(count)
  if (type === 'i') return roman(count).toLowerCase()
  if (type === 'I') return roman(count)
  return String(count)
}

type ListItem = { node: HtmlNode; prefix: string }

function listItems(list: Element): ListItem[] {
  const start = Number.parseInt(list.attributes.start ?? '', 10)
  let count = Number.isSafeInteger(start) ? start : 1
  return list.children.flatMap((node): ListItem[] => {
    if (typeof node === 'string')
      return node.trim() ? [{ node, prefix: '' }] : []
    if (node.name !== 'li') return [{ node, prefix: '' }]
    const prefix =
      list.name === 'ul' ? ' * ' : ` ${marker(count++, list.attributes.type)}. `
    return [{ node, prefix: list.isInItem ? prefix.trimStart() : prefix }]
  })
}

/** Text without the line breaks around it. */
function trimmed(text: string) {
  let start = 0
  let end = text.length
  while (text[start] === '\n') start++
  while (end > start && text[end - 1] === '\n') end--
  return text.slice(start, end)
}

const quoted = (text: string) => setIn(trimmed(text), QUOTE)

const linked = (href: string | undefined) => {
  const target = href?.replace(/^mailto:/, '') ?? ''
  return target.startsWith('#') ? '' : target
}

/** Walks a page's nodes, adding their words to a block. */
class Writer {
  block = new Block(WIDTH, 1, false)
  // What's left to do, last first.
  private readonly steps: (HtmlNode | (() => void))[] = []
  // The words inside the open links, to tell a link that is its own text.
  private links = 0
  private words: string[] = []
  private length = 0

  write(nodes: readonly HtmlNode[]) {
    this.next(nodes)
    for (let step = this.steps.pop(); step !== undefined;) {
      if (typeof step === 'string') this.addText(step)
      else if (typeof step === 'function') step()
      else if (!isSkipped(step)) this.element(step)
      step = this.steps.pop()
    }
    return this.block.toString()
  }

  /** Takes these nodes before anything already left to do. */
  private next(nodes: readonly HtmlNode[]) {
    for (let index = nodes.length - 1; index >= 0; index--) {
      this.steps.push(nodes[index]!)
    }
  }

  private addText(text: string) {
    const words = this.block.addText(text)
    if (this.links === 0) return
    for (const word of words) {
      this.words.push(word)
      this.length += word.length
    }
  }

  private element(element: Element) {
    const { name, attributes, children } = element
    switch (name) {
      case 'a':
        return this.link(element)
      case 'br':
        return this.block.breakLine()
      case 'wbr':
        return this.block.allowBreak()
      case 'img':
        // A linked image's alt text names its link, and with none the link
        // stands alone, so it stays reachable; any other image is left out.
        if (this.links > 0) this.addText(attributes.alt ?? '')
        return
      case 'ul':
      case 'ol':
        return this.list(element)
      case 'blockquote': {
        const inset = this.inset(2)
        return this.within(children, BREAKS[name]!, inset, (text) =>
          inset ? quoted(text) : text
        )
      }
      case 'hr':
        return this.within(['-'.repeat(WIDTH)], BREAKS[name]!)
      default: {
        const breaks = BREAKS[name]
        if (breaks) this.within(children, breaks, 0, undefined, name === 'pre')
        else this.next(children)
      }
    }
  }

  /** How far a list or quote sits in: nowhere once there's no room left. */
  private inset(width: number) {
    return this.block.width > MIN_WIDTH ? width : 0
  }

  /** Writes nodes to a block of their own, then adds it to this one. */
  private within(
    nodes: readonly HtmlNode[],
    [before, after]: readonly [number, number],
    inset = 0,
    finish = (text: string) => text,
    keepsSpaces = false
  ) {
    const outer = this.block
    const inner = new Block(
      Math.max(MIN_WIDTH, outer.width - inset),
      before,
      keepsSpaces || outer.keepsSpaces
    )
    this.block = inner
    this.steps.push(() => {
      this.block = outer
      const text = finish(inner.toString())
      outer.addBlock(text, inner.before, inner.after(after))
    })
    this.next(nodes)
  }

  private link({ attributes, children }: Element) {
    const href = linked(attributes.href)
    const { length } = this
    const first = this.words.length
    this.links++
    this.steps.push(() => {
      this.links--
      const added = this.length - length
      const isItsText =
        added === href.length && this.words.slice(first).join('') === href
      if (this.links === 0) {
        this.words = []
        this.length = 0
      }
      if (href && !isItsText) {
        this.block.addText(added > 0 ? ` [${href}]` : href)
      }
    })
    this.next(children)
  }

  private list(list: Element) {
    const items = listItems(list)
    if (items.length === 0) return
    const outer = this.block
    const inner = new Block(outer.width, 2, outer.keepsSpaces)
    const width = items.reduce(
      (most, { prefix }) => Math.max(most, prefix.length),
      0
    )
    const inset = this.inset(width)
    this.block = inner
    this.steps.push(() => {
      this.block = outer
      const text = inner.toString()
      const after = list.isInItem ? 1 : 2
      if (text) outer.addBlock(text, inner.before, after)
    })
    for (const { node, prefix } of items.reverse()) {
      this.steps.push(() =>
        this.within([node], [1, 1], width, (text) =>
          inset ? setIn(text, prefix.padEnd(inset)) : prefix + text
        )
      )
    }
  }
}

/** A page's words as plain text, for an inbox that shows no HTML. */
export function plainText(html: string) {
  return written(new Writer().write(parsed(html)))
}
