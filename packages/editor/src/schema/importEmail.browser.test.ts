import { describe, expect, it } from 'vitest'

import { type MjmlNode, mjmlTree } from '../email/mjmlTree'
import { defaultEmailTheme } from '../email/theme'
import {
  type EditorVariable,
  type JSONContent,
  emailSourceFormat,
  importEmail,
  migrate
} from './index'

const text = (value: string, marks?: JSONContent['marks']): JSONContent => ({
  type: 'text',
  text: value,
  ...(marks && { marks })
})
const paragraph = (...content: JSONContent[]): JSONContent => ({
  type: 'paragraph',
  content
})
const variable = (key: string, fallback?: string): JSONContent => ({
  type: 'variable',
  attrs: { key, ...(fallback && { fallback }) }
})

const variables: EditorVariable[] = [
  {
    key: 'first_name',
    label: 'First name',
    tokens: { ae: '#FirstName#', liquid: '{{ customer.first_name }}' }
  },
  {
    key: 'unsubscribe_url',
    label: 'Unsubscribe page',
    kind: 'url',
    tokens: { ae: '#OptOut#', liquid: '{{ unsubscribe_url }}' }
  }
]

const mjml = (body: string, head = '') =>
  `<mjml>${head && `<mj-head>${head}</mj-head>`}<mj-body>${body}</mj-body></mjml>`

const blocks = (source: string) =>
  importEmail(source, { variables }).value.doc.content

describe('emailSourceFormat', () => {
  it.each([
    ['an mjml root', '<mjml><mj-body></mj-body></mjml>', 'mjml'],
    ['an mjml root in capitals', '<MJML></MJML>', 'mjml'],
    [
      'an mjml root after a declaration and a comment',
      '﻿ <?xml version="1.0"?>\n<!-- Promo -->\n<mjml></mjml>',
      'mjml'
    ],
    ['a whole page', '<!doctype html><html><body>Hi</body></html>', 'html'],
    ['a fragment', '<p>Hi</p>', 'html'],
    ['plain text', 'Doors 7pm', 'html'],
    [
      'html between comments before mjml',
      '<!-- a --><p>Hi</p><!-- b --><mjml></mjml>',
      'html'
    ],
    ['unclosed comments', `<!--${'?><!--'.repeat(10_000)}`, 'html'],
    ['unclosed processing instructions', `<?${'--><?'.repeat(10_000)}`, 'html']
  ])('reads %s', (_, source, format) => {
    expect(emailSourceFormat(source)).toBe(format)
  })
})

