import { isLinkHref } from './basicPreset'
import { columnWidths, isEmailHref, isEmailImageSrc } from './emailAttrs'
import { type EmbedProvider, defaultEmbedProviders } from './embed'
import {
  type DroppedContent,
  absoluteSrc,
  bodyToDoc,
  report
} from './importHtml'
import { mergeTagTokens } from './mergeTagTokens'
import { preheaderOf } from './preheader'
import { CURRENT_VERSION, type EditorValue, migrate } from './value'
import type { EditorVariable } from './variables'

export type EmailSourceFormat = 'html' | 'mjml'

export type ImportEmailOptions = {
  /** The editor's `variables`, whose tokens are read as merge tags. */
  variables?: readonly EditorVariable[]
  embedProviders?: readonly EmbedProvider[]
}

export type ImportedEmail = {
  value: EditorValue
  format: EmailSourceFormat
  /** Content that couldn't come across, in document order. */
  dropped: DroppedContent[]
  /**
   * Formatting the email preset doesn't hold, whose text is kept: style
   * sheets and styled elements, and tables, outermost only.
   */
  restyled: { styles: number; tables: number }
  /** Text written like a merge tag that no variable's token matches, each once. */
  unknownMergeTags: string[]
}

/** Whether `source` is MJML, from its `<mjml>` root, or HTML. */
export function emailSourceFormat(source: string): EmailSourceFormat {
  let i = source.startsWith('\uFEFF') ? 1 : 0
  while (i < source.length) {
    if (/\s/.test(source[i]!)) {
      i += 1
    } else if (source.startsWith('<?', i)) {
      const end = source.indexOf('?>', i + 2)
      if (end < 0) return 'html'
      i = end + 2
    } else if (source.startsWith('<!--', i)) {
      const end = source.indexOf('-->', i + 4)
      if (end < 0) return 'html'
      i = end + 3
    } else {
      break
    }
  }
  return /^<mjml[\s>/]/i.test(source.slice(i, i + 6)) ? 'mjml' : 'html'
}

// What each MJML element carries across, beyond the padding the email's own
// spacing replaces. Anything else is styling.
const MAPPED_ATTRS = new Map<string, readonly string[]>([
  ['mj-button', ['href', 'align', 'target', 'rel', 'title', 'name']],
  [
    'mj-image',
    ['src', 'alt', 'width', 'href', 'target', 'rel', 'title', 'name']
  ],
  ['mj-spacer', ['height']],
  ['mj-navbar-link', ['href', 'target', 'rel']],
  ['mj-social-element', ['href', 'name', 'target', 'rel']]
])
const LAYOUT_ATTR = /^(?:padding|inner-padding|css-class|mj-class)/

const STYLED = '[style], [bgcolor], [background], font'
const HIDDEN = '[hidden], [style*="display:none" i], [style*="display: none" i]'

type Reading = {
  doc: Document
  dropped: DroppedContent[]
  styles: number
  /** The page's colour, behind the card, when the email has a card on it. */
  page?: string
  /** The line inboxes show after the subject, from `mj-preview` or hidden text. */
  preheader?: string
}

const tagOf = (element: Element) => element.localName

// `carried` names what the editor holds another way, such as a page
// section's colour.
function isStyled(element: Element, carried: readonly string[] = []) {
  const mapped = MAPPED_ATTRS.get(tagOf(element)) ?? []
  return [...element.attributes].some(
    ({ name, value }) =>
      !mapped.includes(name) &&
      !carried.includes(name) &&
      !LAYOUT_ATTR.test(name) &&
      !(tagOf(element) === 'mj-button' && name === 'width' && value === '100%')
  )
}

function created(
  { doc }: Reading,
  tag: string,
  attrs: Record<string, string | undefined> = {},
  children: (Node | string)[] = []
) {
  const element = doc.createElement(tag)
  for (const [name, value] of Object.entries(attrs)) {
    if (value !== undefined) element.setAttribute(name, value)
  }
  element.append(...children)
  return element
}

const elementsOf = (element: Element, ...tags: string[]) =>
  [...element.children].filter((child) => tags.includes(tagOf(child)))

// An element the editor has no block for is read as nested blocks, so each
// part's text stays on a line of its own.
function asBlocks(reading: Reading, element: Element): HTMLElement {
  return created(
    reading,
    'div',
    {},
    [...element.childNodes].map((child) =>
      child instanceof Element && tagOf(child).startsWith('mj-')
        ? asBlocks(reading, child)
        : child
    )
  )
}

function linkLine(reading: Reading, links: Element[]) {
  const line = created(reading, 'p')
  links.forEach((link, index) => {
    if (index > 0) line.append(' · ')
    const label = link.textContent?.trim() || link.getAttribute('name') || ''
    line.append(
      created(reading, 'a', { href: link.getAttribute('href') ?? undefined }, [
        label
      ])
    )
  })
  return line
}

