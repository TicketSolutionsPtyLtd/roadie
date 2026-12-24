import { isEmailHref, isEmailImageSrc } from '../schema/emailAttrs'
import { escapeHtml } from './textHtml'
import type { EmailTheme } from './theme'

/** One item of a layout, such as an event, as text and links. */
export type EmailBlockItem = {
  /** An https image. Its `alt` is the title unless set. */
  image?: { src: string; alt?: string } | null
  /** Its name. An item with a blank one is left out. */
  title: string
  /** A line under the title, such as a venue and date. */
  detail?: string | null
  /** Where the image links, and the action, or the title without one. */
  href?: string | null
  /** The label of its button, or its link in a list. It needs an `href`. */
  action?: string | null
}

/**
 * Items Roadie draws in the email's theme: `card` stacks an image, title,
 * detail and button for each, and `list` sets them in rows, each beside its
 * image.
 */
export type EmailBlockLayout = {
  layout: 'card' | 'list'
  items: readonly EmailBlockItem[]
}

/** An item checked and escaped, holding only what an email can send. */
export type LayoutItem = {
  image?: { src: string; alt: string }
  title: string
  detail?: string
  href?: string
  action?: string
}

export type CheckedLayout = {
  layout: EmailBlockLayout['layout']
  items: LayoutItem[]
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

type Refuse = (what: string) => TypeError

function optionalText(
  item: Record<string, unknown>,
  key: string,
  refuse: Refuse
) {
  const value = item[key]
  if (value == null) return undefined
  if (typeof value !== 'string') {
    throw refuse(`an item whose ${key} isn’t a string`)
  }
  return value.trim() || undefined
}

function checkedItem(item: unknown, refuse: Refuse): LayoutItem[] {
  if (!isRecord(item)) throw refuse('an item that isn’t an object')
  if (typeof item.title !== 'string') throw refuse('an item with no title')
  if (item.image != null && !isRecord(item.image)) {
    throw refuse('an item whose image isn’t an object')
  }
  const title = item.title.trim()
  const detail = optionalText(item, 'detail', refuse)
  const link = optionalText(item, 'href', refuse)
  const action = optionalText(item, 'action', refuse)
  const src = item.image ? optionalText(item.image, 'src', refuse) : undefined
  const alt = item.image ? optionalText(item.image, 'alt', refuse) : undefined
  if (!title) return []
  const href = isEmailHref(link) ? escapeHtml(link) : undefined
  return [
    {
      title: escapeHtml(title),
      ...(isEmailImageSrc(src) && {
        image: { src: escapeHtml(src), alt: escapeHtml(alt ?? title) }
      }),
      ...(detail && { detail: escapeHtml(detail) }),
      ...(href && { href }),
      ...(href && action && { action: escapeHtml(action) })
    }
  ]
}

/** Whether a resolver returned a layout's data rather than MJML's JSON. */
export const isLayout = (output: unknown): output is EmailBlockLayout =>
  isRecord(output) && 'layout' in output

/** A layout's items, escaped. Throws on data that isn't in its shape. */
export function checkedLayout(
  { layout, items }: EmailBlockLayout,
  refuse: Refuse
): CheckedLayout {
  if (layout !== 'card' && layout !== 'list') {
    throw refuse(
      `the layout ${JSON.stringify(layout)}, which isn’t card or list`
    )
  }
  if (!Array.isArray(items)) throw refuse('a layout whose items aren’t a list')
  return { layout, items: items.flatMap((item) => checkedItem(item, refuse)) }
}

/** The class of an item's image, which its title already names in plain text. */
export const ITEM_IMAGE_CLASS = 'roadie-item-image'

const linked = (html: string, href: string | undefined, color: string) =>
  href
    ? `<a href="${href}" style="color:${color};text-decoration:underline">${html}</a>`
    : html

/** An item's title, which carries its link when no action does. */
export const titleHtml = (
  { title, href, action }: LayoutItem,
  { link }: EmailTheme
) => linked(title, action ? undefined : href, link)

const THUMBNAIL = 72
const LIST_ROW_GAP = 20
const LINE = 'margin:0'

/** A list's rows, for `mj-table`, which Outlook lays out as other apps do. */
export function listRows(items: readonly LayoutItem[], theme: EmailTheme) {
  const pictured = items.some(({ image }) => image)
  const thumbnail = ({ image, href }: LayoutItem) => {
    if (!image) return ''
    const img = `<img src="${image.src}" alt="${image.alt}" width="${THUMBNAIL}" style="display:block;width:${THUMBNAIL}px;height:auto;border:0">`
    return href ? `<a href="${href}">${img}</a>` : img
  }
  // The table's own padding spaces it from other blocks, so the rows only
  // space each other.
  return items
    .map((item, index) => {
      const padding = `padding:${index === 0 ? '0' : `${LIST_ROW_GAP}px 0 0`}`
      const lines = [
        `<p style="${LINE};font-weight:700">${titleHtml(item, theme)}</p>`,
        ...(item.detail ? [`<p style="${LINE}">${item.detail}</p>`] : []),
        ...(item.action
          ? [
              `<p style="${LINE}">${linked(item.action, item.href, theme.link)}</p>`
            ]
          : [])
      ].join('')
      const image = pictured
        ? `<td class="${ITEM_IMAGE_CLASS}" width="${THUMBNAIL + 16}" style="width:${THUMBNAIL + 16}px;${padding};vertical-align:top">${thumbnail(item)}</td>`
        : ''
      return `<tr>${image}<td style="${padding};vertical-align:top">${lines}</td></tr>`
    })
    .join('')
}
