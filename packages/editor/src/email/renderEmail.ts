import type { DomNode, FormatCallback } from 'html-to-text'

import type { StoredEmailContent } from '../schema/emailContent'
import { migrate } from '../schema/value'
import { ITEM_IMAGE_CLASS } from './blockLayouts'
import { type EmailBlocks, type EmailRecipient, resolveBlocks } from './blocks'
import { conditions, textStartingAtWords } from './conditions'
import { type MergeTagOptions, mergeTags, untokenedText } from './mergeTags'
import { mjmlTree } from './mjmlTree'
import { type EmailTheme, emailTheme } from './theme'
import { convert, mjml2html } from './vendor'

export type RenderEmailOptions<Recipient extends object = EmailRecipient> =
  MergeTagOptions & {
    /** An app's brand kit, over `defaultEmailTheme`. HTML ignores it. */
    theme?: Partial<EmailTheme>
    /**
     * A resolver for each of the app's blocks, by node name, which fills the
     * block from its stored inputs when the email renders. A block with no
     * resolver is left out.
     */
    blocks?: EmailBlocks<Recipient>
    /**
     * Who this render is for, passed to each block's resolver, so a block with
     * no fixed input, such as their next event, fills per recipient.
     */
    recipient?: Recipient
  }

export type RenderedEmail = {
  /** A whole HTML page, table-based and inline-styled for mail clients. */
  html: string
  /**
   * The plain-text part, from the same content. A linked image is its alt
   * text and link, or its link alone with no alt text; any other image is
   * left out.
   */
  text: string
}

/**
 * Renders a saved email. A design is read into the email preset first; HTML
 * is sent as written, with a plain-text part. Run it on your server: it
 * carries MJML, about 170 KB gzipped.
 *
 * In a design, each variable is written as its token in `syntax`, from
 * `variables`, for the sending system to fill, or with `values` as its value
 * for a preview, or its fallback without one. A Liquid token of one output
 * takes the fallback as its `default`; the `ae` syntax has none, so an AE
 * token drops its fallback. A preview leaves out a button whose label fills
 * to nothing, which would be a link with no name. Throws on a variable
 * `variables` doesn't list, or one with no token in `syntax`. HTML's merge
 * tags are already tokens, so it ignores these options.
 *
 * A block with a `showWhen` rule is wrapped in a Liquid `if` with
 * `syntax: 'liquid'`, or shown only when its rule holds with `values`.
 * Throws on a rule in the `ae` syntax, which has no conditions, on a rule
 * naming a variable `variables` doesn't list or whose Liquid token isn't a
 * plain variable, and on a value a Liquid string can't hold.
 *
 * An app's block is filled by its resolver in `blocks`, given its stored
 * attrs and `{ recipient, values, syntax }`; every resolver runs at once.
 * It returns a layout's data, which Roadie draws in the theme, or MJML's JSON.
 * Either is escaped, as text, except an `mj-raw` node's content. Throws when
 * a resolver does, or returns a layout tag such as `mj-section`.
 */
export async function renderEmail<Recipient extends object = EmailRecipient>(
  content: StoredEmailContent,
  {
    theme,
    blocks = {},
    recipient,
    ...options
  }: RenderEmailOptions<Recipient> = {}
): Promise<RenderedEmail> {
  if (content?.kind === 'html') {
    if (typeof content.html !== 'string') {
      throw new TypeError('An HTML email needs its html as a string.')
    }
    return { html: content.html, text: plainText(content.html) }
  }
  if (content?.kind !== 'design') {
    throw new TypeError(
      `Unknown email kind ${JSON.stringify((content as { kind?: unknown })?.kind)}; expected 'design' or 'html'.`
    )
  }
  const { doc } = migrate(content.value, 'email', {
    customBlocks: Object.keys(blocks)
  })
  const resolved = await resolveBlocks(doc, blocks, {
    recipient,
    values: options.values,
    syntax: options.syntax
  })
  const { tag, linkTag, hold, fill } = mergeTags(options)
  const tree = mjmlTree(doc, {
    theme: emailTheme(theme),
    tag,
    linkTag,
    hold,
    showsWhen: conditions(options, hold),
    resolved
  })
  // Strict, since a tree MJML refuses is a resolver's mistake or Roadie's bug,
  // never the author's.
  const { html } = await mjml2html(tree, {
    validationLevel: 'strict',
    fonts: {},
    keepComments: false
  }).catch((error: unknown) => {
    const filled = [...new Set([...resolved.keys()].map(({ type }) => type))]
    if (filled.length === 0) throw error
    throw new Error(
      `MJML refused the email. Check what the resolver for ${filled.join(' or ')} returned: ${error instanceof Error ? error.message : String(error)}`,
      { cause: error }
    )
  })
  return {
    html: fill(html, 'html'),
    text: textStartingAtWords(fill(untokenedText(plainText(html)), 'text'))
  }
}

// Headings keep their case, or a merge tag in one stops matching its variable.
const HEADINGS = ['h1', 'h2', 'h3', 'h4', 'h5', 'h6'].map((selector) => ({
  selector,
  options: { uppercase: false }
}))

// The root's parent is null, though the types say undefined.
const isInLink = (node: DomNode | null | undefined): boolean =>
  node != null && (node.name === 'a' || isInLink(node.parent))

// A linked image's alt text names its link, and with none or a blank one
// the link stands alone, so it stays reachable; any other image is left out.
const altInLink: FormatCallback = (elem, _walk, builder) => {
  const alt: unknown = elem.attribs?.alt
  if (typeof alt === 'string' && isInLink(elem.parent)) builder.addInline(alt)
}

// A spacer's hair space would otherwise leave lines of whitespace.
function plainText(html: string) {
  return convert(html, {
    wordwrap: 78,
    formatters: { altInLink },
    selectors: [
      ...HEADINGS,
      { selector: 'img', format: 'altInLink' },
      // The preheader, which inboxes read from the HTML only.
      { selector: 'div[style*="display:none"]', format: 'skip' },
      // A layout table's cells are columns, not words of one line.
      { selector: 'td', format: 'paragraph' },
      // An item's title follows its image, with the same name and link.
      { selector: `td.${ITEM_IMAGE_CLASS}`, format: 'skip' },
      { selector: 'th', format: 'paragraph' },
      { selector: 'a', options: { hideLinkHrefIfSameAsText: true } }
    ]
  })
    .replace(/[^\S\n]+$/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/^\n+|\n+$/g, '')
}