describe('importEmail from MJML', () => {
  it('reads a one-column section as blocks at the top', () => {
    const imported = importEmail(
      mjml(`<mj-section><mj-column>
        <mj-image src="https://cdn.oztix.com.au/hero.jpg" alt="The crowd" width="300px" />
        <mj-text><h2>Doors 7pm</h2><p>All <strong>ages</strong></p></mj-text>
        <mj-button href="https://www.oztix.com.au/tickets">Get tickets</mj-button>
        <mj-spacer height="40px" />
        <mj-divider />
      </mj-column></mj-section>`)
    )

    expect(imported.format).toBe('mjml')
    expect(imported.value.doc.content).toEqual([
      {
        type: 'image',
        attrs: {
          src: 'https://cdn.oztix.com.au/hero.jpg',
          alt: 'The crowd',
          width: 300
        }
      },
      {
        type: 'heading',
        attrs: { level: 2 },
        content: [text('Doors 7pm')]
      },
      paragraph(text('All '), text('ages', [{ type: 'bold' }])),
      {
        type: 'button',
        attrs: { href: 'https://www.oztix.com.au/tickets' },
        content: [text('Get tickets')]
      },
      { type: 'spacer', attrs: { height: 40 } },
      { type: 'horizontalRule' }
    ])
    expect(imported.dropped).toEqual([])
    expect(imported.restyled).toEqual({ styles: 0, tables: 0 })
  })

  it('keeps a 24px spacer row that opens an email but doesn’t close one', () => {
    const space =
      '<mj-section><mj-column><mj-spacer height="24px" /></mj-column></mj-section>'
    expect(
      blocks(
        mjml(
          `${space}<mj-section><mj-column><mj-text>Doors 7pm</mj-text></mj-column></mj-section>`
        )
      )
    ).toEqual([
      { type: 'spacer', attrs: { height: 24 } },
      paragraph(text('Doors 7pm'))
    ])
  })

  it('reads two to four columns as columns', () => {
    expect(
      blocks(
        mjml(`<mj-section>
          <mj-column><mj-text>Doors</mj-text></mj-column>
          <mj-group><mj-column><mj-text>7pm</mj-text></mj-column><mj-column><mj-text>All ages</mj-text></mj-column></mj-group>
        </mj-section>`)
      )
    ).toEqual([
      {
        type: 'columns',
        content: [
          { type: 'column', content: [paragraph(text('Doors'))] },
          { type: 'column', content: [paragraph(text('7pm'))] },
          { type: 'column', content: [paragraph(text('All ages'))] }
        ]
      }
    ])
  })

  it('reads a wrapper as a section, and a hero as one', () => {
    expect(
      blocks(
        mjml(`<mj-wrapper>
          <mj-section><mj-column><mj-text>Doors</mj-text></mj-column></mj-section>
          <mj-section><mj-column><mj-text>7pm</mj-text></mj-column><mj-column><mj-text>9pm</mj-text></mj-column></mj-section>
        </mj-wrapper>
        <mj-hero><mj-text>All ages</mj-text></mj-hero>`)
      )
    ).toEqual([
      {
        type: 'section',
        content: [
          paragraph(text('Doors')),
          {
            type: 'columns',
            content: [
              { type: 'column', content: [paragraph(text('7pm'))] },
              { type: 'column', content: [paragraph(text('9pm'))] }
            ]
          }
        ]
      },
      { type: 'section', content: [paragraph(text('All ages'))] }
    ])
  })

  it('reads a button’s alignment and full width', () => {
    expect(
      blocks(
        mjml(`<mj-section><mj-column>
          <mj-button href="https://www.oztix.com.au" align="center">Centred</mj-button>
          <mj-button href="https://www.oztix.com.au" width="100%" align="left">Full</mj-button>
        </mj-column></mj-section>`)
      )
    ).toEqual([
      {
        type: 'button',
        attrs: { href: 'https://www.oztix.com.au', align: 'center' },
        content: [text('Centred')]
      },
      {
        type: 'button',
        attrs: { href: 'https://www.oztix.com.au', fullWidth: true },
        content: [text('Full')]
      }
    ])
  })

  it('sets an mj-text’s paragraphs small at 14px or less', () => {
    expect(
      blocks(
        mjml(`<mj-section><mj-column>
          <mj-text font-size="12px"><p>Legal</p><h2>Lineup</h2></mj-text>
          <mj-text font-size="14px" align="center"><p>Unsubscribe</p></mj-text>
          <mj-text font-size="15px"><p>Gates 11am</p></mj-text>
          <mj-text font-size="1em"><p>All ages</p></mj-text>
        </mj-column></mj-section>`)
      )
    ).toEqual([
      { ...paragraph(text('Legal')), attrs: { size: 'small' } },
      { type: 'heading', attrs: { level: 2 }, content: [text('Lineup')] },
      {
        ...paragraph(text('Unsubscribe')),
        attrs: { align: 'center', size: 'small' }
      },
      paragraph(text('Gates 11am')),
      paragraph(text('All ages'))
    ])
  })

  it('reports what it drops, keeping text', () => {
    const imported = importEmail(
      mjml(
        `<mj-section background-color="#000"><mj-column>
          <mj-image src="http://cdn.oztix.com.au/old.jpg" />
          <mj-image src="https://cdn.oztix.com.au/poster.jpg" href="https://www.oztix.com.au" />
          <mj-text color="#e00" font-size="20px">Sold <span style="color:red">out</span></mj-text>
          <mj-table><tr><td>Doors</td><td>7pm</td></tr></mj-table>
          <mj-accordion><mj-accordion-element><mj-accordion-title>Parking</mj-accordion-title><mj-accordion-text>On site</mj-accordion-text></mj-accordion-element></mj-accordion>
        </mj-column></mj-section>`,
        '<mj-preview>Two weeks to go</mj-preview><mj-style>.x { color: red }</mj-style>'
      )
    )

    expect(imported.value.doc.attrs).toEqual({ preheader: 'Two weeks to go' })
    expect(imported.dropped).toEqual([
      { kind: 'image', src: 'http://cdn.oztix.com.au/old.jpg' },
      { kind: 'element', tag: 'mj-accordion' }
    ])
    // The sheet, the section, the text block and its span.
    expect(imported.restyled).toEqual({ styles: 4, tables: 1 })
    expect(imported.value.doc.content).toEqual([
      {
        type: 'image',
        attrs: {
          src: 'https://cdn.oztix.com.au/poster.jpg',
          alt: '',
          width: null,
          href: 'https://www.oztix.com.au'
        }
      },
      paragraph(text('Sold out')),
      paragraph(text('Doors')),
      paragraph(text('7pm')),
      paragraph(text('Parking')),
      paragraph(text('On site'))
    ])
  })

  it('reads an image’s link to a link variable’s token as that variable', () => {
    const imported = importEmail(
      mjml(
        '<mj-section><mj-column><mj-image src="https://cdn.oztix.com.au/a.jpg" href="{{ unsubscribe_url }}" /></mj-column></mj-section>'
      ),
      { variables }
    )

    expect(imported.dropped).toEqual([])
    expect(imported.value.doc.content).toEqual([
      {
        type: 'image',
        attrs: {
          src: 'https://cdn.oztix.com.au/a.jpg',
          alt: '',
          width: null,
          variable: 'unsubscribe_url'
        }
      }
    ])
  })

  it('reports an image’s link an email can’t open once, keeping the image', () => {
    const imported = importEmail(
      mjml(
        '<mj-section><mj-column><mj-image src="https://cdn.oztix.com.au/a.jpg" href="javascript:alert(1)" /></mj-column></mj-section>'
      )
    )

    expect(imported.dropped).toEqual([
      { kind: 'link', src: 'javascript:alert(1)' }
    ])
    expect(imported.value.doc.content).toEqual([
      {
        type: 'image',
        attrs: { src: 'https://cdn.oztix.com.au/a.jpg', alt: '', width: null }
      }
    ])
  })

  it('reads a protocol-relative image as https, as HTML does', () => {
    const imported = importEmail(
      mjml(
        '<mj-section><mj-column><mj-image src="//cdn.oztix.com.au/hero.jpg" /></mj-column></mj-section>'
      )
    )

    expect(imported.dropped).toEqual([])
    expect(imported.value.doc.content).toEqual([
      {
        type: 'image',
        attrs: {
          src: 'https://cdn.oztix.com.au/hero.jpg',
          alt: '',
          width: null
        }
      }
    ])
  })

  it('reads a button with no address a mail client opens as its own line', () => {
    const imported = importEmail(
      mjml(`<mj-section><mj-column>
        <mj-button href="/tickets">Get tickets</mj-button>
        <mj-button>Doors 7pm</mj-button>
        <mj-button href="#FirstName#">Hi</mj-button>
        <mj-button href="#OptOut#">Unsubscribe</mj-button>
      </mj-column></mj-section>`),
      { variables }
    )

    expect(imported.dropped).toEqual([
      { kind: 'element', tag: 'mj-button' },
      { kind: 'element', tag: 'mj-button' },
      { kind: 'element', tag: 'mj-button' }
    ])
    expect(imported.value.doc.content).toEqual([
      paragraph(
        text('Get tickets', [{ type: 'link', attrs: { href: '/tickets' } }])
      ),
      paragraph(text('Doors 7pm')),
      paragraph(text('Hi', [{ type: 'link', attrs: { href: '#FirstName#' } }])),
      {
        type: 'button',
        attrs: { variable: 'unsubscribe_url' },
        content: [text('Unsubscribe')]
      }
    ])
  })

  it('reads a navbar and social links as a line of links', () => {
    const link = (href: string) => [{ type: 'link', attrs: { href } }]
    expect(
      blocks(
        mjml(`<mj-section><mj-column>
          <mj-navbar><mj-navbar-link href="https://www.oztix.com.au/events">Events</mj-navbar-link><mj-navbar-link href="https://www.oztix.com.au/help">Help</mj-navbar-link></mj-navbar>
          <mj-social><mj-social-element name="instagram" href="https://instagram.com/oztix">Instagram</mj-social-element></mj-social>
        </mj-column></mj-section>`)
      )
    ).toEqual([
      paragraph(
        text('Events', link('https://www.oztix.com.au/events')),
        text(' · '),
        text('Help', link('https://www.oztix.com.au/help'))
      ),
      paragraph(text('Instagram', link('https://instagram.com/oztix')))
    ])
  })

  it('reads merge tags in text, a button’s label and its link', () => {
    expect(
      blocks(
        mjml(`<mj-section><mj-column>
          <mj-text>Hi {{customer.first_name | default: "there"}}, and #FirstName#</mj-text>
          <mj-button href="{{ unsubscribe_url }}">Bye {{ customer.first_name }}</mj-button>
        </mj-column></mj-section>`)
      )
    ).toEqual([
      paragraph(
        text('Hi '),
        variable('first_name', 'there'),
        text(', and '),
        variable('first_name')
      ),
      {
        type: 'button',
        attrs: { variable: 'unsubscribe_url' },
        content: [text('Bye '), variable('first_name')]
      }
    ])
  })

  it('reads back what the email renderer writes', () => {
    const doc: JSONContent = {
      type: 'doc',
      content: [
        {
          type: 'image',
          attrs: {
            src: 'https://cdn.oztix.com.au/hero.jpg',
            alt: 'Hero',
            width: 600
          }
        },
        {
          type: 'section',
          content: [
            {
              type: 'heading',
              attrs: { level: 2 },
              content: [text('Doors 7pm')]
            },
            paragraph(text('Hi '), variable('first_name', 'there'), text('.')),
            {
              type: 'button',
              attrs: { href: 'https://www.oztix.com.au', align: 'center' },
              content: [text('Get tickets')]
            },
            {
              type: 'columns',
              content: [
                { type: 'column', content: [paragraph(text('Doors'))] },
                { type: 'column', content: [paragraph(text('7pm'))] }
              ]
            }
          ]
        },
        { type: 'spacer', attrs: { height: 48 } },
        { type: 'horizontalRule' },
        paragraph(
          text('Unsubscribe', [
            { type: 'link', attrs: { variable: 'unsubscribe_url' } }
          ])
        )
      ]
    }
    const tokens: Record<string, string> = {
      first_name: '{{ customer.first_name | default: "there" }}',
      unsubscribe_url: '{{ unsubscribe_url }}'
    }
    const tree = mjmlTree(doc, {
      theme: defaultEmailTheme,
      tag: ({ key }) => tokens[String(key)]!,
      linkTag: (key) => tokens[key],
      showsWhen: () => true,
      hold: ({ html }) => html
    })

    const imported = importEmail(asMjml(tree), { variables })

    expect(imported.value.doc).toEqual(
      migrate({ version: 1, preset: 'email', doc }, 'email').doc
    )
    expect(imported.dropped).toEqual([])
    expect(imported.unknownMergeTags).toEqual([])
  })

  it('reads back an image’s link and alignment, centred and small text, and column widths and order', () => {
    const doc: JSONContent = {
      type: 'doc',
      content: [
        {
          type: 'image',
          attrs: {
            src: 'https://cdn.oztix.com.au/hero.jpg',
            alt: 'Hero',
            width: 300,
            align: 'right',
            href: 'https://www.oztix.com.au'
          }
        },
        { ...paragraph(text('Gates 11am')), attrs: { align: 'center' } },
        {
          ...paragraph(text('Unsubscribe')),
          attrs: { align: 'center', size: 'small' }
        },
        {
          type: 'heading',
          attrs: { level: 2, align: 'center' },
          content: [text('Lineup')]
        },
        ...(['wide-left', 'wide-right'] as const).map((layout) => ({
          type: 'columns',
          attrs: { layout, stack: 'reverse' },
          content: [
            { type: 'column', content: [paragraph(text('Poster'))] },
            { type: 'column', content: [paragraph(text('Details'))] }
          ]
        }))
      ]
    }
    const tree = mjmlTree(doc, {
      theme: defaultEmailTheme,
      tag: () => '',
      linkTag: () => undefined,
      showsWhen: () => true,
      hold: ({ html }) => html
    })

    const imported = importEmail(asMjml(tree))

    expect(imported.value.doc).toEqual(
      migrate({ version: 1, preset: 'email', doc }, 'email').doc
    )
    expect(imported.dropped).toEqual([])
  })
})

