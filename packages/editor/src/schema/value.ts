import type { JSONContent } from '@tiptap/core'

import { isUnsafeHref } from '@oztix/roadie-core/utils'

import {
  COLUMN_COUNTS,
  buttonLook,
  columnsLook,
  imageLook,
  imageWidth,
  isEmailHref,
  isEmailImageSrc,
  linkVariable,
  sectionLook,
  spacerHeight,
  textAlign,
  textSize
} from './emailAttrs'
import { embedAttrs } from './embedAttrs'
import { headingLevel } from './headings'
import { pageImageLook } from './imageAttrs'
import { isSafeImageSrc } from './imageSrc'
import { lockOf, placedLocks } from './lock'
import { preheaderOf } from './preheader'
import {
  BLOCK_ID,
  type NodeContent,
  type NodeShape,
  type Preset,
  type PresetShape,
  isPreset,
  presetShapes
} from './presetShapes'
import { showWhenRule } from './showWhen'
import { isSpan } from './spans'

export const CURRENT_VERSION = 1

export type EditorValue = {
  version: number
  preset: Preset
  doc: JSONContent
}

/** A value as read back from storage, before `migrate` checks it. */
export type StoredEditorValue = {
  version: number
  preset: string
  doc: JSONContent
}

type StoredMark = NonNullable<JSONContent['marks']>[number]

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function picked(attrs: unknown, names: NodeShape['attrs'] = []) {
  if (!isObject(attrs)) return undefined
  if (names === 'stored') {
    return Object.keys(attrs).length > 0 ? { ...attrs } : undefined
  }
  const kept = names.filter((name) => Object.hasOwn(attrs, name))
  if (kept.length === 0) return undefined
  return Object.fromEntries(kept.map((name) => [name, attrs[name]]))
}

function isKeptMark(mark: unknown, shape: PresetShape): mark is StoredMark {
  if (!isObject(mark) || typeof mark.type !== 'string') return false
  if (!Object.hasOwn(shape.marks, mark.type)) return false
  if (mark.type !== 'link') return true
  const { href, variable } = (mark as StoredMark).attrs ?? {}
  if (linkVariable(variable) && savesLinkVariable(shape)) return true
  return typeof href === 'string' && !isUnsafeHref(href)
}

const savesLinkVariable = (shape: PresetShape) =>
  shape.marks.link?.includes('variable') ?? false

// A link to a variable has no href, which the editor holds as null, and its
// variable wins over any href, which goes unchecked.
function linkAttrs({ type, attrs }: StoredMark, shape: PresetShape) {
  if (type !== 'link' || !isObject(attrs)) return attrs
  const { href, variable: saved, ...rest } = attrs
  const variable = linkVariable(saved)
  if (variable && savesLinkVariable(shape)) return { ...rest, variable }
  return { ...rest, ...(typeof href === 'string' && { href }) }
}

// The schema holds one mark of each type, so a repeat is dropped.
function cleanedMarks(marks: unknown[], shape: PresetShape) {
  const kept = new Map<string, StoredMark>()
  for (const mark of marks) {
    if (!isKeptMark(mark, shape) || kept.has(mark.type)) continue
    const attrs = picked(linkAttrs(mark, shape), shape.marks[mark.type])
    kept.set(mark.type, { type: mark.type, ...(attrs && { attrs }) })
  }
  return [...kept.values()]
}

function aligned(attrs: JSONContent['attrs']) {
  const { align, ...rest } = attrs ?? {}
  const kept = textAlign(align)
  return kept ? { ...rest, align: kept } : rest
}

