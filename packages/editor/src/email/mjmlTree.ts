import type { JSONContent } from '@tiptap/core'

import {
  EMAIL_WIDTH,
  type SectionLook,
  buttonLook,
  columnWidths,
  columnsLook,
  imageLook,
  sectionLook,
  textAlign,
  textSize
} from '../schema/emailAttrs'
import { headingLevel } from '../schema/headings'
import { preheaderOf } from '../schema/preheader'
import type { ShowWhen } from '../schema/showWhen'
import {
  type CheckedLayout,
  ITEM_IMAGE_CLASS,
  type LayoutItem,
  listRows,
  titleHtml
} from './blockLayouts'
import type { ResolvedBlock, ResolvedBlocks } from './blocks'
import type { ShowsWhen } from './conditions'
import { type Filled, untokenedText } from './mergeTags'
import { STRONG_BUTTON_CLASS } from './strongButton'
import {
  type TextContext,
  emailHref,
  escapeHtml,
  inlineHtml,
  textBlockHtml
} from './textHtml'
import type { EmailTheme } from './theme'

/** A node of MJML's JSON tree, which it reads in place of its XML. */
export type MjmlNode = {
  tagName: string
  attributes: Record<string, string>
  children?: MjmlNode[]
  /** Raw HTML, so it's escaped before it gets here. */
  content?: string
}

export type TreeContext = TextContext & {
  showsWhen: ShowsWhen
  /** Keeps what MJML and the text converter mustn't read, to fill in after. */
  hold: (held: Filled) => string
  /** What each app block sends, filled by its resolver. */
  resolved?: ResolvedBlocks
  /** Set inside a filled section, whose colours the head's defaults miss. */
  filled?: boolean
  /** Set inside an accent section, whose fill leaves no room for subtle text. */
  accent?: boolean
}

type Context = TreeContext & {
  /** Each block's padding, narrower beside other columns. */
  padding: string
}

/** A block's inset from the email's sides, in pixels. */
export const EMAIL_BLOCK_INSET = 24

// Each block's own space above and below, so two sit twice this apart.
const BLOCK_SPACE = 8
const BLOCK_PADDING = `${BLOCK_SPACE}px ${EMAIL_BLOCK_INSET}px`
const COLUMN_BLOCK_PADDING = `${BLOCK_SPACE}px 12px`
// With each column's 12px, columns' text sits in as far as any other block's.
const COLUMNS_PADDING = `0 ${EMAIL_BLOCK_INSET - 12}px`

const mj = (
  tagName: string,
  attributes: Record<string, string> = {},
  children?: MjmlNode[]
): MjmlNode => ({ tagName, attributes, ...(children && { children }) })

const leaf = (
  tagName: string,
  attributes: Record<string, string>,
  content: string
): MjmlNode => ({ tagName, attributes, content })

const raw = (content: string): MjmlNode => ({
  tagName: 'mj-raw',
  attributes: {},
  content
})

// Raw nodes that hold no words, such as the tag that opens a block's rule, so
// they take no space.
const SPACELESS = new WeakSet<MjmlNode>()

const spaceless = (node: MjmlNode) => {
  SPACELESS.add(node)
  return node
}

// A hidden block is still built, so a preview throws on a variable or rule
// the app lacks wherever a send would.
function shownNodes(
  { attrs }: JSONContent,
  { showsWhen }: TreeContext,
  build: () => MjmlNode[]
) {
  const rule = attrs?.showWhen as ShowWhen | undefined
  const shows = rule ? showsWhen(rule) : true
  const built = build()
  if (shows === false) return []
  if (shows === true || built.length === 0) return built
  return [spaceless(raw(shows.open)), ...built, spaceless(raw(shows.close))]
}

