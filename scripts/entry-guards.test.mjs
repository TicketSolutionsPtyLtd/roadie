// A script that compares process.argv[1] with its own path does nothing when
// it's started through a symlink (Node resolves the module, not argv), and
// exits 0. `import.meta.main` (or `require.main === module`) holds either way.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'

const ARGV_1 = /\bargv\s*(?:(?:\?\.)?\s*\[\s*1\s*\]|\??\.\s*at\(\s*1\s*\))/
const SELF = /\bimport\.meta\.(?:url|filename|dirname)\b|\b__(?:file|dir)name\b/
// Code here has no semicolons, so a statement also ends where the next begins.
const STATEMENT_END =
  /[;}]|(?<!\$)\{|\n\s*\n|\n(?=\s*(?:const|let|var|if|export|import|function|return|await)\b)/

function selfEntryChecks(source) {
  const found = []
  let line = 1
  // The capture keeps each separator, so its newlines still count.
  for (const statement of source.split(
    new RegExp(`(${STATEMENT_END.source})`)
  )) {
    if (ARGV_1.test(statement) && SELF.test(statement)) {
      const offset = statement.search(ARGV_1)
      found.push(line + (statement.slice(0, offset).match(/\n/g) ?? []).length)
    }
    line += (statement.match(/\n/g) ?? []).length
  }
  return found
}

describe('selfEntryChecks', () => {
  const flagged = [
    'if (process.argv[1] === fileURLToPath(import.meta.url)) {',
    'if (import.meta.url === pathToFileURL(process.argv[1]).href) {',
    "if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {",
    'if (process.argv[1] === import.meta.filename) {',
    'if (process.argv.at(1) === import.meta.filename) {',
    'if (path.resolve(process.argv[1]) === __filename) main()',
    'if (\n  process.argv[1] ===\n  fileURLToPath(import.meta.url)\n) {',
    'const isMain =\n  import.meta.url ===\n  pathToFileURL(process.argv.at(1)).href',
    'if (process.argv?.[1] === fileURLToPath(import.meta.url)) {',
    'if (process.argv?.at(1) === import.meta.filename) {',
    'if (import.meta.url === `file://${process.argv[1]}`) {',
    "if (process.argv[1] === join(import.meta.dirname, 'build.mjs')) {",
    "if (process.argv[1] === path.join(__dirname, 'build.js')) main()"
  ]
  for (const source of flagged) {
    it(`flags ${JSON.stringify(source)}`, () => {
      assert.equal(selfEntryChecks(source).length, 1)
    })
  }

  const allowed = [
    'if (import.meta.main) {',
    'if (require.main === module) {',
    "const require = createRequire(import.meta.url)\nconst out = process.argv[2] ?? 'a'",
    'const target = process.argv[1]\nconst require = createRequire(import.meta.url)'
  ]
  for (const source of allowed) {
    it(`allows ${JSON.stringify(source)}`, () => {
      assert.deepEqual(selfEntryChecks(source), [])
    })
  }

  it('names the line the check starts on', () => {
    assert.deepEqual(
      selfEntryChecks(
        'const a = 1\n\nif (\n  process.argv[1] ===\n  __filename\n) {'
      ),
      [4]
    )
  })
})

describe('tracked scripts', () => {
  it('check they are the entry with import.meta.main, not argv', () => {
    const root = fileURLToPath(new URL('..', import.meta.url))
    const self = 'scripts/entry-guards.test.mjs'
    const files = execFileSync(
      'git',
      [
        'ls-files',
        '-z',
        '--',
        '*.js',
        '*.mjs',
        '*.cjs',
        '*.jsx',
        '*.ts',
        '*.mts',
        '*.cts',
        '*.tsx'
      ],
      { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }
    )
      .split('\0')
      .filter((file) => file && file !== self)

    const hits = files.flatMap((file) => {
      let source
      try {
        source = readFileSync(join(root, file), 'utf8')
      } catch (error) {
        // Deleted in the working tree but not yet staged.
        if (error.code === 'ENOENT') return []
        throw error
      }
      return selfEntryChecks(source).map((line) => `${file}:${line}`)
    })

    assert.deepEqual(
      hits,
      [],
      'Use `if (import.meta.main)`: argv[1] is the symlink, not the module.'
    )
  })
})
