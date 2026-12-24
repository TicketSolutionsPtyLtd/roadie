import type { JSONContent } from '@tiptap/core'

import { isEmailHref, isEmailImageSrc } from '../schema/emailAttrs'
import { presetShapes } from '../schema/presetShapes'
import {
  type CheckedLayout,
  type EmailBlockLayout,
  checkedLayout,
  isLayout
} from './blockLayouts'
import type { EmailSyntax } from './mergeTags'
import type { MjmlNode } from './mjmlTree'
import { escapeHtml } from './textHtml'

/** A node of MJML's JSON tree, as a data block's resolver returns it. */
export type MjmlJson = {
  /** An MJML content tag, such as `mj-text`, `mj-image` or `mj-button`. */
  tagName: string
  /** Its attributes; one left undefined isn't written. */
  attributes?: Readonly<Record<string, string | undefined>>
  children?: readonly MjmlJson[]
  /**
   * Text, escaped as it's sent. Only an `mj-raw` node's is sent as HTML, as
   * written, so keep anything you didn't write out of one. It goes in a row
   * of its own unless it holds a `<tr>`.
   */
  content?: string
}

/**
 * What a resolver fills its block with: a layout's data, which Roadie draws,
 * MJML's own nodes, or nothing.
 */
export type EmailBlockOutput =
  | EmailBlockLayout
  | MjmlJson
  | readonly MjmlJson[]
  | null

/** Who an email is rendered for, when an app renders once per recipient. */
export type EmailRecipient = Readonly<Record<string, unknown>>

/** What a resolver knows of the render it's filling a block for. */
export type EmailSendContext<Recipient extends object = EmailRecipient> = {
  /** `renderEmail`'s `recipient`: set when it renders for one person. */
  recipient: Recipient | undefined
  /** `renderEmail`'s `values`, the merge data a preview or send fills. */
  values: Readonly<Record<string, string>> | undefined
  /** `renderEmail`'s `syntax`, the sending system's merge tags. */
  syntax: EmailSyntax | undefined
}

/**
 * Fills an app's block when its email renders: from the inputs it stored,
 * such as an event's id, and the send context, such as the recipient. It can
 * be async, to fetch its data.
 */
export type EmailBlockResolver<Recipient extends object = EmailRecipient> = (
  attrs: Readonly<Record<string, unknown>>,
  context: EmailSendContext<Recipient>
) => EmailBlockOutput | Promise<EmailBlockOutput>

/** A resolver for each of an app's blocks, by its node's name. */
export type EmailBlocks<Recipient extends object = EmailRecipient> = Readonly<
  Record<string, EmailBlockResolver<Recipient>>
>

/** What an app's block sends, checked and escaped. */
export type ResolvedBlock = CheckedLayout | { nodes: MjmlNode[] }

/** What each app block sends, by the block it fills. */
export type ResolvedBlocks = ReadonlyMap<JSONContent, ResolvedBlock>

// A block fills a column, so a tag that lays out the email isn't one it sends.
const LAYOUT_TAGS = new Set([
  'mjml',
  'mj-head',
  'mj-body',
  'mj-wrapper',
  'mj-section',
  'mj-group',
  'mj-column',
  'mj-hero',
  'mj-attributes',
  'mj-all',
  'mj-class',
  'mj-style',
  'mj-font',
  'mj-breakpoint',
  'mj-title',
  'mj-preview',
  'mj-html-attributes',
  'mj-include'
])

const MJML_TAG = /^mj-[a-z]+(-[a-z]+)*$/

