import { describe, expect, it, vi } from 'vitest'

import type { JSONContent, StoredEmailContent } from '../schema'
import {
  type EmailBlockOutput,
  type EmailBlockResolver,
  type EmailBlocks,
  type EmailSendContext,
  type EmailTheme,
  renderEmail
} from './index'

const p = (value: string): JSONContent => ({
  type: 'paragraph',
  content: [{ type: 'text', text: value }]
})
const card = (attrs?: Record<string, unknown>): JSONContent => ({
  type: 'featuredEvent',
  ...(attrs && { attrs })
})

const email = (...content: JSONContent[]): StoredEmailContent => ({
  kind: 'design',
  value: { version: 1, preset: 'email', doc: { type: 'doc', content } }
})

const body = (html: string) => html.slice(html.indexOf('<body'))

const events: Record<string, { name: string; url: string }> = {
  'okw-2026': {
    name: 'Ochre Kite Weekender',
    url: 'https://www.oztix.com.au/ochre-kite-weekender'
  },
  'vdf-2026': {
    name: 'Velvet Dingo Fest',
    url: 'https://www.oztix.com.au/velvet-dingo-fest'
  }
}

// An event's card, fetched as a real resolver would fetch it.
const featuredEvent: EmailBlockResolver = async (attrs, { recipient }) => {
  await Promise.resolve()
  const id = attrs.eventId ?? recipient?.nextEventId
  const event = typeof id === 'string' ? events[id] : undefined
  if (!event) return null
  return [
    { tagName: 'mj-text', attributes: {}, content: event.name },
    {
      tagName: 'mj-button',
      attributes: { href: event.url },
      content: 'Get tickets'
    }
  ]
}