function image(reading: Reading, element: Element): Node[] {
  const src = absoluteSrc(element)
  if (!isEmailImageSrc(src)) {
    reading.dropped.push(report('image', src))
    return []
  }
  const align = element.getAttribute('align')
  const width = /^(\d+)(?:px)?$/.exec(element.getAttribute('width') ?? '')?.[1]
  const img = created(reading, 'img', {
    src,
    alt: element.getAttribute('alt') ?? '',
    width,
    'data-align': align === 'left' || align === 'right' ? align : undefined
  })
  // Linked as HTML links an image, so a link variable's token reads alike.
  const href = element.getAttribute('href')
  return [href ? created(reading, 'a', { href }, [img]) : img]
}

function button(reading: Reading, element: Element) {
  const align = element.getAttribute('align')
  return created(
    reading,
    'a',
    {
      'data-type': 'button',
      href: element.getAttribute('href') ?? undefined,
      'data-align': align === 'center' || align === 'right' ? align : undefined,
      'data-full-width':
        element.getAttribute('width') === '100%' ? '' : undefined
    },
    [...element.childNodes]
  )
}

// 14px or less, the size a small paragraph sends at. Only pixels, as MJML
// writes them.
function isSmallText(fontSize: string | null) {
  const pixels = /^(\d+(?:\.\d+)?)px$/.exec(fontSize?.trim() ?? '')
  return pixels !== null && Number(pixels[1]) <= 14
}

const TEXT_BLOCK =
  'p, div, h1, h2, h3, h4, h5, h6, ul, ol, table, blockquote, hr, center, mj-raw'

// Text written straight into an `mj-text` is a paragraph of its own between
// its blocks, so its alignment and size have a paragraph to mark.
function inlineAsParagraphs(reading: Reading, element: Element) {
  let line: HTMLElement | null = null
  for (const node of [...element.childNodes]) {
    if (node instanceof Element && node.matches(TEXT_BLOCK)) {
      line = null
    } else if (line) {
      line.append(node)
    } else if (node instanceof Element || node.textContent?.trim()) {
      line = created(reading, 'p')
      node.replaceWith(line)
      line.append(node)
    }
  }
}

function contentNodes(reading: Reading, element: Element): Node[] {
  if (isStyled(element)) reading.styles += 1
  switch (tagOf(element)) {
    case 'mj-text': {
      // A centred `mj-text` centres each heading and paragraph in it, and a
      // small one sets its paragraphs small.
      const centred = element.getAttribute('align') === 'center'
      const small = isSmallText(element.getAttribute('font-size'))
      if (centred || small) inlineAsParagraphs(reading, element)
      for (const child of element.children) {
        const isParagraph = /^p$/i.test(child.tagName)
        if (centred && (isParagraph || /^h[1-6]$/i.test(child.tagName))) {
          child.setAttribute('data-align', 'center')
        }
        if (small && isParagraph) child.setAttribute('data-size', 'small')
      }
      return [created(reading, 'div', {}, [...element.childNodes])]
    }
    case 'mj-raw':
    case 'mj-table':
      return [created(reading, 'div', {}, [...element.childNodes])]
    case 'mj-button':
      return [button(reading, element)]
    case 'mj-image':
      return image(reading, element)
    case 'mj-spacer': {
      const height = /^(\d+)(?:px)?$/.exec(element.getAttribute('height') ?? '')
      return [
        created(reading, 'div', {
          'data-type': 'spacer',
          'data-height': height?.[1]
        })
      ]
    }
    case 'mj-divider':
      return [created(reading, 'hr')]
    case 'mj-navbar':
      return [linkLine(reading, elementsOf(element, 'mj-navbar-link'))]
    case 'mj-social':
      return [linkLine(reading, elementsOf(element, 'mj-social-element'))]
    case 'mj-column':
      return [...element.children].flatMap((child) =>
        contentNodes(reading, child)
      )
    case 'mj-section':
      return sectionNodes(reading, element)
    default:
      reading.dropped.push({ kind: 'element', tag: tagOf(element) })
      return [asBlocks(reading, element)]
  }
}

// The layout whose shares the columns' widths match, if any but equal.
function wideColumn(widths: number[]) {
  if (widths.some(Number.isNaN)) return undefined
  return (['wide-left', 'wide-right'] as const).find((layout) =>
    columnWidths(widths.length, { layout }).every(
      (share, index) => Math.abs(share - widths[index]!) < 0.5
    )
  )
}

// One column is a run of blocks, as the renderer writes them; two or more
// sit side by side.
function sectionNodes(reading: Reading, section: Element): Node[] {
  const columns = elementsOf(section, 'mj-column', 'mj-group').flatMap(
    (child) =>
      tagOf(child) === 'mj-group' ? elementsOf(child, 'mj-column') : [child]
  )
  const contents = columns.map((column) => {
    if (isStyled(column)) reading.styles += 1
    return [...column.children].flatMap((child) => contentNodes(reading, child))
  })
  if (contents.length === 1) return contents[0]!
  // `renderEmail` writes a reversed stack last first, laid out right to left.
  const reversed = section.getAttribute('direction') === 'rtl'
  const widths = columns.map((column) =>
    parseFloat(column.getAttribute('width') ?? '')
  )
  if (reversed) {
    contents.reverse()
    widths.reverse()
  }
  return [
    created(
      reading,
      'div',
      {
        'data-type': 'columns',
        'data-layout': wideColumn(widths),
        'data-stack': reversed ? 'reverse' : undefined
      },
      contents.map((content) =>
        created(reading, 'div', { 'data-type': 'column' }, content)
      )
    )
  ]
}