// A colour keeps its `#`, but no `#` opens a token such as `#Email#`.
const escapeAttribute = (value: string) =>
  escapeHtml(value).replace(/&#35;(?!\w*&#35;)/g, '#')

// A URL runs to the next space, so it can hold a comma, but one ending in a
// comma would hide the candidate after it.
const isSrcset = (value: string) =>
  [...value.trim().matchAll(/[\s,]*(\S+)[^,]*/g)].every(
    ([, url]) => !url!.endsWith(',') && isEmailImageSrc(url)
  )

// Text attributes; MJML writes most others into a style, where `;` adds one.
const TEXT_ATTRIBUTES = new Set(['alt', 'title'])

// A link or image an author couldn't add isn't one a block sends either.
function sendable(name: string, value: string) {
  if (/(^|-)href$/.test(name)) return isEmailHref(value)
  if (/(^|-)(src|url)$|^(left|right)-icon$/.test(name)) {
    return isEmailImageSrc(value)
  }
  if (name === 'srcset') return isSrcset(value)
  return TEXT_ATTRIBUTES.has(name) || !value.includes(';')
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

// Typed callers can't return these, but a resolver's JSON may come from
// anywhere, so each says which block sent it.
const refuser = (block: string) => (what: string) =>
  new TypeError(`The ${block} block's resolver returned ${what}.`)

const IMAGE_TAGS = new Set(['mj-image', 'mj-carousel-image'])

function cleaned(block: string, node: MjmlJson): MjmlNode[] {
  const refuse = refuser(block)
  if (!isRecord(node)) throw refuse('a node that isn’t an object')
  const { tagName, attributes = {}, children, content } = node
  if (!isRecord(attributes)) throw refuse('attributes that aren’t an object')
  if (children !== undefined && !Array.isArray(children)) {
    throw refuse('children that aren’t a list')
  }
  if (
    typeof tagName !== 'string' ||
    !MJML_TAG.test(tagName) ||
    LAYOUT_TAGS.has(tagName)
  ) {
    throw new TypeError(
      `The ${block} block's resolver returned ${JSON.stringify(tagName)}, which a block can't send: it fills a column, so return content such as mj-text, mj-image or mj-button.`
    )
  }
  if (tagName === 'mj-table') {
    throw refuse(
      'an mj-table, whose rows would send as text; use the list layout, or an mj-raw'
    )
  }
  if (content != null && typeof content !== 'string') {
    throw refuse(`content that isn’t a string in its ${tagName}`)
  }
  const kept: Record<string, string> = {}
  for (const [name, value] of Object.entries(attributes)) {
    if (value == null) continue
    if (typeof value !== 'string') {
      throw refuse(`a ${name} that isn’t a string on its ${tagName}`)
    }
    if (sendable(name, value)) kept[name] = escapeAttribute(value)
  }
  if (IMAGE_TAGS.has(tagName) && !kept.src) return []
  return [
    {
      tagName,
      attributes: kept,
      ...(children && {
        children: children.flatMap((child) => cleaned(block, child))
      }),
      ...(content != null && {
        content:
          tagName === 'mj-raw'
            ? content.replace(/[\uE000\uE001]/g, '')
            : escapeHtml(content)
      })
    }
  ]
}

function checkedOutput(block: string, output: EmailBlockOutput): ResolvedBlock {
  if (output == null) return { nodes: [] }
  if (isLayout(output)) return checkedLayout(output, refuser(block))
  const nodes: readonly MjmlJson[] = Array.isArray(output)
    ? output
    : [output as MjmlJson]
  return { nodes: nodes.flatMap((node) => cleaned(block, node)) }
}

const presetNodes = presetShapes.email.nodes

function appBlocksIn(node: JSONContent, blocks: object): JSONContent[] {
  const { type = '' } = node
  if (Object.hasOwn(blocks, type) && !Object.hasOwn(presetNodes, type)) {
    return [node]
  }
  return (node.content ?? []).flatMap((child) => appBlocksIn(child, blocks))
}

/** Runs every app block's resolver at once, and escapes what each returns. */
export async function resolveBlocks<Recipient extends object>(
  doc: JSONContent,
  blocks: EmailBlocks<Recipient>,
  context: EmailSendContext<Recipient>
): Promise<ResolvedBlocks> {
  const found = appBlocksIn(doc, blocks)
  const filled = await Promise.all(
    found.map(async (node) => {
      const name = node.type!
      const output = await blocks[name]!(node.attrs ?? {}, context)
      return [node, checkedOutput(name, output)] as const
    })
  )
  return new Map(filled)
}