describe('renderEmail with data blocks', () => {
  it('fills a block with what its resolver returns, from its stored inputs', async () => {
    const { html, text } = await renderEmail(
      email(p('This week'), card({ eventId: 'okw-2026' })),
      { blocks: { featuredEvent } }
    )

    expect(body(html)).toContain('Ochre Kite Weekender')
    expect(body(html)).toContain(
      'href="https://www.oztix.com.au/ochre-kite-weekender"'
    )
    expect(text).toContain('Ochre Kite Weekender')
    expect(body(html).indexOf('This week')).toBeLessThan(
      body(html).indexOf('Ochre Kite Weekender')
    )
  })

  it('fills a block with no fixed input from the recipient it’s sent to', async () => {
    const template = email(card())

    const [first, second] = await Promise.all([
      renderEmail(template, {
        blocks: { featuredEvent },
        recipient: { id: 'r1', nextEventId: 'okw-2026' }
      }),
      renderEmail(template, {
        blocks: { featuredEvent },
        recipient: { id: 'r2', nextEventId: 'vdf-2026' }
      })
    ])

    expect(first.text).toContain('Ochre Kite Weekender')
    expect(second.text).toContain('Velvet Dingo Fest')
    expect(second.text).not.toContain('Ochre Kite Weekender')
  })

  it('gives a resolver the send context: recipient, values and syntax', async () => {
    const resolve = vi.fn<EmailBlockResolver>(() => null)
    const recipient = { id: 'r1', email: 'sam@example.com' }

    await renderEmail(email(card({ feed: 'recommendations' })), {
      blocks: { featuredEvent: resolve },
      recipient,
      values: { first_name: 'Sam' }
    })
    await renderEmail(email(card({ feed: 'recommendations' })), {
      blocks: { featuredEvent: resolve },
      syntax: 'liquid'
    })

    expect(resolve.mock.calls).toEqual([
      [
        { feed: 'recommendations' },
        {
          recipient,
          values: { first_name: 'Sam' },
          syntax: undefined
        } satisfies EmailSendContext
      ],
      [
        { feed: 'recommendations' },
        { recipient: undefined, values: undefined, syntax: 'liquid' }
      ]
    ])
  })

  it('escapes token characters, so only mj-raw writes the sender’s tokens', async () => {
    const { html } = await renderEmail(email(card()), {
      syntax: 'liquid',
      blocks: {
        featuredEvent: (_, { syntax }) => [
          {
            tagName: 'mj-text',
            attributes: {},
            content: 'Tickets {{ event.price }} #Price#'
          },
          {
            tagName: 'mj-raw',
            attributes: {},
            content:
              syntax === 'liquid' ? '<p>{{ journey.event.name }}</p>' : ''
          }
        ]
      }
    })

    expect(body(html)).toContain(
      'Tickets &#123;&#123; event.price &#125;&#125; &#35;Price&#35;'
    )
    expect(body(html)).toContain('<p>{{ journey.event.name }}</p>')
  })

  it('runs every block’s resolver at once', async () => {
    const started: string[] = []
    const finish: Array<() => void> = []
    const slow: EmailBlockResolver = (attrs) => {
      started.push(String(attrs.eventId))
      return new Promise((resolve) => {
        finish.push(() =>
          resolve({
            tagName: 'mj-text',
            attributes: {},
            content: String(attrs.eventId)
          })
        )
      })
    }

    const rendering = renderEmail(
      email(card({ eventId: 'a' }), card({ eventId: 'b' })),
      { blocks: { featuredEvent: slow } }
    )
    await vi.waitFor(() => expect(started).toEqual(['a', 'b']))
    finish.forEach((done) => done())
    const { text } = await rendering

    expect(text).toBe('a\n\nb')
  })

  it('fills a block in a section and in a column', async () => {
    const { text } = await renderEmail(
      email(
        { type: 'section', content: [card({ eventId: 'okw-2026' })] },
        {
          type: 'columns',
          content: [
            { type: 'column', content: [card({ eventId: 'vdf-2026' })] },
            { type: 'column', content: [p('Doors 7pm')] }
          ]
        }
      ),
      { blocks: { featuredEvent } }
    )

    expect(text).toContain('Ochre Kite Weekender')
    expect(text).toContain('Velvet Dingo Fest')
    expect(text).toContain('Doors 7pm')
  })

  it('drops a block with no resolver, never sending its inputs', async () => {
    const { html, text } = await renderEmail(
      email(p('This week'), card({ eventId: 'okw-2026' })),
      { blocks: {} }
    )
    const without = await renderEmail(
      email(p('This week'), card({ eventId: 'okw-2026' }))
    )

    expect(text).toBe('This week')
    expect(html).not.toContain('okw-2026')
    expect(without.text).toBe('This week')
  })

  it('sends nothing for a block its resolver returns nothing for', async () => {
    const { text } = await renderEmail(
      email(p('This week'), card({ eventId: 'unknown' })),
      { blocks: { featuredEvent } }
    )

    expect(text).toBe('This week')
  })

  it('escapes the text and attributes a resolver returns', async () => {
    const { html } = await renderEmail(email(card()), {
      blocks: {
        featuredEvent: () => [
          {
            tagName: 'mj-text',
            attributes: { 'css-class': '"><script>x</script>' },
            content: '<b>Sold out</b> & <script>alert(1)</script>'
          },
          {
            tagName: 'mj-image',
            attributes: {
              src: 'https://assets.oztix.com.au/okw.webp?a=1&b=2',
              alt: '"onerror="alert(1)'
            }
          }
        ]
      }
    })

    expect(body(html)).toContain(
      '&lt;b&gt;Sold out&lt;/b&gt; &amp; &lt;script&gt;alert(1)&lt;/script&gt;'
    )
    expect(body(html)).toContain(
      'src="https://assets.oztix.com.au/okw.webp?a=1&amp;b=2"'
    )
    expect(body(html)).not.toContain('<script')
    expect(body(html)).not.toContain('"onerror=')
  })

  it('sends an mj-raw node’s tokens as written, and only whole ones in the text', async () => {
    const content =
      '<td>{{ name }} {% if vip %}VIP{% endif %} #Seat# [Row] {{ open {% last</td>'
    const { html, text } = await renderEmail(email(card()), {
      blocks: { featuredEvent: () => ({ tagName: 'mj-raw', content }) }
    })
    expect(html).toContain(content)
    expect(text).toContain(
      '{{ name }} {% if vip %}VIP{% endif %} #Seat# [Row] '
    )
    expect(text).not.toContain('{{ open')
  })

  it('passes raw HTML only through an mj-raw node', async () => {
    const { html } = await renderEmail(email(card()), {
      blocks: {
        featuredEvent: () => ({
          tagName: 'mj-raw',
          attributes: {},
          content: '<div class="okw-badge">Hot</div>'
        })
      }
    })

    expect(body(html)).toContain('<div class="okw-badge">Hot</div>')
  })

  it('drops a link or image an email can’t send, as an author’s would be', async () => {
    const { html } = await renderEmail(email(card()), {
      blocks: {
        featuredEvent: () => [
          {
            tagName: 'mj-button',
            attributes: { href: 'javascript:alert(1)' },
            content: 'Get tickets'
          },
          {
            tagName: 'mj-image',
            attributes: { src: 'data:text/html,<script>x</script>', alt: '' }
          },
          {
            tagName: 'mj-image',
            attributes: { src: 'http://assets.oztix.com.au/okw.webp', alt: '' }
          },
          {
            tagName: 'mj-button',
            attributes: { href: 'mailto:hello@example.com' },
            content: 'Ask us'
          }
        ]
      }
    })

    expect(body(html)).not.toContain('javascript:')
    expect(body(html)).not.toContain('data:text/html')
    expect(body(html)).not.toContain('http://assets')
    expect(body(html)).toContain('href="mailto:hello@example.com"')
  })

  it('keeps a merge tag out of an attribute, as out of text', async () => {
    const { html } = await renderEmail(email(card()), {
      syntax: 'ae',
      blocks: {
        featuredEvent: () => [
          {
            tagName: 'mj-image',
            attributes: { src: 'https://a.example/okw.webp', alt: '#Email#' }
          },
          {
            tagName: 'mj-button',
            attributes: {
              href: 'https://a.example/?e=#Email#',
              'background-color': '#c0ffee'
            },
            content: 'Get tickets'
          }
        ]
      }
    })

    expect(body(html)).not.toContain('#Email#')
    expect(body(html)).toContain('#c0ffee')
  })

  it('drops a style attribute that would add a declaration', async () => {
    const { html } = await renderEmail(email(card()), {
      blocks: {
        featuredEvent: () => ({
          tagName: 'mj-text',
          attributes: {
            'font-family': 'Arial;background-image:url(http://a.example/t.png)'
          },
          content: 'Ochre Kite Weekender'
        })
      }
    })

    expect(body(html)).toContain('Ochre Kite Weekender')
    expect(body(html)).not.toContain('http://a.example')
  })

  it('drops an image set or carousel icon an email can’t load', async () => {
    const { html } = await renderEmail(email(card()), {
      blocks: {
        featuredEvent: () => [
          {
            tagName: 'mj-image',
            attributes: {
              src: 'https://a.example/okw.webp',
              srcset:
                'https://a.example/okw2.webp 2x, http://a.example/t.png 3x'
            }
          },
          {
            tagName: 'mj-image',
            attributes: {
              src: 'https://a.example/vdf.webp',
              srcset: 'https://a.example/vdf2.webp 2x'
            }
          },
          {
            tagName: 'mj-carousel',
            attributes: { 'left-icon': 'http://a.example/left.png' },
            children: [
              {
                tagName: 'mj-carousel-image',
                attributes: { src: 'https://a.example/okw.webp' }
              }
            ]
          }
        ]
      }
    })

    expect(body(html)).not.toContain('http://a.example')
    expect(body(html)).toContain('srcset="https://a.example/vdf2.webp 2x"')
  })

  // The build leaves out what mj-style and mj-html-attributes run, so neither
  // may reach MJML, at any depth.
  it.each(['mj-section', 'mj-style', 'mj-html-attributes'])(
    'refuses %s, as a block fills a column',
    async (tagName) => {
      for (const output of [
        { tagName, attributes: { inline: 'inline' }, children: [] },
        { tagName: 'mj-social', children: [{ tagName }] }
      ]) {
        await expect(
          renderEmail(email(card()), {
            blocks: { featuredEvent: () => output }
          })
        ).rejects.toThrow(new RegExp(`featuredEvent.*${tagName}`))
      }
    }
  )

  it.each([
    ['a null node', [null]],
    [
      'attributes that aren’t an object',
      { tagName: 'mj-text', attributes: null }
    ],
    ['children that aren’t a list', { tagName: 'mj-social', children: 'x' }]
  ])('refuses %s, naming the block', async (_, output) => {
    await expect(
      renderEmail(email(card()), {
        blocks: { featuredEvent: () => output as never }
      })
    ).rejects.toThrow(/featuredEvent block's resolver/)
  })

  it('fails the render when a resolver does', async () => {
    await expect(
      renderEmail(email(card({ eventId: 'okw-2026' })), {
        blocks: {
          featuredEvent: async () => {
            throw new Error('Event service down')
          }
        }
      })
    ).rejects.toThrow('Event service down')
  })

  it('keeps a block’s showWhen rule, as the email’s own blocks do', async () => {
    const shown = card({
      eventId: 'okw-2026',
      showWhen: { key: 'state', op: 'equals', value: 'QLD' }
    })
    const variables = [
      {
        key: 'state',
        label: 'State',
        tokens: { liquid: '{{ customer.state }}' }
      }
    ]

    const { html } = await renderEmail(email(shown), {
      blocks: { featuredEvent },
      syntax: 'liquid',
      variables
    })

    expect(body(html)).toMatch(
      /\{% if customer\.state == "QLD" %\}[\s\S]*Ochre Kite Weekender[\s\S]*\{% endif %\}/
    )

    const after = await renderEmail(
      email(card({ eventId: 'okw-2026' }), shown),
      {
        blocks: { featuredEvent },
        syntax: 'liquid',
        variables
      }
    )
    expect(after.html.split('{% if')[1]).toContain('padding-top:24px')
    expect(after.html.split('{% if')[0]).not.toContain('padding-top:24px')
  })
})

const okw = {
  image: { src: 'https://assets.oztix.com.au/okw.webp?a=1&b=2' },
  title: 'Ochre Kite Weekender',
  detail: 'Jumbuck Orchard Park, Saturday 14 March',
  href: 'https://www.oztix.com.au/ochre-kite-weekender',
  action: 'Get tickets'
}
const vdf = {
  image: { src: 'https://assets.oztix.com.au/vdf.webp', alt: 'A dingo' },
  title: 'Velvet Dingo Fest',
  href: 'https://www.oztix.com.au/velvet-dingo-fest'
}

const elements = (html: string, tag: string) =>
  html.match(new RegExp(`<${tag}\\b[^>]*>`, 'g')) ?? []

const rendered = (output: EmailBlockOutput, theme?: Partial<EmailTheme>) =>
  renderEmail(email(card()), {
    blocks: { featuredEvent: () => output },
    theme
  })

describe('renderEmail with a data block’s layout', () => {
  it('draws a card for each item, with its button in the theme', async () => {
    const { html, text } = await rendered(
      { layout: 'card', items: [okw, vdf] },
      { button: '#5f270f', buttonRadius: '6px', fontFamily: 'Georgia, serif' }
    )

    const [first, second] = elements(body(html), 'img')
    expect(first).toContain(
      'src="https://assets.oztix.com.au/okw.webp?a=1&amp;b=2"'
    )
    expect(first).toContain('alt="Ochre Kite Weekender"')
    expect(second).toContain('alt="A dingo"')
    expect(body(html)).toMatch(/bgcolor="#5f270f"[^>]*border-radius:6px/)
    expect(body(html)).toMatch(/font-family:Georgia, serif[^>]*>Ochre Kite/)
    expect(text).toBe(
      [
        'Ochre Kite Weekender',
        'Jumbuck Orchard Park, Saturday 14 March',
        'Get tickets [https://www.oztix.com.au/ochre-kite-weekender]',
        'Velvet Dingo Fest [https://www.oztix.com.au/velvet-dingo-fest]'
      ].join('\n\n')
    )
  })

  it('draws a list as a row for each item, its action a link', async () => {
    const { html, text } = await rendered({ layout: 'list', items: [okw, vdf] })

    expect(elements(body(html), 'img').join()).toMatch(
      /okw\.webp[^>]*width="72".*vdf\.webp[^>]*width="72"/
    )
    expect(body(html)).not.toContain('roadie-button-strong')
    expect(body(html)).toMatch(
      /<a href="https:\/\/www\.oztix\.com\.au\/ochre-kite-weekender"[^>]*>Get tickets<\/a>/
    )
    expect(text).toContain(
      'Get tickets [https://www.oztix.com.au/ochre-kite-weekender]'
    )
    expect(text).not.toContain('A dingo')
  })

  it.each(['card', 'list'] as const)(
    'escapes a %s’s data, merge tags included',
    async (layout) => {
      const { html } = await renderEmail(email(card()), {
        syntax: 'liquid',
        blocks: {
          featuredEvent: () => ({
            layout,
            items: [
              {
                image: {
                  src: 'https://a.example/okw.webp',
                  alt: '" onerror="alert(1)'
                },
                title: '<script>alert(1)</script> {{ customer.email }}',
                detail: '<b>Sold out</b> #Email#',
                href: 'https://a.example/?e={{ customer.email }}',
                action: '<i>Go</i>'
              }
            ]
          })
        }
      })

      expect(body(html)).not.toMatch(/<script|<b>|<i>|" onerror=/)
      expect(body(html)).not.toContain('{{')
      expect(body(html)).not.toContain('#Email#')
      expect(body(html)).toContain('&lt;b&gt;Sold out&lt;/b&gt;')
    }
  )

  it.each(['card', 'list'] as const)(
    'drops a link or image an email can’t send from a %s, keeping its text',
    async (layout) => {
      const { html, text } = await rendered({
        layout,
        items: [
          {
            image: { src: 'http://a.example/okw.webp' },
            title: 'Ochre Kite Weekender',
            href: 'javascript:alert(1)',
            action: 'Get tickets'
          }
        ]
      })

      expect(text).toBe('Ochre Kite Weekender')
      expect(elements(body(html), 'img')).toEqual([])
      expect(body(html)).not.toContain('javascript:')
    }
  )

  it.each(['card', 'list'] as const)(
    'sends nothing for an empty %s, or an item with a blank title',
    async (layout) => {
      const { text } = await renderEmail(email(p('This week'), card()), {
        blocks: {
          featuredEvent: () => ({
            layout,
            items: [{ title: ' ', detail: null, image: null }]
          })
        }
      })
      expect(text).toBe('This week')
    }
  )

  it.each(['card', 'list'] as const)(
    'keeps a %s legible on an accent section',
    async (layout) => {
      const { html } = await renderEmail(
        email({
          type: 'section',
          attrs: { look: 'accent' },
          content: [card()]
        }),
        {
          theme: { accent: '#5f270f', buttonText: '#fffafa', text: '#111111' },
          blocks: { featuredEvent: () => ({ layout, items: [okw] }) }
        }
      )
      expect(body(html)).toMatch(
        /color:#fffafa[^>]*>(\s*<[^>]*>)*\s*Ochre Kite Weekender/
      )
      expect(body(html)).not.toContain('#111111')
    }
  )

  it('gives a raw mj-button the section’s own button colours', async () => {
    const { html } = await renderEmail(
      email({ type: 'section', attrs: { look: 'accent' }, content: [card()] }),
      {
        theme: { accent: '#5f270f', buttonText: '#fffafa' },
        blocks: {
          featuredEvent: () => ({
            tagName: 'mj-button',
            attributes: { href: okw.href },
            content: 'Get tickets'
          })
        }
      }
    )
    expect(body(html)).toMatch(/<td[^>]*bgcolor="#fffafa"/)
  })

  it.each([
    ['an unknown layout', { layout: 'grid', items: [] }],
    ['items that aren’t a list', { layout: 'card', items: {} }],
    ['an item that isn’t an object', { layout: 'card', items: [null] }],
    ['an item with no title', { layout: 'list', items: [{}] }],
    [
      'a detail that isn’t a string',
      { layout: 'list', items: [{ title: 'Okw', detail: 7 }] }
    ],
    [
      'an image that isn’t an object',
      { layout: 'card', items: [{ title: 'Okw', image: 'https://a.example' }] }
    ]
  ])('refuses %s, naming the block', async (_, output) => {
    await expect(rendered(output as never)).rejects.toThrow(
      /featuredEvent block's resolver/
    )
  })
})

describe('renderEmail with a data block’s own MJML', () => {
  it('spaces what follows from its first node, not from a rule around it', async () => {
    const sends = async (output: EmailBlockOutput) => {
      const { html } = await renderEmail(email(card(), card()), {
        blocks: { featuredEvent: () => output }
      })
      return html.match(/padding-top:24px/g)?.length ?? 0
    }
    expect(
      await sends({ tagName: 'mj-text', attributes: {}, content: 'Doors 7pm' })
    ).toBe(1)
    expect(
      await sends({ tagName: 'mj-raw', content: '<tr><td>Doors</td></tr>' })
    ).toBe(0)
  })

  it('takes no space for a block that sends only a comment or a tag', async () => {
    const sends = async (output: EmailBlockOutput) => {
      const { html } = await renderEmail(
        email(
          card(),
          {
            type: 'heading',
            attrs: { level: 2 },
            content: [{ type: 'text', text: 'Lineup' }]
          },
          card(),
          { type: 'paragraph', content: [{ type: 'text', text: 'Doors 7pm' }] }
        ),
        { blocks: { featuredEvent: () => output } }
      )
      return [
        ...html.matchAll(/padding-(?:top|bottom):[^;]*;(?=[^<]*word-break)/g)
      ].map(([padding]) => padding)
    }
    expect(
      await sends({ tagName: 'mj-raw', content: '{% assign vip = true %}' })
    ).toEqual(['padding-bottom:0;'])
  })

  describe('a block that sends only a tag, at the card’s edge', () => {
    const TOP = 'border-radius:6px 6px 0 0'
    const BOTTOM = 'border-radius:0 0 6px 6px'
    const section = (look: string | null, ...content: JSONContent[]) => ({
      type: 'section',
      attrs: { look },
      content
    })
    const line = (text: string): JSONContent => ({
      type: 'paragraph',
      content: [{ type: 'text', text }]
    })
    // Each block sends the next of these.
    const send = async (tags: string[], ...content: JSONContent[]) => {
      const left = [...tags]
      const { html } = await renderEmail(email(...content), {
        blocks: {
          featuredEvent: () => ({ tagName: 'mj-raw', content: left.shift()! })
        }
      })
      return html
    }

    it('keeps the card’s corners outside its condition', async () => {
      const tags = ['{% if vip %}', '{% endif %}']
      const shown = (html: string) =>
        html.replace(/\{% if vip %\}[\s\S]*?\{% endif %\}/, '')
      const vip = section('tint', line('VIP'))
      const first = shown(await send(tags, card(), vip, card(), line('All')))
      const last = shown(await send(tags, line('All'), card(), vip, card()))
      for (const html of [first, last]) {
        expect(html).not.toContain('VIP')
        expect(html).toContain(TOP)
        expect(html).toContain(BOTTOM)
      }
    })

    it('draws no card of its own', async () => {
      const page = section('page', line('Logo'))
      const alone = await send(['<!-- x -->'], page, card(), page)
      const inSection = await send(
        ['<!-- x -->'],
        page,
        section(null, card()),
        page
      )
      for (const html of [alone, inSection]) expect(html).not.toContain(TOP)
    })

    it('leaves no gap for a footer that holds nothing else', async () => {
      const gap = /padding(-top|-bottom)?:(16|24)px/
      const tags = ['{% assign vip = true %}']
      const footer = (held: JSONContent) => section('page', held)
      expect(await send([], line('All'), footer(line('Bye')))).toMatch(gap)
      expect(await send(tags, line('All'), footer(card()))).not.toMatch(gap)
    })
  })

  it.each<[string, string, EmailBlockOutput]>([
    [
      'keeps 8px under',
      'an image with no padding',
      {
        tagName: 'mj-image',
        attributes: { src: 'https://example.test/show.jpg', padding: '0' }
      }
    ],
    [
      'keeps 8px under',
      'a row of its own HTML',
      { tagName: 'mj-raw', content: '<tr><td>Doors 7pm</td></tr>' }
    ],
    [
      'keeps 8px under',
      'a spacer',
      { tagName: 'mj-spacer', attributes: { height: '16px' } }
    ],
    [
      'leaves the space to',
      'text with the email’s padding',
      { tagName: 'mj-text', attributes: {}, content: 'Doors 7pm' }
    ]
  ])('%s a heading above %s', async (space, _, output) => {
    const { html } = await renderEmail(
      email(
        {
          type: 'heading',
          attrs: { level: 2 },
          content: [{ type: 'text', text: 'Lineup' }]
        },
        card()
      ),
      { blocks: { featuredEvent: () => output } }
    )
    const cell = html.slice(0, html.indexOf('<h2')).split('<td').at(-1)!
    expect(cell).toContain('padding:8px 24px;')
    expect(cell.includes('padding-bottom:0')).toBe(
      space === 'leaves the space to'
    )
  })

  it.each([
    ['liquid', '{{ journey.event.name }}'],
    ['ae', '#EventName#']
  ] as const)(
    'keeps a raw node’s %s merge tag in the HTML and the plain text',
    async (syntax, token) => {
      const { html, text } = await renderEmail(email(card()), {
        syntax,
        blocks: {
          featuredEvent: () => ({
            tagName: 'mj-raw',
            content: `<p>See ${token}</p>`
          })
        }
      })
      expect(body(html)).toContain(`<p>See ${token}</p>`)
      expect(text).toBe(`See ${token}`)
    }
  )

  it('puts a raw node in a row, unless it brings its own', async () => {
    const { html } = await rendered([
      { tagName: 'mj-raw', content: '<p>Loose</p>' },
      { tagName: 'mj-raw', content: '{% if vip %}' },
      { tagName: 'mj-raw', content: '<tr><td>Own row</td></tr>' },
      { tagName: 'mj-raw', content: '{% endif %}' }
    ])
    expect(body(html)).toMatch(
      /<tr><td style="padding:8px 24px;[^"]*"><p>Loose<\/p><\/td><\/tr>\s*\{% if vip %\}\s*<tr><td>Own row<\/td><\/tr>\s*\{% endif %\}/
    )
  })

  it('sends no image for one whose link is refused', async () => {
    const { html } = await rendered({
      tagName: 'mj-image',
      attributes: { src: 'http://a.example/okw.webp', alt: 'Okw' }
    })
    expect(elements(body(html), 'img')).toEqual([])
  })

  it('keeps a spacer at the height it’s given', async () => {
    const { html } = await rendered([
      { tagName: 'mj-text', content: 'Okw' },
      { tagName: 'mj-spacer', attributes: { height: '8px' } }
    ])
    expect(body(html)).toMatch(
      /<td\s+style="font-size:0px;word-break:break-word;"\s*>\s*<div\s+style="height:8px/
    )
  })

  it('reads an image set’s commas as part of its links', async () => {
    const image = (srcset: string) =>
      rendered({
        tagName: 'mj-image',
        attributes: { src: 'https://a.example/okw.webp', srcset }
      })
    const good = await image('https://a.example/c_fill,w_2/okw.webp 2x')
    const hidden = await image(
      'https://a.example/1.webp, http://a.example/2 2x'
    )
    const joined = await image('https://a.example/1 1x,http://a.example/2 2x')

    expect(body(good.html)).toContain('c_fill,w_2/okw.webp 2x')
    expect(body(hidden.html)).not.toContain('http://a.example')
    expect(body(joined.html)).not.toContain('http://a.example')
  })

  it.each([
    ['content that isn’t a string', { tagName: 'mj-text', content: 42 }],
    [
      'an attribute that isn’t a string',
      { tagName: 'mj-text', attributes: { height: 20 }, content: 'Okw' }
    ],
    ['an mj-table', { tagName: 'mj-table', content: '<tr></tr>' }],
    [
      'an attribute MJML doesn’t know',
      { tagName: 'mj-text', attributes: { colour: 'red' }, content: 'Okw' }
    ]
  ])('refuses %s, naming the block', async (_, output) => {
    await expect(rendered(output as never)).rejects.toThrow(/featuredEvent/)
  })

  it('takes an app’s own recipient type', async () => {
    interface Fan {
      eventName: string
    }
    const blocks: EmailBlocks<Fan> = {
      featuredEvent: (_, { recipient }) => ({
        layout: 'card',
        items: recipient ? [{ title: recipient.eventName }] : []
      })
    }
    const recipient: Fan = { eventName: 'Ochre Kite Weekender' }
    const { text } = await renderEmail(email(card()), { blocks, recipient })
    expect(text).toBe('Ochre Kite Weekender')
  })
})
