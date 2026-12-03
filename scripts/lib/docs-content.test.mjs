import assert from 'node:assert/strict'
import { describe, test } from 'node:test'

import {
  EM_DASH_FILES,
  IMAGE_FILES,
  PACKAGE_DESCRIPTION_FILES,
  emDashFindings,
  externalImageFindings,
  packageDescriptionFindings,
  trackedFiles
} from './docs-content.mjs'

const lines = (findings) => findings.map(({ line }) => line)

describe('emDashFindings', () => {
  test('flags each line with an em dash', () => {
    const source = 'Doors open at 7pm.\nDoors open — 7pm.\nRows 1-10'
    assert.deepEqual(lines(emDashFindings('a.md', source)), [2])
  })

  test('passes en dashes, hyphens, and the &mdash; entity', () => {
    const source = 'rows 1–10, early-bird, 7pm &mdash; 8pm'
    assert.deepEqual(emDashFindings('a.mdx', source), [])
  })

  test('covers changesets, contributing docs, and skills', () => {
    const files = trackedFiles(EM_DASH_FILES)
    for (const file of [
      'AGENTS.md',
      'docs/contributing/PR_WORKFLOW.md',
      'skills/review/SKILL.md'
    ])
      assert.ok(files.includes(file), file)
    assert.ok(!files.some((file) => file.endsWith('CHANGELOG.md')))
  })

  test('covers package READMEs and markdown in package source', () => {
    const files = trackedFiles(EM_DASH_FILES)
    for (const file of [
      'packages/widgets/README.md',
      'packages/core/src/fonts/README.md'
    ])
      assert.ok(files.includes(file), file)
  })
})

describe('packageDescriptionFindings', () => {
  test('flags an em dash in a package description, on its line', () => {
    const source = [
      '{',
      '  "name": "@oztix/roadie-widgets",',
      '  "description": "Roadie widgets \u2014 the cart drawer"',
      '}'
    ].join('\n')
    assert.deepEqual(
      lines(packageDescriptionFindings('package.json', source)),
      [3]
    )
  })

  test('passes a package.json whose description is not a string', () => {
    assert.deepEqual(
      packageDescriptionFindings('package.json', '{"description": null}'),
      []
    )
  })

  test('passes an em dash outside the description', () => {
    const source =
      '{\n  "description": "Roadie widgets",\n  "x": "a \u2014 b"\n}'
    assert.deepEqual(packageDescriptionFindings('package.json', source), [])
  })

  test("reads each package's package.json", () => {
    const files = trackedFiles(PACKAGE_DESCRIPTION_FILES)
    for (const file of [
      'packages/widgets/package.json',
      'packages/core/package.json'
    ])
      assert.ok(files.includes(file), file)
  })
})

describe('externalImageFindings', () => {
  const check = (source) => lines(externalImageFindings('page.mdx', source))

  test('flags a third-party src in JSX, data, and markdown', () => {
    assert.deepEqual(check("<Image src='https://example.com/a.png' />"), [1])
    assert.deepEqual(check('<img src={"//cdn.example.com/a.png"} />'), [1])
    assert.deepEqual(check("{ src: 'https://images.example.com/a.jpg' }"), [1])
    assert.deepEqual(check('![Crowd](https://example.com/crowd.jpg)'), [1])
    assert.deepEqual(
      check("srcSet='/a.png 1x, https://example.com/a@2x.png 2x'"),
      [1]
    )
    assert.deepEqual(check("<img src='https://' />"), [1])
  })

  test('passes relative paths and the Oztix asset host', () => {
    assert.deepEqual(
      check(
        [
          "<Image src='/images/crowd.jpg' />",
          "<Image src='https://assets.oztix.com.au/image/a.png' />",
          '![Logo](./logo.svg)',
          "<Link href='https://example.com'>Example</Link>"
        ].join('\n')
      ),
      []
    )
  })

  test('passes the docs site, which serves docs/public, for an absolute URL', () => {
    assert.deepEqual(
      check(
        "{ src: 'https://ticketsolutionsptyltd.github.io/roadie/brand/photography/01.webp' }"
      ),
      []
    )
    assert.deepEqual(
      check("{ src: 'https://ticketsolutionsptyltd.github.io/other/a.png' }"),
      [1]
    )
  })

  test('skips test files, which hold external URLs as fixtures', () => {
    const files = trackedFiles(IMAGE_FILES)
    assert.ok(files.some((file) => file.endsWith('page.mdx')))
    assert.ok(!files.some((file) => /\.test\./.test(file)))
  })
})