describe('importEmail from MJML that isn’t tidy XML', () => {
  const column = (body: string) =>
    mjml(`<mj-section><mj-column>${body}</mj-column></mj-section>`)

  it.each([
    [
      'a > inside a quoted attribute',
      '<mj-divider css-class="a>b" /><mj-text>Doors 7pm</mj-text>',
      [{ type: 'horizontalRule' }, paragraph(text('Doors 7pm'))]
    ],
    [
      'a quote inside an unquoted attribute',
      '<mj-text css-class=don\'t>Doors 7pm</mj-text><mj-spacer height="40px" /><mj-divider />',
      [
        paragraph(text('Doors 7pm')),
        { type: 'spacer', attrs: { height: 40 } },
        { type: 'horizontalRule' }
      ]
    ],
    [
      'a quote inside an unquoted attribute, before a quoted one',
      "<mj-text css-class=don't>Doors 7pm</mj-text><mj-divider /><mj-text css-class='a'>All ages</mj-text>",
      [
        paragraph(text('Doors 7pm')),
        { type: 'horizontalRule' },
        paragraph(text('All ages'))
      ]
    ],
    [
      'a < inside its tag',
      '<mj-divider <mj-spacer height="8px" /><mj-text>Doors 7pm</mj-text>',
      [{ type: 'horizontalRule' }, paragraph(text('Doors 7pm'))]
    ]
  ])('closes a self-closed element by %s', (_, body, expected) => {
    expect(blocks(column(body))).toEqual(expected)
  })

  it('counts a self-closed mj-table as a table, and reads on past it', () => {
    const imported = importEmail(
      column('<mj-table /><mj-text>Doors 7pm</mj-text>')
    )

    expect(imported.restyled.tables).toBe(1)
    expect(imported.value.doc.content).toEqual([paragraph(text('Doors 7pm'))])
  })

  it('reads the rows of an mj-table with a > inside a quoted attribute', () => {
    const imported = importEmail(
      column(
        '<mj-table css-class="a>b"><tr><td>Doors</td><td>7pm</td></tr></mj-table>'
      )
    )

    expect(imported.restyled.tables).toBe(1)
    expect(imported.value.doc.content).toEqual([
      paragraph(text('Doors')),
      paragraph(text('7pm'))
    ])
  })

  it('reads no table from an element whose name only starts with mj-table', () => {
    const imported = importEmail(
      column('<mj-table-x><p>Doors 7pm</p></mj-table-x>')
    )

    expect(imported.restyled.tables).toBe(0)
    expect(imported.value.doc.content).toEqual([paragraph(text('Doors 7pm'))])
  })

  it.each([
    ['elements that never close', '<mj-- '.repeat(20_000)],
    ['double-quoted attributes', `<mj-- !="${'" <mj-- !="'.repeat(20_000)}`],
    ['single-quoted attributes', `<mj-- !='${"' <mj-- !='".repeat(20_000)}`],
    ['unquoted attributes', `<mj-- !=${'<mj-- !=!'.repeat(20_000)}`]
  ])('reads %s without stalling', (_, body) => {
    const start = performance.now()

    importEmail(column(body))

    expect(performance.now() - start).toBeLessThan(1000)
  })
})

describe('importEmail from HTML', () => {
  const crusader = `<!DOCTYPE html><html><head><title>Promo</title>
    <style>td { font-family: Arial }</style></head>
    <body style="margin:0">
    <div style="display:none;max-height:0">Two weeks to go</div>
    <table width="600" align="center"><tr><td>
      <img src="https://cdn.oztix.com.au/hero.jpg" alt="Hero" width="600">
    </td></tr><tr><td style="padding:24px">
      <h1>Doors 7pm</h1>
      <p>Hi #FirstName#, see you there.</p>
      <p><a href="#OptOut#">Unsubscribe</a> or reply to #Promoter#.</p>
    </td></tr></table></body></html>`

  it('keeps a table layout’s images and text, and reads its merge tags', () => {
    const imported = importEmail(crusader, { variables })

    expect(imported.format).toBe('html')
    expect(imported.value.doc.content).toEqual([
      {
        type: 'image',
        attrs: {
          src: 'https://cdn.oztix.com.au/hero.jpg',
          alt: 'Hero',
          width: 600
        }
      },
      { type: 'heading', attrs: { level: 2 }, content: [text('Doors 7pm')] },
      paragraph(text('Hi '), variable('first_name'), text(', see you there.')),
      paragraph(
        text('Unsubscribe', [
          { type: 'link', attrs: { variable: 'unsubscribe_url' } }
        ]),
        text(' or reply to #Promoter#.')
      )
    ])
  })

  it('reports hidden text, styles, tables and unknown merge tags', () => {
    const { dropped, restyled, unknownMergeTags } = importEmail(crusader, {
      variables
    })

    expect(dropped).toEqual([])
    // The sheet, the body and the cell; the preheader goes with its text.
    expect(restyled).toEqual({ styles: 3, tables: 1 })
    expect(unknownMergeTags).toEqual(['#Promoter#'])
  })

  it('keeps the first hidden text as the preheader, without its padding', () => {
    const imported = importEmail(
      '<div style="display:none">Two weeks to go&zwnj;&nbsp;&#847; &zwnj;&nbsp;</div><p>Doors</p><div hidden>Tracking</div>'
    )
    expect(imported.value.doc.attrs).toEqual({ preheader: 'Two weeks to go' })
    expect(imported.dropped).toEqual([{ kind: 'hidden' }])
  })

  it('drops hidden text after the email’s own as no preheader', () => {
    const imported = importEmail(
      '<p>Doors 7pm</p><div style="display:none">Shop the app</div>'
    )
    expect(imported.value.doc.attrs).toBeUndefined()
    expect(imported.dropped).toEqual([{ kind: 'hidden' }])
  })

  it('reads tokens as text without variables, listing each once', () => {
    const imported = importEmail(
      '<p>Hi #FirstName# and {{ x }}, {{ x }} [ViewInBrowserLink] [1]</p>'
    )

    expect(imported.value.doc.content).toEqual([
      paragraph(
        text('Hi #FirstName# and {{ x }}, {{ x }} [ViewInBrowserLink] [1]')
      )
    ])
    expect(imported.unknownMergeTags).toEqual([
      '#FirstName#',
      '{{ x }}',
      '[ViewInBrowserLink]'
    ])
  })

  it.each([
    ['an image', 'https://cdn.oztix.com.au/hero.jpg'],
    ['a protocol-relative image', '//cdn.oztix.com.au/hero.jpg']
  ])('keeps a link around %s as its link', (_, src) => {
    const imported = importEmail(
      `<a href="https://www.oztix.com.au"><img src="${src}" alt="Hero"></a>`
    )

    expect(imported.dropped).toEqual([])
    expect(imported.value.doc.content).toEqual([
      {
        type: 'image',
        attrs: {
          src: 'https://cdn.oztix.com.au/hero.jpg',
          alt: 'Hero',
          width: null,
          href: 'https://www.oztix.com.au'
        }
      }
    ])
  })

  it('keeps a link around an image with spaces around its address', () => {
    const imported = importEmail(
      '<a href=" https://www.oztix.com.au "><img src="https://cdn.oztix.com.au/hero.jpg" alt=""></a>'
    )

    expect(imported.dropped).toEqual([])
    expect(imported.value.doc.content).toEqual([
      {
        type: 'image',
        attrs: {
          src: 'https://cdn.oztix.com.au/hero.jpg',
          alt: '',
          width: null,
          href: 'https://www.oztix.com.au'
        }
      }
    ])
  })

  it('reports only the image when it drops a linked image', () => {
    const imported = importEmail(
      '<p>Doors</p><a href="/tickets"><img src="http://cdn.oztix.com.au/old.jpg" alt=""></a>'
    )

    expect(imported.dropped).toEqual([
      { kind: 'image', src: 'http://cdn.oztix.com.au/old.jpg' }
    ])
  })

  it('keeps a link variable around an image as its link', () => {
    const imported = importEmail(
      '<a href="{{ unsubscribe_url }}"><img src="https://cdn.oztix.com.au/hero.jpg" alt=""></a>',
      { variables }
    )

    expect(imported.dropped).toEqual([])
    expect(imported.value.doc.content).toEqual([
      {
        type: 'image',
        attrs: {
          src: 'https://cdn.oztix.com.au/hero.jpg',
          alt: '',
          width: null,
          variable: 'unsubscribe_url'
        }
      }
    ])
  })

  it('reports a link around an image that an email can’t open, keeping the image', () => {
    const imported = importEmail(
      '<a href="/tickets"><img src="https://cdn.oztix.com.au/hero.jpg" alt=""></a>'
    )

    expect(imported.dropped).toEqual([{ kind: 'link', src: '/tickets' }])
    expect(imported.value.doc.content).toEqual([
      {
        type: 'image',
        attrs: {
          src: 'https://cdn.oztix.com.au/hero.jpg',
          alt: '',
          width: null
        }
      }
    ])
  })

  it('leaves a token inside a longer link as it is', () => {
    expect(
      blocks('<p><a href="https://oztix.com.au/?n=#FirstName#">Tickets</a></p>')
    ).toEqual([
      paragraph(
        text('Tickets', [
          {
            type: 'link',
            attrs: { href: 'https://oztix.com.au/?n=#FirstName#' }
          }
        ])
      )
    ])
  })
})