// The page's room above and below the card, as `renderEmail` writes it: a row
// of its own, unfilled, holding one 24px spacer.
function isPageSpace(row: Element) {
  return !row.hasAttribute('background-color') && isSpacerRow(row, '24px')
}

// A rounded end of the card, as `renderEmail` writes it above and below each
// stretch of the card: a row with corners, holding one spacer. It's 6px tall
// beside a filled band, and in every email written before the card had room.
const CARD_ENDS = ['6px', '24px']
const isCardEnd = (row: Element) =>
  row.hasAttribute('border-radius') && isSpacerRow(row, ...CARD_ENDS)

function isSpacerRow(row: Element, ...heights: string[]) {
  if (tagOf(row) !== 'mj-section') return false
  const blocks = elementsOf(row, 'mj-column').flatMap((column) => [
    ...column.children
  ])
  return (
    blocks.length === 1 &&
    tagOf(blocks[0]!) === 'mj-spacer' &&
    heights.includes(blocks[0]!.getAttribute('height') ?? '')
  )
}

const section = (reading: Reading, children: Node[], look?: 'page') =>
  created(
    reading,
    'div',
    { 'data-type': 'section', 'data-look': look },
    children
  )

// A colour as the browser writes it, so `#F5FAFE` and `rgb(245, 250, 254)`
// compare equal. A fill that doesn't show is none.
function colourOf(doc: Document, value: string | null | undefined) {
  if (!value?.trim()) return undefined
  const style = doc.createElement('div').style
  style.background = value
  const colour = style.backgroundColor
  return /^(?:|transparent|initial|rgba\(.*,\s*0\))$/.test(colour)
    ? undefined
    : colour
}

const rowFill = (row: Element) =>
  colourOf(row.ownerDocument, row.getAttribute('background-color'))

// A row of content in a fill other than the page's, or a wrapper holding one,
// is the card.
function holdsCard(row: Element, page: string | undefined) {
  const isCard = (element: Element) => {
    const fill = rowFill(element)
    const isEnd = isCardEnd(element) || isSpacerRow(element, '6px')
    return fill !== undefined && fill !== page && !isEnd
  }
  return isCard(row) || elementsOf(row, 'mj-section').some(isCard)
}

// A row on the body's colour sits off the card only when there's a card.
function pageOf(body: Element, rows: Element[]) {
  const page = rowFill(body)
  if (!page || !rows.some((row) => holdsCard(row, page))) return undefined
  return isMostlyCard(rowsOnPage(rows, page), rows) ? page : undefined
}

// A wrapper in the page's colour round the card is a band of the page, so
// its sections are rows of the email, and an unfilled one is on the page.
const isPageBand = (row: Element, page: string) =>
  tagOf(row) === 'mj-wrapper' && rowFill(row) === page && holdsCard(row, page)

const rowsOnPage = (rows: Element[], page: string): Element[] =>
  rows.flatMap((row) =>
    isPageBand(row, page)
      ? rowsOnPage(elementsOf(row, 'mj-section'), page).concat(
          elementsOf(row, 'mj-section').filter((child) => !rowFill(child))
        )
      : rowFill(row) === page
        ? [row]
        : []
  )

const LINE_BLOCK =
  'p, h1, h2, h3, h4, h5, h6, li, td, th, div, center, mj-text, mj-button'
const IMAGE = 'img, mj-image'

// Lines of text and images, each one block whatever its length, so a card
// of images weighs against a long legal line.
function blockCount(elements: Element[]) {
  const shows = (element: Element) => !!element.textContent?.trim()
  const isLine = (element: Element) =>
    element.matches(LINE_BLOCK) &&
    shows(element) &&
    ![...element.querySelectorAll(LINE_BLOCK)].some(shows)
  return elements.reduce(
    (sum, element) =>
      sum +
      [element, ...element.querySelectorAll('*')].filter(
        (inner) =>
          !inner.closest(`${HIDDEN}, style, script`) &&
          (inner.matches(IMAGE) || isLine(inner))
      ).length,
    0
  )
}

// The card holds most of an email, and the page a logo or a footer. More
// than half its blocks in the page's colour make the other fill a box on
// it, such as a callout.
const isMostlyCard = (onPage: Element[], all: Element[]) =>
  blockCount(onPage) * 2 <= blockCount(all)

