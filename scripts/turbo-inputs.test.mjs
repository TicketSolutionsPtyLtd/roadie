// Tests and their helpers are left out of the package build hash, so editing
// one doesn't rebuild the package, every package that depends on it, and the
// docs. That only holds while no shipped file imports a helper.
import assert from 'node:assert/strict'
import { execSync } from 'node:child_process'
import {
  existsSync,
  globSync,
  readFileSync,
  readdirSync,
  statSync
} from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'

import { isShipped } from '../packages/core/scripts/package-exports.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const IMPORT = /(?:from|import)\s*\(?\s*['"`]((?:\.{1,2}|@)\/[^'"`]+)['"`]/g

// build:quiet is pnpm dev's build. The docs build hashes its source with the
// same exclusions.
const builds = JSON.parse(
  execSync(
    'pnpm exec turbo run build build:quiet --filter="./packages/*" --filter=docs --dry=json',
    {
      cwd: root,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'inherit']
    }
  )
).tasks.filter((task) => task.command !== '<NONEXISTENT>')

// Docs maps @/ to its src folder.
function resolveImport(dir, from, specifier) {
  const base = specifier.startsWith('@/')
    ? join(dir, 'src', specifier.slice(2))
    : join(dirname(from), specifier)
  const stem = base.replace(/\.js$/, '')
  return [
    base,
    `${stem}.ts`,
    `${stem}.tsx`,
    join(stem, 'index.ts'),
    join(stem, 'index.tsx')
  ].find((file) => existsSync(file))
}

describe('build inputs', () => {
  it('leave out tests and test helpers', () => {
    const tested = builds.flatMap((task) =>
      Object.keys(task.inputs)
        .filter((file) => !isShipped(file))
        .map((file) => `${task.taskId}: ${file}`)
    )
    // A helper here would ship: exclude it in the package's tsdown entry and
    // in its turbo.json build inputs together.
    assert.deepEqual(tested, [])
  })

  it('cover every file the source they hash imports', () => {
    const unhashed = builds.flatMap((task) => {
      const dir = join(root, task.directory)
      const inputs = new Set(Object.keys(task.inputs))
      return [...inputs]
        .filter((file) => /\.(ts|tsx|mts|js|mjs|mdx|vue)$/.test(file))
        .flatMap((file) => {
          const path = join(dir, file)
          const source = readFileSync(path, 'utf8')
          return [...source.matchAll(IMPORT)]
            .map(([, specifier]) => resolveImport(dir, path, specifier))
            .filter((target) => target?.startsWith(join(dir, 'src')))
            .map((target) => relative(dir, target))
            .filter((target) => !isShipped(target) && !inputs.has(target))
            .map((target) => `${task.taskId}: ${file} imports ${target}`)
        })
    })
    assert.deepEqual(unhashed, [])
  })
})

// A file turbo leaves out of a package's build hash must be one the build
// leaves out of its entries too, or it ships unhashed.
describe('package build exclusions', () => {
  it("leave out only files that don't ship", () => {
    const shippedButUnhashed = builds
      .filter((task) => task.directory.startsWith('packages/'))
      .flatMap((task) => {
        const { inputs, outputs } = task.resolvedTaskDefinition
        const dir = join(root, task.directory)
        return inputs
          .filter((glob) => glob.startsWith('!src/'))
          .filter((glob) => !outputs.includes(glob.slice(1)))
          .flatMap((glob) => globSync(glob.slice(1), { cwd: dir }))
          .filter((file) => statSync(join(dir, file)).isFile())
          .filter(isShipped)
          .map((file) => `${task.taskId}: ${file}`)
      })
    assert.deepEqual(shippedButUnhashed, [])
  })
})

// roadie/canonical-class loads core's stylesheet from source, and lint has no
// ^build to bring that source into its hash.
describe('docs lint inputs', () => {
  it('cover the stylesheet canonical-class loads', () => {
    const lints = JSON.parse(
      execSync('pnpm exec turbo run lint lint:fix --filter=docs --dry=json', {
        cwd: root,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'inherit']
      })
    ).tasks
    const sheets = readdirSync(join(root, 'packages/core/src/css')).filter(
      (file) => file.endsWith('.css')
    )
    const unhashed = lints.flatMap((task) =>
      sheets
        .map((sheet) => `../packages/core/src/css/${sheet}`)
        .filter((sheet) => !(sheet in task.inputs))
        .map((sheet) => `${task.taskId}: ${sheet}`)
    )
    assert.equal(lints.length, 2)
    assert.deepEqual(unhashed, [])
  })
})

// turbo --affected picks packages by the files inside them, so an edit to a
// root file runs nothing. CI runs every package when one in ROOT_INPUTS
// changes.
describe('root files that tasks read', () => {
  const workflow = readFileSync(join(root, '.github/workflows/ci.yml'), 'utf8')
  const rootInputs = (job) => {
    const [, body] = workflow.split(new RegExp(`^  ${job}:\n`, 'm'))
    return body
      .split(/^ {2}\S/m)[0]
      .match(/ROOT_INPUTS: (.+)/)[1]
      .split(' ')
  }
  const jobs = { check: 'lint typecheck test', browser: 'test:browser' }

  for (const [job, tasks] of Object.entries(jobs)) {
    it(`are in the ${job} job's ROOT_INPUTS`, () => {
      const listed = rootInputs(job)
      const run = JSON.parse(
        execSync(`pnpm exec turbo run ${tasks} --dry=json`, {
          cwd: root,
          encoding: 'utf8',
          maxBuffer: 1024 ** 3,
          stdio: ['ignore', 'pipe', 'inherit']
        })
      ).tasks
      const covers = (path) => (file) =>
        file === path || file.startsWith(`${path}/`)
      const packages = run.map((task) => covers(task.directory))
      const read = run
        .filter((task) => tasks.split(' ').includes(task.task))
        .flatMap((task) =>
          Object.keys(task.inputs).map((file) => join(task.directory, file))
        )
        .filter((file) => !packages.some((holds) => holds(file)))

      assert.deepEqual(
        [...new Set(read)].filter(
          (file) => !listed.some((path) => covers(path)(file))
        ),
        []
      )
      assert.deepEqual(
        listed.filter((path) => !read.some(covers(path))),
        []
      )
    })
  }

  // The changes job skips the browser job on a PR that affects no package, so
  // its path check has to match these files too.
  it('start the browser job', () => {
    const [, pattern] = workflow.match(/grep -qE '(.+)' <<< "\$files"/)
    assert.deepEqual(
      rootInputs('browser').filter((file) => !new RegExp(pattern).test(file)),
      []
    )
  })
})
