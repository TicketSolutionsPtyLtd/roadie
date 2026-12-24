import { describe, expect, it } from 'vitest'

import { plainText } from './plainText'

const words = (count: number) => Array(count).fill('word').join(' ')

describe('plainText', () => {
  it.each([
    [
      'marks each line of a quote',
      '<p>Hi</p><blockquote><p>Doors 7pm</p><p>Show 8pm</p></blockquote><p>Bye</p>',
      'Hi\n\n> Doors 7pm\n>\n> Show 8pm\n\nBye'
    ],
    [
      'marks a quote in a quote twice',
      '<blockquote>One<blockquote>Two</blockquote></blockquote>',
      '> One\n>\n> > Two'
    ],
    [
      'sets a list in under its item',
      '<ul><li>Bar<ul><li>Beer</li><li>Wine</li></ul></li><li>Food</li></ul>',
      ' * Bar\n   * Beer\n   * Wine\n * Food'
    ],
    [
      'lines up a list’s numbers, from its start',
      '<ol start="9"><li>Nine</li><li>Ten</li></ol>',
      ' 9.  Nine\n 10. Ten'
    ],
    [
      'numbers a list in letters',
      '<ol type="a" start="26"><li>Z</li><li>Next</li></ol>',
      ' z.  Z\n aa. Next'
    ],
    [
      'numbers a list in Roman numerals',
      '<ol type="I" start="3"><li>Three</li><li>Four</li></ol>',
      ' III. Three\n IV.  Four'
    ],
    [
      'keeps the lines and spaces of preformatted text',
      '<pre>Row A\n  Seat 1\n\n  Seat 2</pre>',
      'Row A\n  Seat 1\n\n  Seat 2'
    ],
    [
      'draws a rule',
      '<p>One</p><hr><p>Two</p>',
      `One\n\n${'-'.repeat(78)}\n\nTwo`
    ],
    [
      'breaks a line at br, and joins a word at wbr',
      '<p>super<wbr>long<br>next</p>',
      'superlong\nnext'
    ],
    [
      'reads entities',
      '<p>Fish &amp; chips &lt;$20&gt; caf&eacute;</p>',
      'Fish & chips <$20> café'
    ],
    [
      'leaves out styles, scripts and comments',
      '<style>p{}</style><script>x()</script><p>Seen</p><!-- not -->',
      'Seen'
    ],
    [
      'keeps the spaces between inline text',
      '<p>One <b>two</b><i>three</i>\n four</p>',
      'One twothree four'
    ]
  ])('%s', (_, html, text) => {
    expect(plainText(html)).toBe(text)
  })

  it('wraps a line at 78 characters, inside a quote too', () => {
    expect(plainText(`<p>${words(20)}</p>`)).toBe(`${words(15)}\n${words(5)}`)
    expect(plainText(`<blockquote>${words(20)}</blockquote>`)).toBe(
      `> ${words(15)}\n> ${words(5)}`
    )
  })

  it('keeps a word longer than a line whole', () => {
    const long = 'a'.repeat(100)
    expect(plainText(`<p>${long} b</p>`)).toBe(`${long}\nb`)
  })
})