// `fill` is the colour an unfilled row shows, its band's.
function bodyNodes(reading: Reading, element: Element, fill?: string): Node[] {
  const { page } = reading
  // A row in the page's colour that holds the card is a band of the page.
  const onPage = page !== undefined && (rowFill(element) ?? fill) === page
  const carried = onPage ? ['background-color'] : []
  if (page !== undefined && isPageBand(element, page)) {
    if (isStyled(element, ['background-color'])) reading.styles += 1
    return [...element.children].flatMap((child) =>
      tagOf(child) === 'mj-section'
        ? bodyNodes(reading, child, page)
        : contentNodes(reading, child)
    )
  }
  switch (tagOf(element)) {
    case 'mj-section': {
      if (isStyled(element, carried)) reading.styles += 1
      const nodes = sectionNodes(reading, element)
      return onPage ? [section(reading, nodes, 'page')] : nodes
    }
    case 'mj-wrapper':
      if (isStyled(element, carried)) reading.styles += 1
      return [
        section(
          reading,
          [...element.children].flatMap((child) =>
            tagOf(child) === 'mj-section'
              ? sectionNodes(reading, child)
              : contentNodes(reading, child)
          ),
          onPage ? 'page' : undefined
        )
      ]
    case 'mj-hero': {
      if (isStyled(element)) reading.styles += 1
      return [
        section(
          reading,
          [...element.children].flatMap((child) => contentNodes(reading, child))
        )
      ]
    }
    default:
      return contentNodes(reading, element)
  }
}

// MJML is read with the HTML parser, as `mj-text` holds HTML that isn't XML,
// so a self-closed element is closed and a table's rows get their table.
function asHtml(mjml: string) {
  const open = /<mj-[\w-]+/gi
  let out = ''
  let last = 0
  for (let match: RegExpExecArray | null; (match = open.exec(mjml));) {
    const start = match.index
    const tag = match[0].slice(1)
    const afterName = start + match[0].length
    const next = mjml[afterName]
    if (next !== '>' && next !== '/' && !(next && /\s/.test(next))) continue
    let j = afterName
    let closed = false
    // A quote opens a value only straight after `=`, and only if it closes.
    let atValue = false
    while (j < mjml.length) {
      const ch = mjml[j]!
      const endQuote =
        atValue && (ch === '"' || ch === "'") ? mjml.indexOf(ch, j + 1) : -1
      if (endQuote >= 0) {
        j = endQuote + 1
        atValue = false
        continue
      }
      if (ch === '>') {
        closed = true
        break
      }
      if (ch === '=') atValue = true
      else if (!/\s/.test(ch)) atValue = false
      j += 1
    }
    if (!closed) break
    const isTable = tag.toLowerCase() === 'mj-table'
    if (j > afterName && mjml[j - 1] === '/') {
      const attrs = mjml.slice(afterName, j - 1).trimEnd()
      out += mjml.slice(last, start)
      out += isTable
        ? `<${tag}${attrs}><table></${tag}>`
        : `<${tag}${attrs}></${tag}>`
      last = j + 1
    } else if (isTable) {
      out += `${mjml.slice(last, j + 1)}<table>`
      last = j + 1
    }
    open.lastIndex = j + 1
  }
  return `${out}${mjml.slice(last)}`.replace(
    /<\/mj-table>/gi,
    '</table></mj-table>'
  )
}

function readMjml(source: string): Reading & { container: HTMLElement } {
  const doc = new DOMParser().parseFromString(asHtml(source), 'text/html')
  const reading: Reading = { doc, dropped: [], styles: 0 }
  const root = doc.querySelector('mjml') ?? doc.body
  const head = elementsOf(root, 'mj-head')[0]
  if (head) {
    for (const element of head.querySelectorAll('mj-preview')) {
      const text = preheaderOf(element.textContent)
      if (!text) continue
      if (reading.preheader) reading.dropped.push({ kind: 'hidden' })
      else reading.preheader = text
    }
    reading.styles += head.querySelectorAll('mj-style').length
  }
  const body = elementsOf(root, 'mj-body')[0] ?? root
  const rows = [...body.children].filter((child) => tagOf(child) !== 'mj-head')
  // `renderEmail` writes the page's room at both ends, so a spacer row at
  // only one is the source's own, and its card's ends are only in its email.
  const framed =
    rows.length >= 2 && isPageSpace(rows[0]!) && isPageSpace(rows.at(-1)!)
  const content = framed
    ? rows.slice(1, -1).filter((row) => !isCardEnd(row))
    : rows
  if (body !== root) reading.page = pageOf(body, content)
  const container = created(
    reading,
    'div',
    {},
    content.flatMap((child) => bodyNodes(reading, child))
  )
  for (const sheet of container.querySelectorAll('style')) {
    reading.styles += 1
    sheet.remove()
  }
  return { ...reading, container }
}

function readHtml(source: string): Reading & { container: HTMLElement } {
  const doc = new DOMParser().parseFromString(source, 'text/html')
  const sheets = doc.querySelectorAll('style')
  readSheets(doc, sheets)
  const reading: Reading = { doc, dropped: [], styles: sheets.length }
  sheets.forEach((sheet) => sheet.remove())
  return { ...reading, container: doc.body }
}

function shownTextBefore(container: HTMLElement, hidden: Element) {
  const walker = container.ownerDocument.createTreeWalker(
    container,
    NodeFilter.SHOW_TEXT
  )
  while (walker.nextNode()) {
    const node = walker.currentNode
    if (hidden.contains(node)) return false
    const before =
      node.compareDocumentPosition(hidden) & Node.DOCUMENT_POSITION_FOLLOWING
    if (!before) return false
    if (node.textContent?.trim() && !node.parentElement?.closest(HIDDEN)) {
      return true
    }
  }
  return false
}