describe('importEmail reads an HTML email’s buttons', () => {
  const TICKETS = 'https://www.oztix.com.au/ochre-kite-weekender'
  const buttonOf = (
    attrs: Record<string, unknown> = {},
    label = 'Get tickets'
  ) => ({
    type: 'button',
    attrs: { href: TICKETS, ...attrs },
    content: [text(label)]
  })

  it.each([
    [
      'padded',
      `<p><a href="${TICKETS}" style="padding:12px 20px;background:#5f270f">Get tickets</a></p>`
    ],
    [
      'inline-block',
      `<div><a href="${TICKETS}" style="display: inline-block; background-color: #5f270f">Get tickets</a></div>`
    ],
    [
      'in a padded cell',
      `<table><tr><td style="padding:12px 24px" bgcolor="#5f270f"><a href="${TICKETS}">Get tickets</a></td></tr></table>`
    ]
  ])('reads a %s link alone on its line as a button', (_, source) => {
    expect(blocks(source)).toEqual([buttonOf()])
  })

  it('keeps a button’s centre or right alignment', () => {
    expect(
      blocks(
        `<div style="text-align:center"><a href="${TICKETS}" style="padding:12px;background:#5f270f">Get tickets</a></div><table><tr><td align="right"><a href="${TICKETS}" style="display:inline-block;border:1px solid #5f270f">Lineup</a></td></tr></table>`
      )
    ).toEqual([
      buttonOf({ align: 'center' }),
      buttonOf({ align: 'right' }, 'Lineup')
    ])
  })

  it.each([
    [
      'beside other text',
      `<p>Doors 7pm. <a href="${TICKETS}" style="padding:4px">Get tickets</a></p>`
    ],
    ['unpadded', `<p><a href="${TICKETS}">Get tickets</a></p>`],
    [
      'padded with zero',
      `<p><a href="${TICKETS}" style="padding:0">Get tickets</a></p>`
    ],
    [
      'to an address an email can’t open',
      `<p><a href="/tickets" style="padding:12px">Get tickets</a></p>`
    ]
  ])('keeps a link %s as a link', (_, source) => {
    expect(blocks(source)?.some((block) => block.type === 'button')).toBe(false)
  })

  it.each([
    [
      'a footer bar’s link',
      '<table width="100%"><tr><td bgcolor="#f4f4f4" style="padding:10px;text-align:center"><a href="https://www.oztix.com.au/view">View this email in your browser</a></td></tr></table>'
    ],
    [
      'a padded nav link',
      '<p><a href="https://www.oztix.com.au/shows" style="display:inline-block;padding:0 12px">Shows</a></p>'
    ]
  ])('keeps %s as a link', (_, source) => {
    expect(blocks(source)?.some((block) => block.type === 'button')).toBe(false)
  })

  it.each([
    [
      'a transparent fill',
      'display:inline-block;padding:4px 10px;background-color:transparent'
    ],
    [
      'a rule on one side',
      'display:inline-block;padding:0 12px;border-right:1px solid #ccc'
    ],
    ['rounded corners only', 'padding:4px 10px;border-radius:4px']
  ])('keeps a nav link with %s as a link', (_, style) => {
    expect(
      blocks(
        `<p><a href="https://www.oztix.com.au/shows" style="${style}">Shows</a></p>`
      )?.some((block) => block.type === 'button')
    ).toBe(false)
  })

  it('keeps a linked image an image, with its link', () => {
    expect(
      blocks(
        '<p><a href="https://www.oztix.com.au" style="display:inline-block;background:#000"><img src="https://cdn.oztix.com.au/logo.png" alt="Oztix"></a></p>'
      )
    ).toEqual([
      {
        type: 'image',
        attrs: {
          src: 'https://cdn.oztix.com.au/logo.png',
          alt: 'Oztix',
          width: null,
          href: 'https://www.oztix.com.au'
        }
      }
    ])
  })

  it('centres a bulletproof button in the cell that centres its table', () => {
    expect(
      blocks(
        `<table width="100%"><tr><td align="center"><table><tr><td bgcolor="#5f270f" style="padding:12px 24px"><a href="${TICKETS}">Get tickets</a></td></tr></table></td></tr></table>`
      )
    ).toEqual([buttonOf({ align: 'center' })])
  })

  it.each([
    ['align', 'align="center" style="padding:12px 24px"'],
    ['text-align', 'style="padding:12px 24px;text-align:center"']
  ])(
    'places a bulletproof button by its table, not by its label’s %s',
    (_, cellAttrs) => {
      expect(
        blocks(
          `<table width="100%"><tr><td align="left"><table><tr><td ${cellAttrs} bgcolor="#5f270f"><a href="${TICKETS}">Get tickets</a></td></tr></table></td></tr></table>`
        )
      ).toEqual([buttonOf()])
    }
  )

  it.each([
    ['after a paragraph', ''],
    ['after a paragraph and a break', '<br>']
  ])('reads a filled link alone %s in its cell as a button', (_, between) => {
    expect(
      blocks(
        `<table><tr><td><p>Doors 7pm</p>${between}<a href="${TICKETS}" style="padding:12px 24px;background:#5f270f">Get tickets</a></td></tr></table>`
      )
    ).toEqual([paragraph(text('Doors 7pm')), buttonOf()])
  })

  it('reads a link styled by its class as a button', () => {
    expect(
      blocks(
        `<style>.btn { padding: 12px 24px; background-color: #5f270f }</style><p><a class="btn" href="${TICKETS}">Get tickets</a></p>`
      )
    ).toEqual([buttonOf()])
  })

  it('reads a class style from a sheet wrapped in an HTML comment', () => {
    expect(
      blocks(
        `<style><!-- .btn { padding: 12px; background: #5f270f } --></style><p><a class="btn" href="${TICKETS}">Get tickets</a></p>`
      )
    ).toEqual([buttonOf()])
  })

  it('lets a link’s own style win over its class’s', () => {
    expect(
      blocks(
        `<style>.btn { padding: 12px; background: #5f270f }</style><p><a class="btn" href="${TICKETS}" style="background: transparent">Get tickets</a></p>`
      )?.some((block) => block.type === 'button')
    ).toBe(false)
  })

  it('reads no button from a class styled only for some screens', () => {
    expect(
      blocks(
        `<style>@media (max-width: 600px) { .btn { padding: 12px; background: #000 } }</style><p><a class="btn" href="${TICKETS}">Get tickets</a></p>`
      )?.some((block) => block.type === 'button')
    ).toBe(false)
  })

  it('reads a button to a link variable', () => {
    expect(
      blocks(
        '<p><a href="#OptOut#" style="padding:12px;background:#eee">Unsubscribe</a></p>'
      )
    ).toEqual([
      {
        type: 'button',
        attrs: { variable: 'unsubscribe_url' },
        content: [text('Unsubscribe')]
      }
    ])
  })
})

