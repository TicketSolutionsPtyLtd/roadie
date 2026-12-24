// Plain ESM so the MDX loader can import it as a remark plugin without a build step.
import GithubSlugger from 'github-slugger'
import { toString } from 'mdast-util-to-string'
import { visit } from 'unist-util-visit'

import { captionsOf, previewLayoutOf } from './fence-layout.mjs'

export const LIVE_LANGUAGE = /^(?:tsx|jsx)-live/

const ID = /^[a-z0-9][a-z0-9-]*$/
const OPTION_KEYS = new Set(['id', 'layout', 'gap', 'width'])
const FLAGS = new Set(['eager', 'bleed', 'framed'])
const KNOWN_WORDS = new Intl.ListFormat('en').format([
  ...[...OPTION_KEYS].map((key) => `${key}=`),
  ...FLAGS
])
// A longer column-0 comment is likely an explanation that became a caption.
const MAX_CAPTION_WORDS = 4

export function parseExampleMeta(meta) {
  const words = (meta ?? '').split(/\s+/).filter(Boolean)
  for (const word of words) {
    const known = word.includes('=')
      ? OPTION_KEYS.has(word.split('=')[0])
      : FLAGS.has(word)
    if (!known) {
      throw new Error(
        `Unknown live example option "${word}". Options are ${KNOWN_WORDS}.`
      )
    }
  }
  const idWord = words.find((word) => word.startsWith('id='))
  const id = idWord?.slice(3)
  if (id !== undefined && !ID.test(id)) {
    throw new Error(`Live example id "${id}" must be lowercase kebab-case`)
  }
  return {
    id,
    eager: words.includes('eager'),
    bleed: words.includes('bleed'),
    framed: words.includes('framed'),
    previewLayout: previewLayoutOf(words)
  }
}

function checkCaptions(node) {
  const captions = captionsOf(node.value)
  const [caption] = captions
  if (caption === undefined) return
  const fence = `The fence on line ${node.position?.start.line}`
  const laidOut = /(?:^|\s)layout=/.test(node.meta ?? '')
  if (!laidOut || node.lang.includes('noinline')) {
    throw new Error(
      `Caption comments need an inline live fence with layout=stack or layout=row. ${fence} has {/* ${caption} */} at column 0; add layout= to the fence, or indent the comment if it isn't a caption.`
    )
  }
  const long = captions.find(
    (label) => label.split(/\s+/).length > MAX_CAPTION_WORDS
  )
  if (long !== undefined) {
    throw new Error(
      `A caption names a state in ${MAX_CAPTION_WORDS} words or fewer. ${fence} has {/* ${long} */} at column 0; shorten it, or indent the comment if it explains the code rather than captioning it.`
    )
  }
}

// A palette's root, not its parts, followed by its props up to the next tag.
const PALETTE_ROOT = /<CommandPalette(?:\.Root)?(?=[\s/>])([^<]*)/g
const BINDS_NOTHING = /\bshortcut\s*=\s*\{\s*false\s*\}/

// A palette that binds ⌘K in the page takes it from the docs search (INNO-1640).
function checkShortcut(node, framed) {
  if (framed) return
  for (const [, props] of node.value.matchAll(PALETTE_ROOT)) {
    if (BINDS_NOTHING.test(props)) continue
    throw new Error(
      `A live example's CommandPalette binds ⌘K, which the docs search owns. The fence on line ${node.position?.start.line} mounts one; give it shortcut={false} and open it from a button, or add framed to the fence so it runs in its own frame.`
    )
  }
}

const isLiveFence = (node) =>
  node.type === 'code' && LIVE_LANGUAGE.test(node.lang ?? '')

export function collectLiveExamples(tree) {
  // Explicit ids first, so a generated id never takes one declared further down.
  const used = new Set()
  visit(tree, (node) => {
    if (!isLiveFence(node)) return
    const { id } = parseExampleMeta(node.meta)
    if (id === undefined) return
    if (used.has(id)) {
      throw new Error(`Live example id "${id}" is used twice on one page`)
    }
    used.add(id)
  })

  const slugger = new GithubSlugger()
  const examples = []
  let anchor
  let heading

  visit(tree, (node) => {
    if (node.type === 'heading') {
      heading = toString(node)
      anchor = slugger.slug(heading)
      return
    }
    if (!isLiveFence(node)) return

    const meta = parseExampleMeta(node.meta)
    checkCaptions(node)
    checkShortcut(node, meta.framed)
    let id = meta.id
    if (id === undefined) {
      const base = anchor ?? 'example'
      id = base
      for (let n = 2; used.has(id); n++) id = `${base}-${n}`
      used.add(id)
    }
    examples.push({
      id,
      anchor,
      heading,
      language: node.lang,
      code: node.value,
      eager: meta.eager,
      bleed: meta.bleed,
      framed: meta.framed,
      previewLayout: meta.previewLayout,
      node
    })
  })

  return examples
}

/** `components/number-field` for `…/src/app/components/number-field/page.mdx`; undefined for anything that isn't a page. */
export function pageSlugOf(path) {
  const match = /[\\/]src[\\/]app[\\/](.+)[\\/]page\.mdx$/.exec(path ?? '')
  return match?.[1].split(/[\\/]/).join('/')
}

export const exampleHref = (page, id) => `/examples/${page}/${id}/`

/** Tags each live fence's `<code>` with its example id, page, and preview layout, read by `CodePreview`. */
export default function remarkLiveExamples() {
  return (tree, file) => {
    const page = pageSlugOf(file.path)
    for (const {
      id,
      eager,
      framed,
      previewLayout,
      node
    } of collectLiveExamples(tree)) {
      node.data ??= {}
      node.data.hProperties = {
        ...node.data.hProperties,
        'data-example-id': id,
        ...(page && { 'data-example-page': page }),
        ...(eager && { 'data-example-eager': '' }),
        ...(framed && { 'data-example-framed': '' }),
        ...(previewLayout && { 'data-preview-layout': previewLayout })
      }
    }
  }
}