function outermost(container: HTMLElement, selector: string) {
  return [...container.querySelectorAll(selector)].filter(
    (element) => !element.parentElement?.closest(selector)
  )
}

// A heading is bold and a link underlined already, so the styles a renderer
// writes to say so aren't read as marks.
function withoutOwnLook(container: HTMLElement) {
  for (const element of container.querySelectorAll<HTMLElement>(
    'h1, h2, h3, h4, h5, h6'
  )) {
    element.style.removeProperty('font-weight')
  }
  for (const link of container.querySelectorAll<HTMLElement>('a')) {
    link.style.removeProperty('text-decoration')
  }
}

// A layout row of two to four cells that share the email's width, as a
// template's columns are. Pixel widths are a fixed design, not columns.
function cellWidth(cell: Element) {
  const written =
    cell.getAttribute('width') ??
    /(?:^|;)\s*width\s*:\s*([^;]+)/i.exec(cell.getAttribute('style') ?? '')?.[1]
  const percent = /^\s*(\d+(?:\.\d+)?)%\s*$/.exec(written ?? '')?.[1]
  return percent === undefined ? undefined : Number(percent)
}

// A gutter cell spaces columns apart and holds nothing to keep.
const isGutter = (cell: Element) =>
  !cell.textContent?.trim() && !cell.querySelector('img')

// A layout cell holds blocks; a data table's cell holds a value. A page
// section put in a cell makes no column of it.
const CELL_BLOCKS =
  'p, div:not([data-type="section"]), h1, h2, h3, h4, h5, h6, ul, ol, img, table, a'

function layoutCells(row: Element) {
  const allCells = [...row.children].filter((child) =>
    ['td', 'th'].includes(tagOf(child))
  )
  const widths = allCells.map(cellWidth)
  if (widths.some((width) => width === undefined)) return null
  const total = widths.reduce<number>((sum, width) => sum + width!, 0)
  if (Math.abs(total - 100) > 1) return null
  const cells = allCells.filter((cell) => !isGutter(cell))
  if (cells.length < 2 || cells.length > 4) return null
  if (cells.some((cell) => !cell.querySelector(CELL_BLOCKS))) return null
  return cells
}

// A header row, or rows of cells with no image or heading, are data, such as
// a receipt's lines, not a layout.
function isDataTable(table: HTMLTableElement) {
  const rows = [...table.rows]
  if (rows.some((row) => [...row.cells].some((cell) => tagOf(cell) === 'th'))) {
    return true
  }
  const laidOut = rows.filter((row) => layoutCells(row))
  return (
    laidOut.length > 1 && !table.querySelector('img, h1, h2, h3, h4, h5, h6')
  )
}

function columnsFrom(cells: Element[]) {
  const doc = cells[0]!.ownerDocument
  const columns = doc.createElement('div')
  columns.dataset.type = 'columns'
  for (const cell of cells) {
    const column = doc.createElement('div')
    column.dataset.type = 'column'
    column.append(...cell.childNodes)
    columns.append(column)
  }
  return columns
}

// Outer rows first, so a row nested in a column gives way to its text.
function layoutColumns(container: HTMLElement) {
  for (const row of container.querySelectorAll('tr')) {
    if (!row.isConnected || row.closest('[data-type="column"]')) continue
    const cells = layoutCells(row)
    const table = row.closest('table')
    if (!cells || !table || isDataTable(table)) continue
    row.replaceWith(columnsFrom(cells))
    // A table left with only columns is no table.
    if (table.rows.length === 0) {
      table.replaceWith(
        ...table.querySelectorAll(
          ':scope > [data-type="columns"], :scope > tbody > [data-type="columns"]'
        )
      )
    }
  }
}

// An element's fill, from `bgcolor` or its style.
function fillOf(element: Element) {
  const style = element.ownerDocument.createElement('div').style
  style.cssText = styleOf(element)
  return (
    colourOf(element.ownerDocument, element.getAttribute('bgcolor')) ??
    colourOf(element.ownerDocument, style.background || style.backgroundColor)
  )
}

// Only the colour: a background image is styling the editor doesn't hold.
function withoutFill(element: Element) {
  element.removeAttribute('bgcolor')
  if (!(element instanceof HTMLElement)) return
  const { style } = element
  if (/^(?:|none|initial)$/.test(style.backgroundImage)) {
    style.removeProperty('background')
  }
  style.removeProperty('background-color')
  if (!style.length) element.removeAttribute('style')
}

// A row `layoutColumns` makes columns.
function isColumnsRow(row: Element) {
  const table = row.closest('table')
  return !!table && !!layoutCells(row) && !isDataTable(table)
}

// A cell `layoutColumns` makes a column, or anything in one, as a column
// holds no section.
function inColumn(element: Element) {
  for (
    let cell = element.closest('td, th');
    cell;
    cell = cell.parentElement?.closest('td, th') ?? null
  ) {
    const row = cell.parentElement
    if (row && layoutCells(row)?.includes(cell) && isColumnsRow(row)) {
      return true
    }
  }
  return false
}