function cleanedAttrs({ type, attrs }: JSONContent, email: boolean) {
  if (type === 'doc') {
    const preheader = preheaderOf(attrs?.preheader)
    return preheader ? { preheader } : undefined
  }
  if (type === 'tableCell' || type === 'tableHeader') {
    const { colspan, rowspan } = attrs ?? {}
    return {
      ...(isSpan('colspan', colspan) && { colspan }),
      ...(isSpan('rowspan', rowspan) && { rowspan })
    }
  }
  if (type === 'heading') {
    return { ...aligned(attrs), level: headingLevel(attrs?.level) }
  }
  if (type === 'paragraph') {
    if (!attrs) return attrs
    const { size, ...rest } = aligned(attrs)
    const kept = textSize(size)
    return kept ? { ...rest, size: kept } : rest
  }
  if (type === 'image') {
    const alt: unknown = attrs?.alt
    const { align, href, variable, fullWidth, caption, ...rest } = attrs ?? {}
    // The preset's shape keeps an email's look or a page's, never both.
    return {
      ...rest,
      alt: typeof alt === 'string' ? alt : '',
      width: imageWidth(attrs?.width),
      ...(email
        ? imageLook({ align, href, variable })
        : pageImageLook({ align, fullWidth, caption }))
    }
  }
  if (type === 'columns') return columnsLook(attrs)
  if (type === 'spacer') return { height: spacerHeight(attrs?.height) }
  if (type === 'section') return sectionLook(attrs)
  if (type === 'button') {
    const variable = linkVariable(attrs?.variable)
    return {
      ...(variable ? { variable } : { href: attrs?.href }),
      ...buttonLook(attrs)
    }
  }
  if (type === 'variable') {
    const fallback: unknown = attrs?.fallback
    return {
      key: variableKey(attrs),
      ...(typeof fallback === 'string' &&
        fallback.trim() !== '' && { fallback })
    }
  }
  if (type === 'embed') return embedAttrs(attrs) ?? undefined
  if (type === 'orderedList') {
    const { start, type: listType } = attrs ?? {}
    return {
      ...(Number.isInteger(start) && { start }),
      ...(typeof listType === 'string' && { type: listType })
    }
  }
  return attrs
}

// Only the preset's shape decides which nodes keep a rule.
function withRule(attrs: unknown, stored: unknown) {
  const rest = isObject(attrs) ? { ...attrs } : {}
  delete rest.showWhen
  const showWhen = isObject(stored) ? showWhenRule(stored.showWhen) : undefined
  return showWhen ? { ...rest, showWhen } : rest
}

// The preset's shape decides which nodes keep a lock, and `placedLocks`
// where in the doc.
function withLock(attrs: unknown, stored: unknown) {
  const rest = isObject(attrs) ? { ...attrs } : {}
  delete rest.lock
  const lock = isObject(stored) ? lockOf(stored.lock) : undefined
  return lock ? { ...rest, lock } : rest
}

// An id that isn't a string, or is empty, is dropped, so the editor gives the
// block a new one.
function withBlockId(attrs: JSONContent['attrs'], stored: unknown) {
  const kept = isObject(attrs) ? { ...attrs } : {}
  delete kept[BLOCK_ID]
  const id = isObject(stored) ? stored[BLOCK_ID] : undefined
  return typeof id === 'string' && id !== ''
    ? { ...kept, [BLOCK_ID]: id }
    : kept
}

// A repeated id would make two blocks one to drag or link to, so each block
// after the first to use it loses it.
function withoutRepeatedIds(
  node: JSONContent,
  seen = new Set<unknown>()
): JSONContent {
  const kept = { ...node }
  const id: unknown = node.attrs?.[BLOCK_ID]
  if (id !== undefined && seen.has(id)) {
    const attrs = { ...node.attrs }
    delete attrs[BLOCK_ID]
    delete kept.attrs
    if (Object.keys(attrs).length > 0) kept.attrs = attrs
  }
  seen.add(id)
  if (node.content) {
    kept.content = node.content.map((child) => withoutRepeatedIds(child, seen))
  }
  return kept
}

function isSafeNode(node: unknown, shape: PresetShape): node is JSONContent {
  if (!isObject(node)) return false
  const { type, attrs, text } = node as JSONContent
  if (type === 'text') return typeof text === 'string' && text !== ''
  if (type === 'image') {
    return shape.httpsImages
      ? isEmailImageSrc(attrs?.src)
      : isSafeImageSrc(attrs?.src)
  }
  if (type === 'embed') return embedAttrs(attrs) !== null
  if (type === 'variable') return variableKey(attrs) !== ''
  return true
}

const variableKey = (attrs: Record<string, unknown> | undefined) => {
  const key: unknown = attrs?.key
  return typeof key === 'string' ? key.trim() : ''
}

// A doc is the root only, so one below it gives way to its blocks.
function shapeOf({ type }: JSONContent, shape: PresetShape) {
  return typeof type === 'string' &&
    type !== 'doc' &&
    Object.hasOwn(shape.nodes, type)
    ? shape.nodes[type]
    : undefined
}

