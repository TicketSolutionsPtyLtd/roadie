import mjml2html from 'mjml'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

import { bundledPackages, unaudited } from './bundle-vendor.mjs'

const lockfile = `packages:

  '@selderee/plugin-htmlparser2@0.12.0':
    resolution: {integrity: sha512-a}

  domutils@4.1.2:
    resolution: {integrity: sha512-b}
`

describe('unaudited', () => {
  it('passes the versions the lockfile holds', () => {
    expect(
      unaudited(
        [
          { name: 'domutils', version: '4.1.2' },
          { name: '@selderee/plugin-htmlparser2', version: '0.12.0' }
        ],
        lockfile
      )
    ).toEqual([])
  })

  it('names a version the lockfile doesn’t hold', () => {
    expect(
      unaudited(
        [
          { name: 'domutils', version: '3.2.2' },
          { name: 'utils', version: '4.1.2' }
        ],
        lockfile
      )
    ).toEqual(['domutils@3.2.2', 'utils@4.1.2'])
  })
})

describe('bundledPackages', () => {
  it('names a module that belongs to no package', () => {
    const { packages, unknown } = bundledPackages([
      '\0rolldown/runtime.js',
      fileURLToPath(new URL('../src/email/vendor.ts', import.meta.url)),
      fileURLToPath(import.meta.resolve('mjml')),
      '/elsewhere/parser.js'
    ])
    expect(packages.map(({ name }) => name)).toEqual(['mjml'])
    expect(unknown).toEqual(['/elsewhere/parser.js'])
  })
})

describe('the patched mjml-core', () => {
  const head = (tagName: string, extra: object) => ({
    tagName: 'mjml',
    attributes: {},
    children: [
      {
        tagName: 'mj-head',
        attributes: {},
        children: [{ tagName, attributes: {}, ...extra }]
      },
      { tagName: 'mj-body', attributes: {}, children: [] }
    ]
  })

  it.each([
    [
      'inline styles',
      head('mj-style', {
        attributes: { inline: 'inline' },
        content: '.a { color: red }'
      })
    ],
    [
      'mj-html-attributes',
      head('mj-html-attributes', {
        children: [
          {
            tagName: 'mj-selector',
            attributes: { path: '.a' },
            children: [
              {
                tagName: 'mj-html-attribute',
                attributes: { name: 'data-a' },
                content: 'b'
              }
            ]
          }
        ]
      })
    ]
  ])('says %s are left out', async (name, tree) => {
    await expect(mjml2html(tree)).rejects.toThrow(
      `@oztix/roadie-editor leaves MJML's ${name} out`
    )
  })
})