// A normal or subtle button is neutral, so the accent stays for the one that
// matters. Each sets the fill a strong button's head attributes give it.
function buttonLayout(
  attrs: Record<string, unknown>,
  { theme, filled }: Context
) {
  const { align, emphasis, fullWidth } = buttonLook(attrs)
  return {
    ...(!emphasis && { 'css-class': STRONG_BUTTON_CLASS }),
    ...(filled &&
      !emphasis && {
        'background-color': theme.button,
        color: theme.buttonText
      }),
    ...(align && { align }),
    ...(fullWidth && { width: '100%' }),
    ...(emphasis === 'normal' && {
      'background-color': theme.background,
      color: theme.text,
      border: `1px solid ${theme.border}`,
      // Less the border, so it's the size a strong button is.
      'inner-padding': '11px 23px'
    }),
    ...(emphasis === 'subtle' && {
      'background-color': theme.tint,
      color: theme.text,
      // On a fill its tint can match the section's, so it keeps an edge.
      ...(filled && {
        border: `1px solid ${theme.border}`,
        'inner-padding': '11px 23px'
      })
    })
  }
}

const blockNodes = (node: JSONContent, context: Context) =>
  shownNodes(node, context, () => blockContent(node, context))

// What the head's defaults miss inside a filled section, as for the email's
// own blocks.
function nodeDefaults(tagName: string, context: Context) {
  const { filled, theme } = context
  if (tagName === 'mj-button') return buttonLayout({}, context)
  if (!filled) return {}
  if (tagName === 'mj-text' || tagName === 'mj-table') {
    return { color: theme.text }
  }
  return tagName === 'mj-divider' ? { 'border-color': theme.divider } : {}
}

// The space above each part of a card's item, in pixels: least between the
// lines of its text, and most between one item and the next.
const CARD_GAP = { title: 12, detail: 4, action: 16, item: 40 } as const

// Each part's gap is its own top padding, with none below but the last's 8px.
function cardNodes(
  item: LayoutItem,
  context: Context,
  isFirst: boolean
): MjmlNode[] {
  const { padding, theme } = context
  const { image, detail, href, action } = item
  const text = { padding, ...nodeDefaults('mj-text', context) }
  const parts = [
    ...(image
      ? [
          mj('mj-image', {
            ...image,
            padding,
            'padding-top': '0',
            'css-class': ITEM_IMAGE_CLASS,
            ...(href && { href })
          })
        ]
      : []),
    leaf(
      'mj-text',
      {
        ...text,
        'font-size': '20px',
        'line-height': '28px',
        'font-weight': '700',
        'padding-top': `${CARD_GAP.title}px`
      },
      titleHtml(item, theme)
    ),
    ...(detail
      ? [
          leaf(
            'mj-text',
            { ...text, 'padding-top': `${CARD_GAP.detail}px` },
            detail
          )
        ]
      : []),
    ...(href && action
      ? [
          leaf(
            'mj-button',
            {
              href,
              padding,
              'padding-top': `${CARD_GAP.action}px`,
              ...nodeDefaults('mj-button', context)
            },
            action
          )
        ]
      : [])
  ]
  const top = isFirst ? BLOCK_SPACE : CARD_GAP.item - BLOCK_SPACE
  return parts.map((part, index) => ({
    ...part,
    attributes: {
      ...part.attributes,
      ...(index === 0 && { 'padding-top': `${top}px` }),
      ...(index < parts.length - 1 && { 'padding-bottom': '0' })
    }
  }))
}

function layoutNodes({ layout, items }: CheckedLayout, context: Context) {
  if (layout === 'card')
    return items.flatMap((item, index) => cardNodes(item, context, index === 0))
  if (items.length === 0) return []
  const { padding, theme } = context
  return [
    leaf(
      'mj-table',
      {
        padding,
        color: theme.text,
        'font-size': '16px',
        'line-height': '24px'
      },
      listRows(items, theme)
    )
  ]
}