describe('importEmail reads an HTML email’s columns', () => {
  const cell = (width: string, body: string) =>
    `<td width="${width}" valign="top">${body}</td>`
  const column = (...content: JSONContent[]) => ({ type: 'column', content })

  it.each([
    ['two halves', ['50%', '50%']],
    ['a third and two thirds', ['33%', '67%']],
    [
      'four quarters by style',
      ['style:25%', 'style:25%', 'style:25%', 'style:25%']
    ]
  ])('reads a row of %s as columns', (_, widths) => {
    const cells = widths.map((width, index) =>
      width.startsWith('style:')
        ? `<td style="width:${width.slice(6)}"><p>Band ${index + 1}</p></td>`
        : cell(width, `<p>Band ${index + 1}</p>`)
    )
    const imported = importEmail(
      `<table width="100%"><tr>${cells.join('')}</tr></table>`,
      {
        variables
      }
    )

    expect(imported.value.doc.content).toEqual([
      {
        type: 'columns',
        content: widths.map((_, index) =>
          column(paragraph(text(`Band ${index + 1}`)))
        )
      }
    ])
    expect(imported.restyled.tables).toBe(0)
  })

  it('keeps a column’s images, headings and buttons', () => {
    expect(
      blocks(
        `<table><tr>${cell('50%', '<img src="https://cdn.oztix.com.au/a.jpg" alt="A"><h3>Ochre Kite</h3>')}${cell('50%', '<a href="https://www.oztix.com.au" style="padding:12px;background:#5f270f">Get tickets</a>')}</tr></table>`
      )
    ).toEqual([
      {
        type: 'columns',
        content: [
          column(
            {
              type: 'image',
              attrs: {
                src: 'https://cdn.oztix.com.au/a.jpg',
                alt: 'A',
                width: null
              }
            },
            {
              type: 'heading',
              attrs: { level: 3 },
              content: [text('Ochre Kite')]
            }
          ),
          column({
            type: 'button',
            attrs: { href: 'https://www.oztix.com.au' },
            content: [text('Get tickets')]
          })
        ]
      }
    ])
  })

  it('keeps the other rows of a layout table around the columns', () => {
    expect(
      blocks(
        `<table><tr><td colspan="2"><p>Lineup</p></td></tr><tr>${cell('50%', '<p>Marri Lane</p>')}${cell('50%', '<p>Dusty Banksia</p>')}</tr></table>`
      )
    ).toEqual([
      paragraph(text('Lineup')),
      {
        type: 'columns',
        content: [
          column(paragraph(text('Marri Lane'))),
          column(paragraph(text('Dusty Banksia')))
        ]
      }
    ])
  })

  it.each([
    ['widths short of 100%', ['40%', '40%']],
    ['one cell', ['100%']],
    ['five cells', ['20%', '20%', '20%', '20%', '20%']],
    ['pixel widths', ['300', '300']]
  ])('reads a row with %s as text, as before', (_, widths) => {
    const imported = importEmail(
      `<table><tr>${widths.map((width, index) => cell(width, `<p>Band ${index + 1}</p>`)).join('')}</tr></table>`
    )
    expect(
      imported.value.doc.content?.some((block) => block.type === 'columns')
    ).toBe(false)
  })

  it('keeps a button in each of two cells in its own column', () => {
    const cellButton = (href: string, label: string) =>
      cell(
        '50%',
        `<a href="${href}" style="padding:12px;background:#5f270f">${label}</a>`
      )
    expect(
      blocks(
        `<table><tr>${cellButton('https://www.oztix.com.au/a', 'Buy')}${cellButton('https://www.oztix.com.au/b', 'Info')}</tr></table>`
      )
    ).toEqual([
      {
        type: 'columns',
        content: [
          column({
            type: 'button',
            attrs: { href: 'https://www.oztix.com.au/a' },
            content: [text('Buy')]
          }),
          column({
            type: 'button',
            attrs: { href: 'https://www.oztix.com.au/b' },
            content: [text('Info')]
          })
        ]
      }
    ])
  })

  it('leaves out a gutter cell between columns', () => {
    expect(
      blocks(
        `<table><tr>${cell('48%', '<p>Marri Lane</p>')}${cell('4%', '&nbsp;')}${cell('48%', '<p>Dusty Banksia</p>')}</tr></table>`
      )
    ).toEqual([
      {
        type: 'columns',
        content: [
          column(paragraph(text('Marri Lane'))),
          column(paragraph(text('Dusty Banksia')))
        ]
      }
    ])
  })

  it('reads a receipt’s rows of paragraphs as text, not columns', () => {
    const content = blocks(
      '<table><tr><td width="70%"><p>GA ticket</p></td><td width="30%"><p>$49.00</p></td></tr><tr><td width="70%"><p>Booking fee</p></td><td width="30%"><p>$4.50</p></td></tr></table>'
    )
    expect(content?.some((block) => block.type === 'columns')).toBe(false)
  })

  it('reads a table with a header row as text, not columns', () => {
    const content = blocks(
      '<table><tr><th width="50%">Show</th><th width="50%">Doors</th></tr><tr><td width="50%"><p>Marri Lane</p></td><td width="50%"><p>7pm</p></td></tr></table>'
    )
    expect(content?.some((block) => block.type === 'columns')).toBe(false)
  })

  it('reads rows of event cards as columns, each row its own', () => {
    const card = (name: string) =>
      cell(
        '50%',
        `<img src="https://cdn.oztix.com.au/${name}.jpg" alt=""><h3>${name}</h3>`
      )
    const content = blocks(
      `<table><tr>${card('a')}${card('b')}</tr><tr>${card('c')}${card('d')}</tr></table>`
    )
    expect(content?.map((block) => block.type)).toEqual(['columns', 'columns'])
  })

  it('reads a receipt’s rows of values as text, not columns', () => {
    const content = blocks(
      '<table><tr><td width="70%">2 × General admission</td><td width="30%">$98.00</td></tr><tr><td width="70%">Booking fee</td><td width="30%">$4.50</td></tr></table>'
    )
    expect(content?.some((block) => block.type === 'columns')).toBe(false)
  })

  it('reads only the outer row of nested layout rows as columns', () => {
    const inner = `<table><tr>${cell('50%', '<p>Inner A</p>')}${cell('50%', '<p>Inner B</p>')}</tr></table>`
    const content = blocks(
      `<table><tr>${cell('50%', inner)}${cell('50%', '<p>Outer B</p>')}</tr></table>`
    )
    expect(content).toEqual([
      {
        type: 'columns',
        content: [
          column(paragraph(text('Inner A')), paragraph(text('Inner B'))),
          column(paragraph(text('Outer B')))
        ]
      }
    ])
  })
})

describe('importEmail with unsafe source', () => {
  it('keeps no script, handler, or javascript: link', () => {
    const imported = importEmail(
      mjml(`<mj-section><mj-column>
        <mj-button href="javascript:alert(1)">Get tickets</mj-button>
        <mj-navbar><mj-navbar-link href="javascript:alert(1)">Home</mj-navbar-link></mj-navbar>
        <mj-image src="https://cdn.oztix.com.au/hero.jpg" onerror="alert(1)" />
        <mj-raw><script>alert(1)</script><a href=" JaVaScRiPt:alert(1)" onclick="alert(1)">Lineup</a></mj-raw>
      </mj-column></mj-section>`)
    )

    expect(imported.value.doc.content).toEqual([
      paragraph(text('Get tickets')),
      paragraph(text('Home')),
      {
        type: 'image',
        attrs: {
          src: 'https://cdn.oztix.com.au/hero.jpg',
          alt: '',
          width: null
        }
      },
      paragraph(text('Lineup'))
    ])
  })

  it('reports a link dropped as unsafe, keeping its text', () => {
    const imported = importEmail(
      mjml(`<mj-section><mj-column>
        <mj-navbar><mj-navbar-link href="javascript:alert(1)">Home</mj-navbar-link></mj-navbar>
        <mj-text><a href="vbscript:msgbox(1)">Lineup</a> <a href="foo:bar">Map</a> <a href="https://www.oztix.com.au">Tickets</a> <a href="/help">Help</a> <a href="#OptOut#">Bye</a></mj-text>
      </mj-column></mj-section>`),
      { variables }
    )

    expect(imported.dropped).toEqual([
      { kind: 'unsafe-link', src: 'javascript:alert(1)' },
      { kind: 'unsafe-link', src: 'vbscript:msgbox(1)' },
      { kind: 'unsafe-link', src: 'foo:bar' }
    ])
    expect(imported.value.doc.content).toEqual([
      paragraph(text('Home')),
      paragraph(
        text('Lineup Map '),
        text('Tickets', [
          { type: 'link', attrs: { href: 'https://www.oztix.com.au' } }
        ]),
        text(' '),
        text('Help', [{ type: 'link', attrs: { href: '/help' } }]),
        text(' '),
        text('Bye', [{ type: 'link', attrs: { variable: 'unsubscribe_url' } }])
      )
    ])
  })

  it('reports a link round an image once, as a link on an image', () => {
    const imported = importEmail(
      '<a href="javascript:alert(1)"><img src="https://cdn.oztix.com.au/hero.jpg" alt=""></a>'
    )

    expect(imported.dropped).toEqual([
      { kind: 'link', src: 'javascript:alert(1)' }
    ])
  })

  it('reports an image on a path of the site, which an email can’t load', () => {
    const imported = importEmail('<p>Doors</p><img src="/poster.jpg" alt="">')

    expect(imported.dropped).toEqual([{ kind: 'image', src: '/poster.jpg' }])
    expect(imported.value.doc.content).toEqual([paragraph(text('Doors'))])
  })

  it('counts a hero’s background as a style, not an image off https', () => {
    const imported = importEmail(
      mjml(
        '<mj-hero background-url="https://cdn.oztix.com.au/hero.jpg"><mj-text>All ages</mj-text></mj-hero>'
      )
    )

    expect(imported.dropped).toEqual([])
    expect(imported.restyled).toEqual({ styles: 1, tables: 0 })
  })

  it('reads no merge tags in a script, and counts a sheet in MJML text', () => {
    const html = importEmail(
      '<p>Hi</p><script>const name = "{{ customer.name }}"</script>'
    )
    const fromMjml = importEmail(
      mjml(
        '<mj-section><mj-column><mj-raw><style>.cta { color: red }</style></mj-raw><mj-text>Hi</mj-text></mj-column></mj-section>'
      )
    )

    expect(html.unknownMergeTags).toEqual([])
    expect(fromMjml.restyled).toEqual({ styles: 1, tables: 0 })
  })

  it('reads an element with many quoted attributes without stalling', () => {
    // Backtracking doubles with each attribute, so 28 took seconds.
    const attrs = ' title="Doors"'.repeat(28)
    const start = performance.now()

    const read = blocks(
      mjml(
        `<mj-section><mj-column><mj-text${attrs}>Doors</mj-text></mj-column></mj-section>`
      )
    )

    expect(performance.now() - start).toBeLessThan(1000)
    expect(read).toEqual([paragraph(text('Doors'))])
  })

  it('reads an element named like an object key as any other', () => {
    expect(
      blocks(
        mjml(
          '<mj-section><mj-column><constructor title="Doors">Doors</constructor></mj-column></mj-section>'
        )
      )
    ).toEqual([paragraph(text('Doors'))])
  })
})