// A data table's lines stay together, so only the table can be a section.
function inDataTable(element: Element) {
  const table = element.matches('tr, td, th') ? element.closest('table') : null
  return !!table && isDataTable(table)
}

const CARD_BLOCKS = 'p, h1, h2, h3, h4, h5, h6, ul, ol, img, table'

const contentCells = (row: Element) =>
  elementsOf(row, 'td', 'th').filter((cell) => !isGutter(cell))

// The page is the body's fill, or the fill of a table round the whole email.
// What sits in a fill of its own matching it is off the card, as long as
// there's a card: blocks in another fill. Its fill is the section's look now.
function pageSections(container: HTMLElement) {
  const words = (element: Element) => element.textContent?.trim() ?? ''
  const holdsAll = (element: Element) =>
    words(element) === words(container) &&
    element.querySelectorAll('img').length ===
      container.querySelectorAll('img').length
  const outer = outermost(container, 'table')
  const page =
    fillOf(container) ??
    (outer.length === 1 && holdsAll(outer[0]!) ? fillOf(outer[0]!) : undefined)
  if (!page) return
  // A row takes the fill of the table body round it, as a cell takes none.
  const groupOf = (element: Element) =>
    element.matches('tr') &&
    element.parentElement?.matches('tbody, thead, tfoot')
      ? element.parentElement
      : undefined
  const filled = [...container.querySelectorAll('*')].map((element) => {
    const group = groupOf(element)
    return {
      element,
      fill: fillOf(element) ?? (group ? fillOf(group) : undefined)
    }
  })
  const cards = filled
    .filter(
      ({ element, fill }) =>
        fill !== undefined &&
        fill !== page &&
        element.querySelector(CARD_BLOCKS)
    )
    .map(({ element }) => element)
  if (!cards.length) return
  const fills = new Map(filled.map(({ element, fill }) => [element, fill]))
  // On the card, a box in the page's colour is the card's.
  const onCard = (element: Element) => {
    for (
      let parent = element.parentElement;
      parent && parent !== container;
      parent = parent.parentElement
    ) {
      const fill = fills.get(parent)
      if (fill !== undefined && fill !== page) return true
    }
    return false
  }
  const onPage = filled
    .filter(
      ({ element, fill }) =>
        fill === page &&
        !element.matches('tbody, thead, tfoot') &&
        (!element.matches('tr') || !isColumnsRow(element)) &&
        !inDataTable(element) &&
        !holdsAll(element) &&
        !cards.some((card) => element.contains(card)) &&
        !onCard(element) &&
        !inColumn(element)
    )
    .map(({ element }) => element)
  const outermostOnPage = onPage.filter(
    (element) =>
      !onPage.some((other) => other !== element && other.contains(element))
  )
  if (!isMostlyCard(outermostOnPage, [container])) return
  onPage.forEach((element) => {
    withoutFill(element)
    const group = groupOf(element)
    if (group && fillOf(group) === page) withoutFill(group)
  })
  for (const element of outermostOnPage) {
    if (!words(element) && !element.querySelector('img')) continue
    // A cell keeps its place in its table, as the column and data-table
    // checks read a table's rows, and a row is read through its cells.
    const parts = element.matches('tr') ? contentCells(element) : [element]
    for (const part of parts) {
      const section = element.ownerDocument.createElement('div')
      section.dataset.type = 'section'
      section.dataset.look = 'page'
      if (part.matches('td, th')) {
        section.append(...part.childNodes)
        part.append(section)
      } else {
        part.replaceWith(section)
        section.append(part)
      }
    }
  }
}

const LINE = 'p, div, td, th, li, center, h1, h2, h3, h4, h5, h6'
const PADDED = /(?:^|;)\s*padding(?:-[a-z]+)?\s*:\s*[^;]*[1-9]/i
const INLINE_BLOCK = /(?:^|;)\s*display\s*:\s*inline-block/i
// A fill that shows, and a border on every side, as a button has; a
// transparent fill or one side's rule is a nav link's.
const FILLED =
  /(?:^|;)\s*background(?:-color)?\s*:\s*(?!\s*(?:transparent|none|inherit|initial|unset)\s*(?:;|$))/i
const BORDERED = /(?:^|;)\s*border(?:-width)?\s*:\s*[^;]*[1-9]/i

// Each element's declarations from the source's style sheets, in order.
// Read once per import, before the sheets go.
const sheetStyles = new WeakMap<Element, string>()

// The sheets' declarations, then the element's own, which win, as the
// browser resolves them.
function styleOf(element: Element) {
  const own = element.getAttribute('style') ?? ''
  const sheet = sheetStyles.get(element)
  if (!sheet) return own
  const merged = element.ownerDocument.createElement('div').style
  merged.cssText = `${sheet};${own}`
  return merged.cssText
}

// The browser's own parser, so comments, `<!--`, and strings read as they
// do in a mail client. Only top-level rules count, as a media query's rules
// hold for some clients only.
function readSheets(doc: Document, sheets: Iterable<Element>) {
  for (const sheet of sheets) {
    const parsed = new CSSStyleSheet()
    parsed.replaceSync(sheet.textContent ?? '')
    for (const rule of parsed.cssRules) {
      if (!(rule instanceof CSSStyleRule)) continue
      let matched: NodeListOf<Element>
      try {
        matched = doc.querySelectorAll(rule.selectorText)
      } catch {
        continue
      }
      for (const element of matched) {
        sheetStyles.set(
          element,
          `${sheetStyles.get(element) ?? ''};${rule.style.cssText}`
        )
      }
    }
  }
}