function isInline(node: JSONContent, shape: PresetShape) {
  return shapeOf(node, shape)?.inline === true
}

function inlineWithin(node: JSONContent, shape: PresetShape): JSONContent[] {
  if (isInline(node, shape)) return [node]
  return (node.content ?? []).flatMap((child) => inlineWithin(child, shape))
}

// Each run of nodes `inRun` picks is wrapped in a node of its own.
function wrapRuns(
  nodes: JSONContent[],
  inRun: (node: JSONContent) => boolean,
  wrap: (run: JSONContent[]) => JSONContent
) {
  const wrapped: JSONContent[] = []
  let run: JSONContent[] = []
  const endRun = () => {
    if (run.length > 0) wrapped.push(wrap(run))
    run = []
  }
  for (const node of nodes) {
    if (inRun(node)) {
      run.push(node)
      continue
    }
    endRun()
    wrapped.push(node)
  }
  endRun()
  return wrapped
}

function paragraphsAround(nodes: JSONContent[], shape: PresetShape) {
  return wrapRuns(
    nodes,
    (node) => isInline(node, shape),
    (content) => ({ type: 'paragraph', content })
  )
}

function buttonText({ content }: JSONContent): JSONContent[] {
  return content?.length ? [{ type: 'paragraph', content }] : []
}

// A block the node can't hold gives way to its children, and a button to its
// text in a paragraph.
function heldWithin(
  node: JSONContent,
  holds: readonly string[],
  shape: PresetShape
): JSONContent[] {
  if (isInline(node, shape) || holds.includes(node.type ?? '')) return [node]
  if (node.type === 'button') return buttonText(node)
  return (node.content ?? []).flatMap((child) =>
    heldWithin(child, holds, shape)
  )
}

// A block straight in a list, which a list item holds when it can.
function listItemOf(node: JSONContent, shape: PresetShape): JSONContent {
  const holds = shape.nodes.listItem?.holds
  const blocks = unwrapped(node)
  return {
    type: 'listItem',
    content: paragraphFirst(
      holds
        ? blocks.flatMap((block) => heldWithin(block, holds, shape))
        : blocks
    )
  }
}

function paragraphFirst(blocks: JSONContent[]) {
  return blocks[0]?.type === 'paragraph'
    ? blocks
    : [{ type: 'paragraph' }, ...blocks]
}

const isCell = ({ type }: JSONContent) =>
  type === 'tableCell' || type === 'tableHeader'

// List items sit only in lists, and rows and cells only in tables.
function unwrapped(node: JSONContent): JSONContent[] {
  if (node.type !== 'listItem' && node.type !== 'tableRow' && !isCell(node)) {
    return [node]
  }
  return (node.content ?? []).flatMap(unwrapped)
}

function paragraphsWithin(
  node: JSONContent,
  shape: PresetShape
): JSONContent[] {
  if (node.type === 'paragraph') return [node]
  if (shapeOf(node, shape)?.content === 'inline') {
    return node.content?.length
      ? [{ type: 'paragraph', content: node.content }]
      : []
  }
  return (node.content ?? []).flatMap((child) => paragraphsWithin(child, shape))
}

function cellsOf(node: JSONContent, shape: PresetShape): JSONContent[] {
  if (isCell(node)) return [node]
  if (node.type === 'tableRow') return node.content ?? []
  const paragraphs = paragraphsWithin(node, shape)
  return paragraphs.length > 0
    ? [{ type: 'tableCell', content: paragraphs }]
    : []
}