describe('importEmail reads a footer on the page colour', () => {
  // The card holds most of an email.
  const CARD = 'Hi, the gates open at Jumbuck Orchard Park on Saturday.'
  const heading: JSONContent = {
    type: 'heading',
    attrs: { level: 2 },
    content: [text('Doors 7pm')]
  }
  const unsubscribe = text('Unsubscribe', [
    { type: 'link', attrs: { variable: 'unsubscribe_url' } }
  ])
  const footer = (...content: JSONContent[]): JSONContent => ({
    type: 'section',
    attrs: { look: 'page' },
    content
  })
  const small = (...content: JSONContent[]): JSONContent => ({
    ...paragraph(...content),
    attrs: { align: 'center', size: 'small' }
  })

  it('centres and sets small the text written straight into an mj-text', () => {
    expect(
      blocks(
        mjml(`<mj-section><mj-column>
          <mj-text align="center" font-size="12px">Legal line <a href="#OptOut#">Unsubscribe</a></mj-text>
          <mj-text align="center">Doors 7pm<p>Gates 11am</p>All ages</mj-text>
          <mj-text font-size="13px">18+ only</mj-text>
        </mj-column></mj-section>`)
      )
    ).toEqual([
      small(text('Legal line '), unsubscribe),
      ...['Doors 7pm', 'Gates 11am', 'All ages'].map((line) => ({
        ...paragraph(text(line)),
        attrs: { align: 'center' }
      })),
      { ...paragraph(text('18+ only')), attrs: { size: 'small' } }
    ])
  })

  it('reads an MJML section or wrapper on the body’s colour as a page section', () => {
    const imported = importEmail(
      mjml(
        `<mj-section background-color="#ffffff"><mj-column><mj-text><h2>Doors 7pm</h2><p>${CARD}</p><p>See you there.</p></mj-text></mj-column></mj-section>
        <mj-section background-color="#f5fafe"><mj-column><mj-text>Legal</mj-text></mj-column></mj-section>
        <mj-wrapper background-color="#F5FAFE" border="1px solid #000"><mj-section><mj-column><mj-text>Help</mj-text></mj-column></mj-section></mj-wrapper>
        <mj-wrapper background-color="#f5fafe"><mj-section><mj-column><mj-text>Oztix</mj-text></mj-column></mj-section></mj-wrapper>`
      ).replace('<mj-body>', '<mj-body background-color="#f5fafe">'),
      { variables }
    )

    expect(imported.value.doc.content).toEqual([
      heading,
      paragraph(text(CARD)),
      paragraph(text('See you there.')),
      footer(paragraph(text('Legal'))),
      footer(paragraph(text('Help'))),
      footer(paragraph(text('Oztix')))
    ])
    // The page's colour is held by the look; a white card and a border aren't.
    expect(imported.restyled).toEqual({ styles: 2, tables: 0 })
  })

  it('reads a section as plain when the body has no colour of its own', () => {
    expect(
      blocks(
        mjml(
          '<mj-section background-color="#f5fafe"><mj-column><mj-text>Legal</mj-text></mj-column></mj-section>'
        )
      )
    ).toEqual([paragraph(text('Legal'))])
  })

  it('reads a callout in another colour as a box, not the card, when the body’s colour holds most of the email', () => {
    const rows = `<mj-section background-color="#ffffff"><mj-column><mj-text><h2>Doors 7pm</h2><p>The gates open at Jumbuck Orchard Park on Saturday, with food trucks from 5pm.</p></mj-text></mj-column></mj-section>
      <mj-section background-color="#eeeeee"><mj-column><mj-text>All ages</mj-text></mj-column></mj-section>
      <mj-section background-color="#ffffff"><mj-column><mj-text>See you there.</mj-text></mj-column></mj-section>`
    const expected = [
      { type: 'heading', attrs: { level: 2 }, content: [text('Doors 7pm')] },
      paragraph(
        text(
          'The gates open at Jumbuck Orchard Park on Saturday, with food trucks from 5pm.'
        )
      ),
      paragraph(text('All ages')),
      paragraph(text('See you there.'))
    ]

    expect(
      blocks(
        mjml(rows).replace('<mj-body>', '<mj-body background-color="#ffffff">')
      )
    ).toEqual(expected)
    expect(
      blocks(`<body bgcolor="#ffffff">
        <table width="100%" bgcolor="#ffffff"><tr><td><h2>Doors 7pm</h2><p>The gates open at Jumbuck Orchard Park on Saturday, with food trucks from 5pm.</p></td></tr></table>
        <table width="100%" bgcolor="#eeeeee"><tr><td><p>All ages</p></td></tr></table>
        <table width="100%" bgcolor="#ffffff"><tr><td><p>See you there.</p></td></tr></table>
      </body>`)
    ).toEqual(expected)
  })

  it('reads a long footer under a card of images off the card', () => {
    const legal =
      'You received this email because you subscribed to Oztix news. Unsubscribe any time from your account.'
    const hero = {
      type: 'image',
      attrs: { src: 'https://cdn.oztix.com.au/hero.jpg', alt: '', width: null }
    }

    expect(
      blocks(
        mjml(
          `<mj-section background-color="#ffffff"><mj-column>
            <mj-image src="https://cdn.oztix.com.au/hero.jpg" />
            <mj-text>On sale Friday 9am</mj-text>
          </mj-column></mj-section>
          <mj-section background-color="#f5fafe"><mj-column><mj-text>${legal}</mj-text></mj-column></mj-section>`
        ).replace('<mj-body>', '<mj-body background-color="#f5fafe">')
      )
    ).toEqual([
      hero,
      paragraph(text('On sale Friday 9am')),
      footer(paragraph(text(legal)))
    ])
    expect(
      blocks(`<body bgcolor="#f5fafe">
        <table width="100%" bgcolor="#ffffff"><tr><td><img src="https://cdn.oztix.com.au/hero.jpg" alt=""></td></tr></table>
        <table width="100%" bgcolor="#f5fafe"><tr><td><p>${legal}</p></td></tr></table>
      </body>`)
    ).toEqual([hero, footer(paragraph(text(legal)))])
  })

  it('reads no page sections when every row is on the body’s colour, as there’s no card', () => {
    const rows = `<mj-section background-color="#ffffff"><mj-column><mj-text>${CARD}</mj-text></mj-column></mj-section>
      <mj-section background-color="#fff"><mj-column><mj-text>Legal</mj-text></mj-column></mj-section>`

    expect(
      blocks(
        mjml(rows).replace('<mj-body>', '<mj-body background-color="#ffffff">')
      )
    ).toEqual([paragraph(text(CARD)), paragraph(text('Legal'))])
    expect(
      blocks(`<body bgcolor="#ffffff">
        <table width="100%" bgcolor="#ffffff"><tr><td><p>${CARD}</p></td></tr></table>
        <table width="100%" bgcolor="#fff"><tr><td><p>Legal</p></td></tr></table>
      </body>`)
    ).toEqual([paragraph(text(CARD)), paragraph(text('Legal'))])
  })

  it.each([
    [
      'the body’s',
      `<body style="background-color: #f5fafe">
        <table width="100%" bgcolor="#ffffff"><tr><td><p>${CARD}</p></td></tr></table>
        <table width="100%" bgcolor="#F5FAFE"><tr><td><p>Legal</p></td></tr></table>
      </body>`
    ],
    [
      'the outer table’s',
      `<table width="100%" bgcolor="#f5fafe">
        <tr><td><table width="100%" bgcolor="#ffffff"><tr><td><p>${CARD}</p></td></tr></table></td></tr>
        <tr><td style="background: rgb(245, 250, 254)"><p>Legal</p></td></tr>
      </table>`
    ],
    [
      // As MJML sends a page section: the page fills the body and a frame
      // round the whole email too.
      'the email renderer’s',
      `<body style="background-color:#f5fafe;">
        <div role="article" style="background-color:#f5fafe;">
          <div style="margin:0px auto;max-width:600px;"><table style="width:100%;"><tr><td><div style="height:24px;">&#8202;</div></td></tr></table></div>
          <div style="background:#ffffff;background-color:#ffffff;margin:0px auto;max-width:600px;"><table style="background:#ffffff;background-color:#ffffff;width:100%;"><tr><td><div><p style="margin:0">${CARD}</p></div></td></tr></table></div>
          <div style="background:#f5fafe;background-color:#f5fafe;margin:0px auto;max-width:600px;"><table style="background:#f5fafe;background-color:#f5fafe;width:100%;"><tr><td><div><p style="margin:0">Legal</p></div></td></tr></table></div>
        </div>
      </body>`
    ]
  ])('reads HTML on %s colour as a page section', (_, html) => {
    expect(blocks(html)).toEqual([
      paragraph(text(CARD)),
      footer(paragraph(text('Legal')))
    ])
  })

  it('reads a wrapper round the card as the card, not the page', () => {
    const imported = importEmail(
      mjml(
        `<mj-wrapper background-color="#f5fafe" border="1px solid #000"><mj-section background-color="#ffffff"><mj-column><mj-text>${CARD}</mj-text></mj-column></mj-section></mj-wrapper>
        <mj-section background-color="#f5fafe"><mj-column><mj-text>Legal</mj-text></mj-column></mj-section>`
      ).replace('<mj-body>', '<mj-body background-color="#f5fafe">'),
      { variables }
    )

    expect(imported.value.doc.content).toEqual([
      paragraph(text(CARD)),
      footer(paragraph(text('Legal')))
    ])
    // The wrapper's border and the white card.
    expect(imported.restyled.styles).toBe(2)
  })

  it('reads an unfilled section in a page wrapper round the card as a page section', () => {
    expect(
      blocks(
        mjml(
          `<mj-wrapper background-color="#f5fafe">
            <mj-section background-color="#ffffff"><mj-column><mj-text>${CARD}</mj-text></mj-column></mj-section>
            <mj-section><mj-column><mj-text>Legal</mj-text></mj-column></mj-section>
          </mj-wrapper>`
        ).replace('<mj-body>', '<mj-body background-color="#f5fafe">')
      )
    ).toEqual([paragraph(text(CARD)), footer(paragraph(text('Legal')))])
  })

  it.each([
    ['unfilled', ''],
    ['in the page’s colour', ' background-color="#f5fafe"']
  ])(
    'reads a box, not the card, in a page wrapper whose sections %s hold most of the email',
    (_, fill) => {
      expect(
        blocks(
          mjml(
            `<mj-wrapper background-color="#f5fafe">
              <mj-section background-color="#ffffff"><mj-column><mj-text>All ages</mj-text></mj-column></mj-section>
              <mj-section${fill}><mj-column><mj-text><p>${CARD}</p><p>Doors 7pm</p></mj-text></mj-column></mj-section>
            </mj-wrapper>`
          ).replace('<mj-body>', '<mj-body background-color="#f5fafe">')
        )
      ).toEqual([
        {
          type: 'section',
          content: [
            paragraph(text('All ages')),
            paragraph(text(CARD)),
            paragraph(text('Doors 7pm'))
          ]
        }
      ])
    }
  )

  it('weighs no hidden text or style sheet in a page row against the card', () => {
    expect(
      blocks(
        mjml(
          `<mj-section background-color="#ffffff"><mj-column><mj-text>${CARD}</mj-text></mj-column></mj-section>
          <mj-section background-color="#f5fafe"><mj-column>
            <mj-raw><style>.legal { color: grey }</style></mj-raw>
            <mj-text><p style="display:none">Doors open 7pm on Saturday</p><p>Legal</p></mj-text>
          </mj-column></mj-section>`
        ).replace('<mj-body>', '<mj-body background-color="#f5fafe">')
      )
    ).toEqual([paragraph(text(CARD)), footer(paragraph(text('Legal')))])
  })

  it('keeps a box on the card in the page’s colour on the card', () => {
    expect(
      blocks(`<body bgcolor="#f5fafe">
        <table width="100%" bgcolor="#ffffff"><tr><td><p>${CARD}</p>
          <table width="100%"><tr><td bgcolor="#f5fafe"><p>Doors 7pm</p></td></tr></table>
        </td></tr></table>
        <table width="100%" bgcolor="#f5fafe"><tr><td><p>Legal</p></td></tr></table>
      </body>`)
    ).toEqual([
      paragraph(text(CARD)),
      paragraph(text('Doors 7pm')),
      footer(paragraph(text('Legal')))
    ])
  })

  it('keeps a column in the page’s colour a column', () => {
    expect(
      blocks(`<body bgcolor="#f5fafe">
        <table width="100%" bgcolor="#ffffff"><tr><td><p>${CARD}</p></td></tr></table>
        <table width="100%"><tr>
          <td width="50%" bgcolor="#f5fafe"><p>Doors</p></td>
          <td width="50%"><p>7pm</p></td>
        </tr></table>
      </body>`)
    ).toEqual([
      paragraph(text(CARD)),
      {
        type: 'columns',
        content: [
          { type: 'column', content: [paragraph(text('Doors'))] },
          { type: 'column', content: [paragraph(text('7pm'))] }
        ]
      }
    ])
  })

  it('reads no card from a card’s rounded end alone', () => {
    expect(
      blocks(
        mjml(
          `<mj-section background-color="#ffffff" border-radius="6px 6px 0 0"><mj-column><mj-spacer height="6px" /></mj-column></mj-section>
          <mj-section background-color="#f5fafe"><mj-column><mj-divider /></mj-column></mj-section>`
        ).replace('<mj-body>', '<mj-body background-color="#f5fafe">')
      )
    ).toEqual([
      { type: 'spacer', attrs: { height: 8 } },
      { type: 'horizontalRule' }
    ])
  })

  it('reads no empty page section from a page-filled spacer, and reads a filled row of one cell through its cell', () => {
    expect(
      blocks(`<body bgcolor="#f5fafe">
        <table width="100%" bgcolor="#ffffff"><tr><td><p>${CARD}</p></td></tr></table>
        <table width="100%"><tr><td bgcolor="#f5fafe" height="24">&nbsp;</td></tr></table>
        <table width="100%"><tr bgcolor="#f5fafe"><td><p>Legal</p></td></tr></table>
      </body>`)
    ).toEqual([paragraph(text(CARD)), footer(paragraph(text('Legal')))])
  })

  it('reads a band of the page’s colour round the card as the card', () => {
    expect(
      blocks(`<body bgcolor="#f5fafe">
        <table width="100%" bgcolor="#f5fafe"><tr><td><p>View online</p></td></tr></table>
        <table width="100%" bgcolor="#f5fafe"><tr><td align="center">
          <table width="600" bgcolor="#ffffff"><tr><td><h2>Doors 7pm</h2><p>${CARD}</p></td></tr></table>
        </td></tr></table>
        <table width="100%" bgcolor="#f5fafe"><tr><td><p>Legal</p></td></tr></table>
      </body>`)
    ).toEqual([
      footer(paragraph(text('View online'))),
      heading,
      paragraph(text(CARD)),
      footer(paragraph(text('Legal')))
    ])
  })

  it('keeps a button on the page’s colour in its page section', () => {
    expect(
      blocks(`<body bgcolor="#f5fafe">
        <table width="100%" bgcolor="#ffffff"><tr><td><p>${CARD}</p></td></tr></table>
        <table width="100%"><tr><td bgcolor="#f5fafe" align="center">
          <a href="https://oztix.com.au" style="padding: 12px; background: #000000">Find tickets</a>
        </td></tr></table>
      </body>`)
    ).toEqual([
      paragraph(text(CARD)),
      footer({
        type: 'button',
        attrs: { href: 'https://oztix.com.au', align: 'center' },
        content: [text('Find tickets')]
      })
    ])
  })

  it('reads page-filled cells of a row that isn’t columns as page sections, not columns', () => {
    expect(
      blocks(`<body bgcolor="#f5fafe">
        <table width="100%" bgcolor="#ffffff"><tr><td><h2>Doors 7pm</h2><p>${CARD}</p></td></tr></table>
        <table width="100%"><tr>
          <td width="50%" bgcolor="#f5fafe">Oztix</td>
          <td width="50%" bgcolor="#f5fafe"><a href="https://oztix.com.au">Help</a></td>
        </tr></table>
      </body>`)
    ).toEqual([
      heading,
      paragraph(text(CARD)),
      footer(paragraph(text('Oztix'))),
      footer(
        paragraph(
          text('Help', [
            { type: 'link', attrs: { href: 'https://oztix.com.au' } }
          ])
        )
      )
    ])
  })

  it('reads a page-filled row through its one cell between gutters', () => {
    expect(
      blocks(`<body bgcolor="#f5fafe">
        <table width="100%" bgcolor="#ffffff"><tr><td><p>${CARD}</p></td></tr></table>
        <table width="100%"><tr bgcolor="#f5fafe">
          <td width="20"></td><td><p>Legal</p></td><td width="20"></td>
        </tr></table>
      </body>`)
    ).toEqual([paragraph(text(CARD)), footer(paragraph(text('Legal')))])
  })

  it('counts a page section’s background image as styling', () => {
    const imported = importEmail(`<body bgcolor="#f5fafe">
      <table width="100%" bgcolor="#ffffff"><tr><td><p>${CARD}</p></td></tr></table>
      <table width="100%" style="background: #f5fafe url(https://cdn.oztix.com.au/grain.png)"><tr><td><p>Legal</p></td></tr></table>
    </body>`)

    expect(imported.value.doc.content).toEqual([
      paragraph(text(CARD)),
      footer(paragraph(text('Legal')))
    ])
    // The body's colour, the white card, and the image.
    expect(imported.restyled.styles).toBe(3)
  })

  it('counts a page section’s colour as held, written as a background', () => {
    const imported = importEmail(`<body bgcolor="#f5fafe">
      <table width="100%" bgcolor="#ffffff"><tr><td><p>${CARD}</p></td></tr></table>
      <table width="100%" style="background: #f5fafe"><tr><td><p>Legal</p></td></tr></table>
    </body>`)

    expect(imported.value.doc.content).toEqual([
      paragraph(text(CARD)),
      footer(paragraph(text('Legal')))
    ])
    // The body's colour and the white card.
    expect(imported.restyled.styles).toBe(2)
  })

  it('reads a logo on the page’s colour as a page section', () => {
    expect(
      blocks(`<body bgcolor="#f5fafe">
        <table width="100%" bgcolor="#f5fafe"><tr><td><img src="https://cdn.oztix.com.au/logo.png" alt="Oztix"></td></tr></table>
        <table width="100%" bgcolor="#ffffff"><tr><td><h2>Doors 7pm</h2><p>${CARD}</p></td></tr></table>
      </body>`)
    ).toEqual([
      footer({
        type: 'image',
        attrs: {
          src: 'https://cdn.oztix.com.au/logo.png',
          alt: 'Oztix',
          width: null
        }
      }),
      heading,
      paragraph(text(CARD))
    ])
  })

  it('keeps a page row in its table, beside a row of columns', () => {
    expect(
      blocks(`<body bgcolor="#f5fafe">
        <table width="100%" bgcolor="#ffffff"><tr><td><p>${CARD}</p></td></tr></table>
        <table width="100%">
          <tr><td width="50%"><p>Doors</p></td><td width="50%"><p>7pm</p></td></tr>
          <tr bgcolor="#f5fafe"><td colspan="2"><p>Legal</p></td></tr>
        </table>
      </body>`)
    ).toEqual([
      paragraph(text(CARD)),
      {
        type: 'columns',
        content: [
          { type: 'column', content: [paragraph(text('Doors'))] },
          { type: 'column', content: [paragraph(text('7pm'))] }
        ]
      },
      footer(paragraph(text('Legal')))
    ])
  })

  it('keeps a page cell in its row, so the cells beside it don’t become columns', () => {
    expect(
      blocks(`<body bgcolor="#f5fafe">
        <table width="100%" bgcolor="#ffffff"><tr><td><p>${CARD}</p></td></tr></table>
        <table width="100%"><tr>
          <td bgcolor="#f5fafe"><p>Legal</p></td>
          <td width="50%"><p>Doors</p></td>
          <td width="50%"><p>7pm</p></td>
        </tr></table>
      </body>`)
    ).toEqual([
      paragraph(text(CARD)),
      footer(paragraph(text('Legal'))),
      paragraph(text('Doors')),
      paragraph(text('7pm'))
    ])
  })

  it('reads each cell of a page-filled row that isn’t columns as a page section', () => {
    const imported = importEmail(`<body bgcolor="#f5fafe">
      <table width="100%" bgcolor="#ffffff"><tr><td><h2>Doors 7pm</h2><p>${CARD}</p></td></tr></table>
      <table width="100%"><tr bgcolor="#f5fafe">
        <td>Oztix</td><td><a href="https://oztix.com.au">Help</a></td>
      </tr></table>
    </body>`)

    expect(imported.value.doc.content).toEqual([
      heading,
      paragraph(text(CARD)),
      footer(paragraph(text('Oztix'))),
      footer(
        paragraph(
          text('Help', [
            { type: 'link', attrs: { href: 'https://oztix.com.au' } }
          ])
        )
      )
    ])
    // The body's colour and the white card.
    expect(imported.restyled.styles).toBe(2)
  })

  it('reads a footer filled through its table body as a page section', () => {
    const imported = importEmail(`<body bgcolor="#f5fafe">
      <table width="100%" bgcolor="#ffffff"><tr><td><p>${CARD}</p></td></tr></table>
      <table width="100%"><tbody bgcolor="#f5fafe"><tr><td><p>Legal</p></td></tr></tbody></table>
    </body>`)

    expect(imported.value.doc.content).toEqual([
      paragraph(text(CARD)),
      footer(paragraph(text('Legal')))
    ])
    // The body's colour and the white card.
    expect(imported.restyled.styles).toBe(2)
  })

  it('keeps the lines of a receipt on the page together', () => {
    const receipt = blocks(`<body bgcolor="#f5fafe">
      <table width="100%" bgcolor="#ffffff"><tr><td><h2>Doors 7pm</h2><p>${CARD}</p><p>Bring ID.</p><p>No pass-outs.</p><p>See you there.</p></td></tr></table>
      <table width="100%">
        <tr bgcolor="#f5fafe"><td width="70%"><p>General admission</p></td><td width="30%"><p>$89.00</p></td></tr>
        <tr bgcolor="#f5fafe"><td width="70%"><p>Booking fee</p></td><td width="30%"><p>$4.50</p></td></tr>
      </table>
    </body>`)

    // Its lines read as lines, not one page section a cell.
    expect(receipt).toEqual([
      heading,
      paragraph(text(CARD)),
      ...['Bring ID.', 'No pass-outs.', 'See you there.'].map((line) =>
        paragraph(text(line))
      ),
      ...['General admission', '$89.00', 'Booking fee', '$4.50'].map((line) =>
        paragraph(text(line))
      )
    ])
  })

  it('keeps a page-filled row of columns as columns', () => {
    const imported = importEmail(`<body bgcolor="#f5fafe">
      <table width="100%" bgcolor="#ffffff"><tr><td><p>${CARD}</p></td></tr></table>
      <table width="100%"><tr bgcolor="#f5fafe">
        <td width="50%"><p>Doors</p></td><td width="50%"><p>7pm</p></td>
      </tr></table>
    </body>`)

    expect(imported.value.doc.content).toEqual([
      paragraph(text(CARD)),
      {
        type: 'columns',
        content: [
          { type: 'column', content: [paragraph(text('Doors'))] },
          { type: 'column', content: [paragraph(text('7pm'))] }
        ]
      }
    ])
  })

  const doc: JSONContent = {
    type: 'doc',
    content: [
      paragraph(text(CARD)),
      footer(small(text('Sent to fans of Ocean Alley. '), unsubscribe))
    ]
  }

  it('reads back a page footer from the MJML the email renderer writes', () => {
    const tree = mjmlTree(doc, {
      theme: defaultEmailTheme,
      tag: () => '',
      linkTag: (key) => (key === 'unsubscribe_url' ? '#OptOut#' : undefined),
      showsWhen: () => true,
      hold: ({ html }) => html
    })

    const imported = importEmail(asMjml(tree), { variables })

    expect(imported.value.doc).toEqual(
      migrate({ version: 1, preset: 'email', doc }, 'email').doc
    )
  })
})

// MJML's own reader takes XML; this writes its JSON tree as that.
function asMjml({ tagName, attributes, children, content }: MjmlNode): string {
  const attrs = Object.entries(attributes)
    .map(([name, value]) => ` ${name}="${value}"`)
    .join('')
  const inner = content ?? (children ?? []).map(asMjml).join('')
  return `<${tagName}${attrs}>${inner}</${tagName}>`
}