const BLOCK_SIBLING =
  'p, div, table, ul, ol, h1, h2, h3, h4, h5, h6, hr, br, center'

// Beside only blocks, breaks, and spaces, a link is a line of its own.
const isAloneAmongBlocks = (link: Element) =>
  [...(link.parentElement?.childNodes ?? [])].every(
    (node) =>
      node === link ||
      (node.nodeType === Node.TEXT_NODE && !node.textContent?.trim()) ||
      (node instanceof Element && node.matches(BLOCK_SIBLING))
  )

// The link is the line's only text, so it reads as a button, not a word.
function lineHolding(link: Element) {
  const line = link.parentElement?.closest(LINE)
  if (!line) return null
  const words = (element: Element) => element.textContent?.trim() ?? ''
  // A linked image or layout is no button's label.
  if (!words(link) || link.querySelector('img, table')) return null
  if (words(line) !== words(link)) {
    return link.parentElement === line && isAloneAmongBlocks(link) ? link : null
  }
  const others = [...line.querySelectorAll('img, a, table')].filter(
    (element) => element !== link && !link.contains(element)
  )
  return words(line) === words(link) && others.length === 0 ? line : null
}

const isFilled = (element: Element) =>
  element.hasAttribute('bgcolor') ||
  FILLED.test(styleOf(element)) ||
  BORDERED.test(styleOf(element))

// A table of one cell, as a bulletproof button is, and narrower than the
// email, unlike a footer bar.
function isButtonTable(table: Element | null) {
  return (
    table !== null &&
    table.querySelectorAll('td, th').length === 1 &&
    table.getAttribute('width') !== '100%' &&
    !/(?:^|;)\s*width\s*:\s*100%/i.test(styleOf(table))
  )
}

// A filled, padded shape: the link's own, or a bulletproof button's cell.
// Padding alone is a nav link or a footer's.
function buttonShape(link: Element, line: Element): Element | null {
  const style = styleOf(link)
  if ((PADDED.test(style) || INLINE_BLOCK.test(style)) && isFilled(link)) {
    return link
  }
  const isCell = ['td', 'th'].includes(tagOf(line))
  return isCell &&
    isFilled(line) &&
    PADDED.test(styleOf(line)) &&
    isButtonTable(line.closest('table'))
    ? line
    : null
}

function alignmentOf(line: Element) {
  for (
    let element: Element | null = line;
    element && !element.matches('[data-type="column"], body');
    element = element.parentElement
  ) {
    const align =
      element.getAttribute('align') ??
      /(?:^|;)\s*text-align\s*:\s*(\w+)/i.exec(styleOf(element))?.[1]
    if (align === 'center' || align === 'right') return align
    if (align === 'left') return undefined
    // A button's own table sits in the cell that places it.
    if (tagOf(element) === 'table' && !isButtonTable(element)) return undefined
  }
  return undefined
}

function htmlButtons(container: HTMLElement) {
  for (const link of container.querySelectorAll('a')) {
    const href = link.getAttribute('href')
    const variable = link.getAttribute('data-variable')
    if (!variable && !isEmailHref(href)) continue
    const line = lineHolding(link)
    const shape = line && buttonShape(link, line)
    if (!line || !shape) continue
    const button = link.ownerDocument.createElement('a')
    button.dataset.type = 'button'
    if (variable) button.dataset.variable = variable
    else button.setAttribute('href', href!)
    // A bulletproof cell's own alignment centres its label, not the button.
    const align = alignmentOf(shape === link ? line : line.closest('table')!)
    if (align) button.dataset.align = align
    button.append(...link.childNodes)
    // A cell, column, or section keeps its place in the layout.
    if (line.matches('td, th, [data-type="column"], [data-type="section"]'))
      line.replaceChildren(button)
    else line.replaceWith(button)
  }
}

function readTokens(
  container: HTMLElement,
  variables: readonly EditorVariable[]
) {
  const { pattern, read } = mergeTagTokens(variables)
  const unknown = new Set<string>()
  for (const link of container.querySelectorAll('a[href]')) {
    const token = read(link.getAttribute('href')!.trim())
    if (token?.variable.kind !== 'url') continue
    link.removeAttribute('href')
    link.setAttribute('data-variable', token.variable.key)
  }
  const walker = container.ownerDocument.createTreeWalker(
    container,
    NodeFilter.SHOW_TEXT
  )
  const texts: Text[] = []
  while (walker.nextNode()) texts.push(walker.currentNode as Text)
  for (const node of texts) {
    const parts: (string | Node)[] = []
    let last = 0
    for (const match of node.data.matchAll(pattern)) {
      const token = read(match[0])
      if (!token) unknown.add(match[0])
      if (!token || token.variable.kind === 'url') continue
      parts.push(node.data.slice(last, match.index))
      const tag = node.ownerDocument.createElement('span')
      tag.dataset.type = 'variable'
      tag.dataset.key = token.variable.key
      if (token.fallback) tag.dataset.fallback = token.fallback
      parts.push(tag)
      last = match.index + match[0].length
    }
    if (last === 0) continue
    node.replaceWith(...parts, node.data.slice(last))
  }
  return [...unknown]
}