const CLOSES: Record<string, string> = { '{{': '}}', '{%': '%}', '<!--': '-->' }
const LIQUID_TAGS = /\{%|<!--/g
const MERGE_TAG = /\{\{|\{%|#\w+#|\[\w+\]/g

/** `text` with each token `opens` starts replaced, up to where it closes. */
function replaceTokens(
  text: string,
  opens: RegExp,
  replace: (token: string) => string
) {
  const pattern = new RegExp(opens)
  const unclosed = new Set<string>()
  let result = ''
  let from = 0
  for (let next = pattern.exec(text); next; next = pattern.exec(text)) {
    const { 0: open, index } = next
    const close = CLOSES[open]
    let end = index + open.length
    if (close) {
      const closes = unclosed.has(open) ? -1 : text.indexOf(close, end)
      if (closes < 0) {
        unclosed.add(open)
        pattern.lastIndex = index + 1
        continue
      }
      end = closes + close.length
    }
    result += text.slice(from, index) + replace(text.slice(index, end))
    from = pattern.lastIndex = end
  }
  return result + text.slice(from)
}

// The rows Roadie puts an app's own HTML in, which bring a block's padding.
const PADDED_ROWS = new WeakSet<MjmlNode>()

const rowPadding = (padding: string) => `<tr><td style="padding:${padding};`

// A column is a table, and a browser moves anything outside a row above it.
// Merge tags are held, so the plain text keeps them for the sender too.
function rawNode(node: MjmlNode, { padding, theme, hold }: Context) {
  const { content = '' } = node
  const held = (html: string) => ({
    ...node,
    content: replaceTokens(html, MERGE_TAG, (token) =>
      hold({ html: token, text: token })
    )
  })
  if (!replaceTokens(content, LIQUID_TAGS, () => '').trim()) {
    return spaceless(held(content))
  }
  if (/<tr\b/i.test(content)) return held(content)
  const row = held(
    `${rowPadding(padding)}font-family:${theme.fontFamily};font-size:16px;line-height:24px;color:${theme.text}">${content}</td></tr>`
  )
  PADDED_ROWS.add(row)
  return row
}

// A block's own nodes sit in from the sides as the email's blocks do.
function appBlockNodes(block: ResolvedBlock, context: Context): MjmlNode[] {
  if ('layout' in block) return layoutNodes(block, context)
  return block.nodes.map((node) =>
    node.tagName === 'mj-raw'
      ? rawNode(node, context)
      : {
          ...node,
          attributes: {
            ...(node.tagName !== 'mj-spacer' && { padding: context.padding }),
            ...nodeDefaults(node.tagName, context),
            ...node.attributes
          }
        }
  )
}

// A node `migrate` let through but this list doesn't know renders as nothing.
function blockContent(node: JSONContent, context: Context) {
  const { type, attrs = {} } = node
  const { padding } = context
  const appBlock = context.resolved?.get(node)
  if (appBlock) return appBlockNodes(appBlock, context)
  switch (type) {
    case 'button': {
      const label = inlineHtml(node.content, context)
      if (label === '') return []
      const href = emailHref(attrs, context)
      if (!href) return [leaf('mj-text', { padding }, label)]
      return [
        leaf(
          'mj-button',
          { href, padding, ...buttonLayout(attrs, context) },
          label
        )
      ]
    }
    case 'image': {
      const { align } = imageLook(attrs)
      const href = emailHref(imageLook(attrs), context)
      return [
        mj('mj-image', {
          src: escapeHtml(String(attrs.src)),
          alt: escapeHtml(String(attrs.alt ?? '')),
          padding,
          ...(attrs.width && { width: `${attrs.width}px` }),
          ...(align && { align }),
          ...(href && { href })
        })
      ]
    }
    case 'spacer':
      return [mj('mj-spacer', { height: `${attrs.height}px` })]
    case 'horizontalRule':
      return [
        mj('mj-divider', {
          padding,
          ...(context.filled && { 'border-color': context.theme.divider })
        })
      ]
    default: {
      // An empty line is room to type in, not space to send.
      if (isBlankParagraph(node)) return []
      const kept = withoutBlankItems(node)
      if (!kept) return []
      const html = textBlockHtml(kept, context)
      const align = textAlign(attrs.align)
      const small = node.type === 'paragraph' && textSize(attrs.size)
      return html
        ? [
            leaf(
              'mj-text',
              {
                padding,
                ...(align && { align }),
                ...(context.filled && { color: context.theme.text }),
                ...(small && smallText(context))
              },
              html
            )
          ]
        : []
    }
  }
}

const channels = (hex: string) => {
  const digits = hex.slice(1)
  const full =
    digits.length === 3
      ? [...digits].map((digit) => digit + digit).join('')
      : digits
  return [0, 2, 4].map((at) => parseInt(full.slice(at, at + 2), 16))
}

/**
 * `color` mixed over `background`, `weight` of the way, as a hex value a
 * mail client reads. Mixed in sRGB, as the canvas mixes it.
 */
function mixHex(color: string, background: string, weight: number) {
  const over = channels(background)
  return `#${channels(color)
    .map((channel, index) =>
      Math.round(channel * weight + over[index]! * (1 - weight))
        .toString(16)
        .padStart(2, '0')
    )
    .join('')}`
}

// A footer's legal line: smaller than body text, and quieter, in the text
// colour 70% over its section's background, as Roadie's subtle text is. MJML
// turns off iOS Mail's enlarging of small text.
const smallText = ({ theme, accent }: Context) => ({
  'font-size': '12px',
  'line-height': '18px',
  // An accent's fill is already near 3:1 with its text, so it stays full.
  color: accent ? theme.text : mixHex(theme.text, theme.background, 0.7)
})

const isBlankParagraph = (node: JSONContent) => isBlankText(node, 'paragraph')

// A paragraph or heading with no words: empty, spaces, or breaks.
const isBlankText = (node: JSONContent, ...types: string[]) =>
  types.includes(node.type ?? '') &&
  (node.content ?? []).every(
    (child) =>
      child.type === 'hardBreak' ||
      (child.type === 'text' && !child.text?.trim())
  )

const LISTS = new Set(['bulletList', 'orderedList'])

// A list item with no words, such as a hinted line left empty, would send as
// a blank bullet, so it goes, and a list left with none goes too.
function withoutBlankItems(node: JSONContent): JSONContent | null {
  if (!LISTS.has(node.type ?? '')) return node
  const items = (node.content ?? []).flatMap((listItem) => {
    const content = (listItem.content ?? []).flatMap((child) => {
      const kept = withoutBlankItems(child)
      return kept && !isBlankText(kept, 'paragraph', 'heading') ? [kept] : []
    })
    return content.length > 0 ? [{ ...listItem, content }] : []
  })
  return items.length > 0 ? { ...node, content: items } : null
}

// The space above a heading by its level, in pixels, so it sits nearer what
// it names than what came before. editor.css spaces the canvas to match.
const HEADING_GAP = { 2: 40, 3: 32, 4: 24 } as const

/** A block, or a row of columns or section, and what it sends. */
type Built = { node: JSONContent; nodes: MjmlNode[] }

const isPageSection = ({ type, attrs }: JSONContent) =>
  type === 'section' && sectionLook(attrs).look === 'page'

// What already sets a heading apart, so it takes no more space of its own.
// The card starts again after a page section.
const setsApart = (before: JSONContent) =>
  ['heading', 'spacer', 'horizontalRule'].includes(before.type ?? '') ||
  isPageSection(before)

// The space under an app's block, in pixels, so what follows reads apart from
// its last item. editor.css spaces the canvas to match.
const APP_BLOCK_GAP = 32

const firstNode = ({ nodes }: Built) =>
  nodes.find((node) => !SPACELESS.has(node))

// Whether a block brings the space every block has above it. A section, a
// spacer, or an app's own MJML may not, so the heading above keeps its own.
function hasSpaceAbove(block: Built, { padding }: Context) {
  if (block.node.type === 'columns') return true
  const first = firstNode(block)
  if (first && PADDED_ROWS.has(first)) return true
  const { padding: own, 'padding-top': top = `${BLOCK_SPACE}px` } =
    first?.attributes ?? {}
  return own === padding && top === `${BLOCK_SPACE}px`
}

const withAttributes = (
  block: Built,
  attributes: Record<string, string>,
  takes: (node: MjmlNode) => boolean
): Built => ({
  ...block,
  nodes: block.nodes.map((node) =>
    takes(node)
      ? { ...node, attributes: { ...node.attributes, ...attributes } }
      : node
  )
})

function afterAppBlock(block: Built, context: Context): Built {
  const { type } = block.node
  const spaced = type === 'horizontalRule' || !hasSpaceAbove(block, context)
  if (spaced) return block
  // The row of columns has no space of its own; the blocks in it have.
  const own = type === 'columns' ? 2 * BLOCK_SPACE : BLOCK_SPACE
  const top = `${APP_BLOCK_GAP - own}px`
  const first = firstNode(block)
  if (first && PADDED_ROWS.has(first)) {
    const { padding } = context
    const content = first.content?.replace(
      rowPadding(padding),
      `${rowPadding(padding)}padding-top:${top};`
    )
    return {
      ...block,
      nodes: block.nodes.map((node) =>
        node === first ? { ...node, content } : node
      )
    }
  }
  return withAttributes(block, { 'padding-top': top }, (node) => node === first)
}

// Spaces each block by those beside it that send something to see. A block a
// rule may hide counts, as the sending system applies the rule after this.
function spacedBlocks(blocks: Built[], context: Context): Built[] {
  const sent = blocks.filter(({ nodes }) => nodes.length > 0)
  const seen = sent.filter((block) => firstNode(block))
  return sent.map((block) => {
    const index = seen.indexOf(block)
    if (index === -1) return block
    const before = seen[index - 1]?.node
    const followsApp = before !== undefined && context.resolved?.has(before)
    if (block.node.type !== 'heading') {
      return followsApp ? afterAppBlock(block, context) : block
    }
    const after = seen[index + 1]
    const own = HEADING_GAP[headingLevel(block.node.attrs?.level)]
    const gap = followsApp ? Math.max(own, APP_BLOCK_GAP) : own
    return withAttributes(
      block,
      {
        ...(before &&
          !setsApart(before) && { 'padding-top': `${gap - BLOCK_SPACE}px` }),
        ...(after && hasSpaceAbove(after, context) && { 'padding-bottom': '0' })
      },
      (node) => !SPACELESS.has(node)
    )
  })
}

const column = (
  blocks: JSONContent[],
  context: Context,
  attributes: Record<string, string> = {}
) =>
  mj(
    'mj-column',
    attributes,
    spacedBlocks(
      blocks.map((node) => ({ node, nodes: blockNodes(node, context) })),
      context
    ).flatMap(({ nodes }) => nodes)
  )

const percent = (share: number) => `${Number(share.toFixed(2))}%`

// MJML stacks columns in their order, so a reversed stack writes them last
// first and lays the row out right to left, which puts them back on a desktop.
function columns(node: JSONContent, text: TreeContext, card: CardFill) {
  const context = { ...text, padding: COLUMN_BLOCK_PADDING }
  const look = columnsLook(node.attrs)
  const children = node.content ?? []
  const widths = columnWidths(children.length, look)
  const built = children.map((child, index) =>
    column(
      child.content ?? [],
      context,
      look.layout ? { width: percent(widths[index]!) } : {}
    )
  )
  return look.stack
    ? mj(
        'mj-section',
        { padding: COLUMNS_PADDING, direction: 'rtl', ...card },
        built.reverse()
      )
    : mj('mj-section', { padding: COLUMNS_PADDING, ...card }, built)
}

const WRAPPER_PADDING = '16px 0'
const SECTION_PADDING = { tight: '8px 0', roomy: '32px 0' } as const

// A page section's row, which sits off the card, so the card rounds around it.
const PAGE_ROWS = new WeakSet<MjmlNode>()

// A band that always sends, so it can sit flush with the card's corners.
const BAND_ROWS = new WeakSet<MjmlNode>()

// A row at the email's top level is part of the content's card, so it takes
// the content's colour over the page's; inside a section it takes none.
type CardFill = { 'background-color'?: string }

// An accent fill takes the strong button's colours, and its strong button
// swaps them, so text, links and buttons stay legible on it.
function lookTheme(theme: EmailTheme, look: SectionLook): EmailTheme {
  if (look === 'tint') {
    return { ...theme, background: theme.tint, tint: theme.background }
  }
  // A subtle button's tint is too near the page's to show, so it takes the card's.
  if (look === 'page') {
    return { ...theme, background: theme.page, tint: theme.background }
  }
  return {
    ...theme,
    background: theme.button,
    text: theme.buttonText,
    link: theme.buttonText,
    button: theme.buttonText,
    buttonText: theme.button,
    border: theme.buttonText,
    tint: theme.button,
    divider: theme.buttonText
  }
}

// MJML stacks columns below 480px, and its conditional tables hold them in Outlook.
function rows(
  nodes: JSONContent[],
  text: TreeContext,
  card: CardFill = {}
): MjmlNode[] {
  const context = { ...text, padding: BLOCK_PADDING }
  const blocks = nodes.map((node) => ({
    node,
    nodes:
      node.type === 'columns'
        ? [columns(node, text, card)]
        : node.type === 'section'
          ? section(node, text, card)
          : blockNodes(node, context)
  }))
  const built: MjmlNode[] = []
  let run: MjmlNode[] = []
  const endRun = () => {
    if (run.length > 0) {
      const row = mj('mj-section', card, [mj('mj-column', {}, run)])
      if (run.every((node) => SPACELESS.has(node))) SPACELESS.add(row)
      built.push(row)
    }
    run = []
  }
  for (const { node, nodes } of spacedBlocks(blocks, context)) {
    if (node.type === 'columns' || node.type === 'section') {
      endRun()
      built.push(...nodes)
    } else {
      run.push(...nodes)
    }
  }
  endRun()
  return built
}

function section(node: JSONContent, text: TreeContext, card: CardFill) {
  const { look, spacing } = sectionLook(node.attrs)
  const inner = look
    ? {
        ...text,
        theme: lookTheme(text.theme, look),
        filled: true,
        accent: look === 'accent'
      }
    : text
  return shownNodes(node, text, () => {
    const built = rows(node.content ?? [], inner)
    // An empty section's padding is space to send, too.
    if (built.every((row) => SPACELESS.has(row))) return built
    const wrapper = mj(
      'mj-wrapper',
      {
        ...(spacing && { padding: SECTION_PADDING[spacing] }),
        ...card,
        ...(look && { 'background-color': inner.theme.background })
      },
      built
    )
    if (look === 'page') PAGE_ROWS.add(wrapper)
    else if (look && !node.attrs?.showWhen) BAND_ROWS.add(wrapper)
    return [wrapper]
  })
}

function head(
  { text, fontFamily, button, buttonText, buttonRadius, divider }: EmailTheme,
  preheader: string | undefined
) {
  return mj('mj-head', {}, [
    ...(preheader
      ? [leaf('mj-preview', {}, escapeHtml(untokenedText(preheader)))]
      : []),
    mj('mj-attributes', {}, [
      mj('mj-all', { 'font-family': fontFamily }),
      mj('mj-section', { padding: '0' }),
      mj('mj-wrapper', { padding: WRAPPER_PADDING }),
      mj('mj-text', {
        color: text,
        'font-size': '16px',
        'line-height': '24px'
      }),
      mj('mj-button', {
        'background-color': button,
        color: buttonText,
        'font-size': '16px',
        'font-weight': '700',
        // 48px tall, as Roadie draws a large button.
        'line-height': '24px',
        'border-radius': buttonRadius,
        'inner-padding': '12px 24px',
        align: 'left'
      }),
      mj('mj-divider', { 'border-color': divider, 'border-width': '1px' })
    ])
  ])
}

// The card's corners, as the editor rounds its canvas. Outlook on Windows
// draws them square.
const CARD_RADIUS = 6

// The card's own space above its first block and below its last, which with
// the block's 8px sits it 32px from the edge. editor.css matches it.
const CARD_SPACE = 24

// A row at the email's top level, with the tags of its rule around it.
function withRules(nodes: MjmlNode[]) {
  const built: { row: MjmlNode; nodes: MjmlNode[] }[] = []
  let opening: MjmlNode[] = []
  let inRule = false
  for (const node of nodes) {
    if (node.tagName !== 'mj-raw') {
      built.push({ row: node, nodes: [...opening, node] })
      opening = []
    } else if (inRule) {
      built.at(-1)?.nodes.push(node)
      inRule = false
    } else {
      opening = [node]
      inRule = true
    }
  }
  return built
}

// A page section keeps 8px more on a side that meets the card, so its text
// sits as far from the card's edge as the card's own does.
function pageRow(row: MjmlNode, meets: { above: boolean; below: boolean }) {
  const own = parseFloat(row.attributes.padding ?? WRAPPER_PADDING)
  const wider = `${own + BLOCK_SPACE}px`
  return {
    ...row,
    attributes: {
      ...row.attributes,
      ...(meets.above && { 'padding-top': wider }),
      ...(meets.below && { 'padding-bottom': wider })
    }
  }
}

// A rounded strip of the card above or below each stretch of it, between
// page sections, so its corners stay put when a condition hides a row. Beside
// a filled band it's only as tall as its corners.
function roundCard(rows: MjmlNode[], { background }: EmailTheme) {
  const cap = (radius: string, beside: MjmlNode) =>
    mj(
      'mj-section',
      { 'background-color': background, 'border-radius': radius },
      [
        mj('mj-column', {}, [
          mj('mj-spacer', {
            height: `${BAND_ROWS.has(beside) ? CARD_RADIUS : CARD_SPACE}px`
          })
        ])
      ]
    )
  const isCard = (row?: { row: MjmlNode }) =>
    row !== undefined && !PAGE_ROWS.has(row.row)
  const sent = withRules(rows)
  const isSpaceless = (entry?: (typeof sent)[number]) =>
    entry !== undefined && SPACELESS.has(entry.row)
  const seen = sent.filter((entry) => !isSpaceless(entry))
  // The strips go outside a rule's tags, and any tags a data block sends
  // beside the row, so they send whatever those show.
  const strips = sent.map(() => ({
    above: [] as MjmlNode[],
    below: [] as MjmlNode[]
  }))
  const built = sent.map((entry, place) => {
    const { row, nodes } = entry
    const index = seen.indexOf(entry)
    if (index === -1) return nodes
    const above = isCard(seen[index - 1])
    const below = isCard(seen[index + 1])
    if (PAGE_ROWS.has(row)) {
      const page = pageRow(row, { above, below })
      return nodes.map((node) => (node === row ? page : node))
    }
    let first = place
    let last = place
    while (isSpaceless(sent[first - 1])) first--
    while (isSpaceless(sent[last + 1])) last++
    if (!above) {
      strips[first]!.above.push(
        cap(`${CARD_RADIUS}px ${CARD_RADIUS}px 0 0`, row)
      )
    }
    if (!below) {
      strips[last]!.below.push(
        cap(`0 0 ${CARD_RADIUS}px ${CARD_RADIUS}px`, row)
      )
    }
    return nodes
  })
  return built.flatMap((nodes, place) => [
    ...strips[place]!.above,
    ...nodes,
    ...strips[place]!.below
  ])
}

// The page shows above and below the card, so it doesn't meet the window's edge.
const pageSpace = () =>
  mj('mj-section', {}, [
    mj('mj-column', {}, [mj('mj-spacer', { height: '24px' })])
  ])

/** An email preset's doc as MJML's tree. */
export function mjmlTree(doc: JSONContent, text: TreeContext): MjmlNode {
  const { theme } = text
  return mj('mjml', {}, [
    head(theme, preheaderOf(doc.attrs?.preheader)),
    mj(
      'mj-body',
      { width: `${EMAIL_WIDTH}px`, 'background-color': theme.page },
      [
        pageSpace(),
        ...roundCard(
          rows(doc.content ?? [], text, {
            'background-color': theme.background
          }),
          theme
        ),
        pageSpace()
      ]
    )
  ])
}