// Reshapes children so each sits where the schema can read it, keeping text.
function fitted(
  nodes: JSONContent[],
  content: NodeContent,
  shape: PresetShape,
  holds?: readonly string[]
) {
  if (content === 'inline') {
    return nodes.flatMap((node) => inlineWithin(node, shape))
  }
  if (content === 'columns') {
    return wrapRuns(
      nodes,
      ({ type }) => type !== 'column',
      (run) => ({ type: 'column', content: run })
    ).flatMap((column) => cleaned(column, shape))
  }
  if (holds) {
    const held = paragraphsAround(
      nodes.flatMap((node) => heldWithin(node, holds, shape)),
      shape
    )
    return content === 'paragraphFirst' ? paragraphFirst(held) : held
  }
  const blocks = paragraphsAround(nodes, shape)
  if (content === 'listItems') {
    return blocks.map((node) =>
      node.type === 'listItem' ? node : listItemOf(node, shape)
    )
  }
  if (content === 'paragraphs') {
    const paragraphs = blocks.flatMap((node) => paragraphsWithin(node, shape))
    return paragraphs.length > 0 ? paragraphs : [{ type: 'paragraph' }]
  }
  if (content === 'tableCells') {
    return blocks.flatMap((node) => cellsOf(node, shape))
  }
  if (content === 'tableRows') {
    return wrapRuns(
      blocks.flatMap((node) =>
        node.type === 'tableRow' ? [node] : cellsOf(node, shape)
      ),
      isCell,
      (cells) => ({ type: 'tableRow', content: cells })
    )
  }
  const unwrappedBlocks = blocks.flatMap(unwrapped)
  return content === 'paragraphFirst'
    ? paragraphFirst(unwrappedBlocks)
    : unwrappedBlocks
}

function childrenOf(content: unknown, shape: PresetShape) {
  if (!Array.isArray(content)) return []
  return content
    .filter((child) => isSafeNode(child, shape))
    .flatMap((child) => cleaned(child, shape))
}

// JSON skips the schema's parseHTML checks, so stored values are checked here.
// A node the preset doesn't hold gives way to its children, its text in a
// paragraph of its own, which a parent holding inline content unwraps. A
// node that must hold blocks, list items, rows or cells and is left with none
// is dropped.
function cleaned(
  node: JSONContent,
  shape: PresetShape,
  nodeShape = shapeOf(node, shape)
): JSONContent[] {
  if (!nodeShape) {
    return paragraphsAround(childrenOf(node.content, shape), shape)
  }
  const { type, text, marks, content, attrs: stored } = node
  const attrs = picked(
    withBlockId(
      withLock(
        withRule(
          cleanedAttrs({ type, attrs: stored }, shape.httpsImages === true),
          stored
        ),
        stored
      ),
      stored
    ),
    nodeShape.attrs
  )
  // Built from known keys, as the saved format keeps nothing else. Only
  // inline nodes take marks.
  const kept: JSONContent = {
    type,
    ...(type === 'text' && { text }),
    ...(attrs && { attrs }),
    ...(nodeShape.inline &&
      Array.isArray(marks) && { marks: cleanedMarks(marks, shape) })
  }
  if (nodeShape.content === 'none') return [kept]
  if (nodeShape.content === 'inline') {
    const inline = fitted(childrenOf(content, shape), 'inline', shape)
    const held = nodeShape.plainText
      ? inline.flatMap(({ marks: _marks, ...unmarked }) =>
          unmarked.type === 'text' || unmarked.type === 'variable'
            ? [unmarked]
            : []
        )
      : inline
    if (
      type === 'button' &&
      !isEmailHref(stored?.href) &&
      !linkVariable(stored?.variable)
    ) {
      return buttonText({ content: held })
    }
    return [Array.isArray(content) ? { ...kept, content: held } : kept]
  }
  const children = fitted(
    childrenOf(content, shape),
    nodeShape.content,
    shape,
    nodeShape.holds
  )
  if (type === 'column' && children.length === 0) {
    return [{ ...kept, content: [{ type: 'paragraph' }] }]
  }
  // Columns outside the counts the schema holds stack as their blocks.
  if (
    nodeShape.content === 'columns' &&
    !(COLUMN_COUNTS as readonly number[]).includes(children.length)
  ) {
    return children.flatMap((column) => column.content ?? [])
  }
  return children.length > 0 ? [{ ...kept, content: children }] : []
}

export type MigrateOptions = {
  /**
   * An app's own blocks to keep, by node name: atoms whose stored attrs are
   * kept as they are, with no content or marks. A name the preset already
   * uses is ignored.
   */
  customBlocks?: readonly string[]
}

// An app's blocks join the preset's nodes as atoms that keep their attrs, and
// sit wherever an email's image can: the email, a section, or a column.
function withCustomBlocks(
  shape: PresetShape,
  names: readonly string[]
): PresetShape {
  const added = names.filter((name) => !Object.hasOwn(shape.nodes, name))
  if (added.length === 0) return shape
  const nodes: Record<string, NodeShape> = {}
  for (const [name, node] of Object.entries(shape.nodes)) {
    nodes[name] = node.holds?.includes('image')
      ? { ...node, holds: [...node.holds, ...added] }
      : node
  }
  for (const name of added) nodes[name] = { content: 'none', attrs: 'stored' }
  return { ...shape, nodes }
}

