/// <reference types="node" />
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

// A rule in one of Tailwind's layers loses to a consumer's utility class, as
// Roadie's own classes do. An unlayered rule beats every class, so each one
// says why. Keys match the start of a rule's selector or at-rule; end one with
// ' {' to match that selector alone.
const UNLAYERED: Record<string, Record<string, string>> = {
  'charts.css': {
    '@media (scripting: none)':
      "Shows the server drawing over ChartPlot's opacity-0 class"
  },
  'data-table.css': {
    "[data-slot='data-table'] tr:is([data-linked], [data-group])":
      "A linked row's press and a pinned title's overlay must beat is-interactive-within's"
  },
  'editor.css': {
    '[data-email] > ':
      "An email's block spacing must beat Prose's scoped flow, which wins a tie in the components layer",
    ":is([data-email], [data-email] :is([data-type='section'], [data-type='column'])) >":
      "An email's block spacing must beat Prose's scoped flow, which wins a tie in the components layer",
    '[data-email], ':
      "The email's marks must beat the intent-* class a filled section takes",
    '[data-email] {':
      "The email's padding must beat the text's padding classes",
    '@container email-frame':
      "The grip and add button on a phone must beat their btn class's",
    "[data-email] [data-type='button'].emphasis-":
      'An email button must beat the emphasis-* class it restyles',
    "[data-email] [data-type='button'] {":
      "An email button's theme radius must beat its rounded-* class",
    "[data-email] [data-type='section']:is(.emphasis-subtle, .emphasis-strong)":
      'A filled band must beat the emphasis-* class it restyles',
    "[data-email] [data-type='section'][data-look='page'] {":
      "A page section's colour must beat the filled band's rule, which is unlayered too",
    "[data-preset='email']:not([data-emphasis='subtler']) > [data-slot='editor-content'] {":
      "The email canvas's page colour and corners must beat the classes Editor.Content takes",
    "[data-email] [data-slot='editor-variable']":
      "A merge tag's chip must beat the Badge's intent-* class",
    '[data-email] .ProseMirror-gapcursor:not(:first-child):after':
      "The gap cursor's line must beat the one Tiptap injects unlayered",
    "[data-email] [data-type='spacer'] + .ProseMirror-gapcursor:after":
      "The gap cursor's line must beat the one Tiptap injects unlayered",
    "[data-email] :is([data-app-block], [data-look='page']) + .ProseMirror-gapcursor":
      "The gap cursor's line must beat the one Tiptap injects unlayered",
    "[data-slot='editor'][aria-invalid='true']":
      "An invalid boxed editor's fill and edge must beat emphasis-field's",
    "[data-slot='editor'][data-emphasis='subtler']":
      "An invalid boxless editor's edge must beat the text's inset classes and the email's padding",
    "[data-slot='editor-content'] .ProseMirror-gapcursor":
      "The gap cursor's line must beat the one Tiptap injects unlayered"
  },
  'records-pane.css': {
    ':is(': "Hands a pane's inset to a table's frame over the frame's own zero"
  }
}

// These at-rules declare things rather than style elements.
const DECLARES =
  /^@(property|keyframes|utility|custom-variant|theme|font-face)\b/
const LAYER = /^@layer (base|components|utilities)$/

const here = import.meta.dirname ?? join(process.cwd(), 'src/css')
const SHEETS = [
  ...readdirSync(here)
    .filter((file) => file.endsWith('.css') && file !== 'components.css')
    .map((file) => join(here, file)),
  join(here, '../../../charts/src/css/charts.css'),
  join(here, '../../../editor/src/css/editor.css')
]

/** Each top-level rule outside Tailwind's layers, and each import without one. */
function unlayered(css: string) {
  const source = css
    .replace(/\/\*[\s\S]*?\*\//g, '')
    // Braces and semicolons inside a string aren't the sheet's structure.
    .replace(/(['"])(?:\\.|(?!\1).)*\1/g, (string) =>
      string.replace(/[{};]/g, ' ')
    )
  const found: string[] = []
  let start = 0
  let index = 0
  while (index < source.length) {
    const char = source[index]
    if (char === ';') {
      const statement = source.slice(start, index).trim()
      if (statement.startsWith('@import') && !/\blayer\(/.test(statement))
        found.push(statement)
      start = index + 1
    }
    if (char === '{') {
      let depth = 1
      let end = index + 1
      while (depth > 0 && end < source.length) {
        if (source[end] === '{') depth++
        if (source[end] === '}') depth--
        end++
      }
      const prelude = source.slice(start, index).trim().replace(/\s+/g, ' ')
      if (!LAYER.test(prelude) && !DECLARES.test(prelude)) found.push(prelude)
      start = index = end
      continue
    }
    index++
  }
  return found
}

describe('component sheets sit in a named layer', () => {
  it.each(SHEETS.map((path) => [path.split('/').at(-1)!, path]))(
    '%s layers every rule, or says why not',
    (sheet, path) => {
      const allowed = Object.keys(UNLAYERED[sheet] ?? {})
      const unexplained = unlayered(readFileSync(path, 'utf8')).filter(
        (prelude) => !allowed.some((key) => `${prelude} {`.startsWith(key))
      )
      expect(unexplained).toEqual([])
    }
  )
})