// An image can't hold the link mark, so the link around it becomes its own,
// as an MJML image's `href` does.
function linkedImages(container: HTMLElement, dropped: DroppedContent[]) {
  for (const image of container.querySelectorAll('a img')) {
    const link = image.closest('a')!
    const variable = link.getAttribute('data-variable')
    // Trimmed, as a browser reads an href.
    const href = link.getAttribute('href')?.trim() ?? null
    if (!variable && href === null) continue
    if (!isEmailImageSrc(absoluteSrc(image))) continue
    if (variable) image.setAttribute('data-variable', variable)
    else if (isEmailHref(href)) image.setAttribute('data-href', href)
    else dropped.push(report('link', href))
  }
}

/**
 * Reads an email's source, MJML or HTML, as a whole page or part of one, into
 * an email preset value, through `migrate`. MJML sections, columns, buttons,
 * images, spacers and dividers become the editor's own, and `mj-text` is read
 * as HTML. In HTML, a filled or bordered link alone on its line, padded or
 * inline-block, or in a padded one-cell table, is a button; a row of two to
 * four cells of blocks whose widths share 100% is columns; and any other
 * layout table gives way to its text and images. A link around an image
 * becomes the image's link. When the email is a card on a page colour (the
 * `mj-body`'s, or HTML's body or outer table's) and the card holds at least
 * half its lines and images, a row filled with the page colour becomes a
 * section with the `page` look, as `renderEmail` writes one, unless it's on
 * the card or a column or holds the card.
 * A centred or small `mj-text` centres or sets small its paragraphs,
 * text written straight into it included.
 * Hidden text before any the email shows, or `mj-preview`, becomes the
 * preheader, and any other hidden text is dropped. Each token of a `variables`
 * entry becomes a merge tag, or a link variable as a link's or button's
 * whole href, and a Liquid `default` becomes its fallback.
 *
 * Reports what it drops in `dropped`, the formatting it can't hold in
 * `restyled`, and tokens it doesn't know in `unknownMergeTags`, so an app can
 * tell the author before the import replaces anything.
 *
 * Needs a browser's `DOMParser`; MJML is read without the `mjml` package.
 */
export function importEmail(
  source: string,
  {
    variables = [],
    embedProviders = defaultEmbedProviders
  }: ImportEmailOptions = {}
): ImportedEmail {
  if (typeof DOMParser === 'undefined') {
    throw new Error('importEmail needs a browser’s DOMParser.')
  }
  const format = emailSourceFormat(source)
  const reading = format === 'mjml' ? readMjml(source) : readHtml(source)
  const { container, dropped } = reading
  // Never shown, so their text holds no merge tags to report.
  container
    .querySelectorAll('script, noscript, template')
    .forEach((element) => element.remove())
  // A sender's preheader is hidden text before any the email shows.
  for (const hidden of outermost(container, HIDDEN)) {
    const text = preheaderOf(hidden.textContent)
    const first = !reading.preheader && !shownTextBefore(container, hidden)
    if (text && first) reading.preheader = text
    else if (text) dropped.push({ kind: 'hidden' })
    hidden.remove()
  }
  if (format === 'html') {
    pageSections(container)
    layoutColumns(container)
  }
  const styled = container.matches(STYLED) ? 1 : 0
  const styles =
    reading.styles + styled + container.querySelectorAll(STYLED).length
  const tables = outermost(container, 'table').length
  withoutOwnLook(container)
  const unknownMergeTags = readTokens(container, variables)
  linkedImages(container, dropped)
  if (format === 'html') htmlButtons(container)
  // A button holds only an address a mail client opens, so any other is a
  // link on a line of its own, not run into the text beside it.
  for (const button of container.querySelectorAll('a[data-type="button"]')) {
    if (button.hasAttribute('data-variable')) continue
    if (isEmailHref(button.getAttribute('href'))) continue
    dropped.push({ kind: 'element', tag: 'mj-button' })
    button.removeAttribute('data-type')
    const line = container.ownerDocument.createElement('p')
    button.replaceWith(line)
    line.append(button)
  }
  // A link round an image is reported already, as a link on an image.
  for (const link of container.querySelectorAll('a[href]')) {
    const href = link.getAttribute('href')!
    if (isLinkHref(href) || link.querySelector('img')) continue
    dropped.push(report('unsafe-link', href))
  }
  const read = bodyToDoc(container, 'email', embedProviders)
  const doc = reading.preheader
    ? { ...read.doc, attrs: { preheader: reading.preheader } }
    : read.doc
  const value = migrate(
    { version: CURRENT_VERSION, preset: 'email', doc },
    'email'
  )
  return {
    value,
    format,
    dropped: [...dropped, ...read.dropped],
    restyled: { styles, tables },
    unknownMergeTags
  }
}