/**
 * Brings a stored value up to `CURRENT_VERSION`, in `preset` when given or
 * the value's own preset otherwise. Throws a RangeError on a preset or
 * version this package doesn't know, so a newer value is never read as an
 * older one, and on a value or doc that isn't an object.
 *
 * Every node and mark the preset doesn't hold is dropped, keeping its text:
 * a block's text becomes a paragraph, and a mark's text stays unmarked. A
 * doc below the root gives way to its blocks. So the editor never meets
 * content it can't load. Skips content or marks that
 * aren't a list, any child or mark that isn't an object, and empty text. Drops
 * any link whose href could run script, keeping its text, any image not on
 * https or the same site, and any embed that isn't a provider and id. Reads a
 * heading outside h2 to h4 as the nearest of them, and missing alt text as
 * empty. Keeps only the keys, attrs, and first of each mark the preset saves,
 * marks only on inline nodes and an ordered list's start only when whole,
 * starts every list item with a paragraph, drops a list or quote left empty,
 * and gives an empty doc one paragraph. Keeps a block's `blockId` only when
 * it's a non-empty string no earlier block uses. Keeps only cells in a
 * table's rows, and only paragraphs in a cell, unwrapping other blocks to
 * their text;
 * keeps a cell's spans only when whole, positive and no more than HTML
 * allows (1,000 columns, 65,534 rows), gives an empty cell a paragraph, and
 * drops a row with no cells and a table with no rows. Drops an app's own
 * block unless `customBlocks` names it.
 *
 * In the email preset, a layout block where it can't sit, such as a column
 * outside columns or a section in a section, gives way to its blocks, and
 * columns outside two to four stack as their blocks. Keeps a button only with
 * an https, http, mailto or tel href, or a link variable, and only its unmarked text and
 * variables, which become a paragraph otherwise, or where a button can't
 * sit. Keeps only
 * https images, a width from 1 to 600 (none fills the column), and a
 * spacer's height rounded into 8 to 160 pixels. Gives an empty column a
 * paragraph. Keeps a variable only with a key, and its fallback only when
 * it's text; a button's label keeps its variables, unmarked. Trims a
 * link's, button's or image's link variable, reading a blank one as none.
 * Keeps a
 * section's or an email block's `showWhen` only when it's a whole rule,
 * dropping a malformed one and keeping its block. Keeps a block's `lock`,
 * `'remove'` or `'all'`, only at the top level, and `'all'` only inside a
 * top-level `'remove'` block, dropping it anywhere else.
 */
export function migrate(
  value: StoredEditorValue,
  preset: Preset = value?.preset as Preset,
  { customBlocks = [] }: MigrateOptions = {}
): EditorValue {
  if (!isObject(value)) {
    throw new RangeError('An EditorValue must be an object.')
  }
  const { version, doc } = value
  if (!Number.isInteger(version) || version < 1 || version > CURRENT_VERSION) {
    throw new RangeError(
      `Unsupported EditorValue version ${version}; this package reads 1 to ${CURRENT_VERSION}.`
    )
  }
  for (const named of [value.preset, preset]) {
    if (!isPreset(named)) {
      throw new RangeError(`Unknown EditorValue preset "${named}".`)
    }
  }
  if (!isObject(doc)) {
    throw new RangeError('An EditorValue’s doc must be an object.')
  }
  const shape = withCustomBlocks(presetShapes[preset], customBlocks)
  const [cleanedDoc = createEmptyValue(preset).doc] = cleaned(
    { ...doc, type: 'doc' },
    shape,
    shape.nodes.doc
  )
  const ided = withoutRepeatedIds(cleanedDoc)
  return {
    version,
    preset,
    doc: preset === 'email' ? placedLocks(ided) : ided
  }
}

export function createEmptyValue(preset: Preset): EditorValue {
  return {
    version: CURRENT_VERSION,
    preset,
    doc: { type: 'doc', content: [{ type: 'paragraph' }] }
  }
}
