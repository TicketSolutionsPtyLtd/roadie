#!/usr/bin/env node
// Fails if the bundled email renderer in dist doesn't write what the packages
// it was built from do. The src tests run those packages, never the bundle.
import { convert } from 'html-to-text'
import mjml2html from 'mjml'
import assert from 'node:assert/strict'

import * as vendor from '../dist/email/vendor.js'

const node = (tagName, attributes = {}, rest = {}) => ({
  tagName,
  attributes,
  ...rest
})

const email = () =>
  node(
    'mjml',
    {},
    {
      children: [
        node(
          'mj-head',
          {},
          {
            children: [
              node('mj-title', {}, { content: 'Ochre Kite Weekender' }),
              node('mj-style', {}, { content: '.note { color: #111111 }' })
            ]
          }
        ),
        node(
          'mj-body',
          {},
          {
            children: [
              node(
                'mj-section',
                {},
                {
                  children: [
                    node(
                      'mj-column',
                      {},
                      {
                        children: [
                          node(
                            'mj-text',
                            { 'css-class': 'note' },
                            {
                              content:
                                '<h1>Gates open</h1><ul><li>7pm &amp; 8pm</li></ul>'
                            }
                          ),
                          node('mj-image', {
                            src: 'https://example.com/a.png',
                            alt: 'The stage'
                          }),
                          node(
                            'mj-button',
                            { href: 'https://example.com' },
                            { content: 'Get tickets' }
                          ),
                          node(
                            'mj-raw',
                            {},
                            { content: '<!-- kept --><p>Raw</p>' }
                          )
                        ]
                      }
                    )
                  ]
                }
              )
            ]
          }
        )
      ]
    }
  )

const options = { validationLevel: 'strict', fonts: {}, keepComments: false }
const { html } = await mjml2html(email(), options)
const bundled = await vendor.mjml2html(email(), options)
const fix = 'dist/email/vendor.js differs from the packages it bundles'
assert.match(html, /Get tickets/)
assert.equal(bundled.html, html, fix)
assert.equal(vendor.convert(html), convert(html), fix)
