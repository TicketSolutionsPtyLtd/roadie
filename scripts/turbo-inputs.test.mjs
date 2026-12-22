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

// turbo --affected picks a package by the files inside it and the packages it
// depends on, so an edit to any other file its tasks read misses it. CI runs
// every package when one in ROOT_INPUTS changes.
describe('files that tasks read outside their package and its dependencies', () => {
  const workflow = readFileSync(join(root, '.github/workflows/ci.yml'), 'utf8')
  const jobBody = (job) =>
    workflow.split(new RegExp(`^  ${job}:\n`, 'm'))[1].split(/^ {2}\S/m)[0]
  const rootInputs = (job) =>
    jobBody(job)
      .match(/ROOT_INPUTS: >-\n((?: {12}.+\n)+)/)[1]
      .trim()
      .split(/\s+/)
  const dryRun = (tasks) =>
    JSON.parse(
      execSync(`pnpm exec turbo run ${tasks} --dry=json`, {
        cwd: root,
        encoding: 'utf8',
        maxBuffer: 1024 ** 3,
        stdio: ['ignore', 'pipe', 'inherit']
      })
    ).tasks.filter(
      ({ task, command }) =>
        tasks.split(' ').includes(task) && command !== '<NONEXISTENT>'
    )
  const jobs = { check: 'lint typecheck test', browser: 'test:browser' }
  const runs = Object.fromEntries(
    Object.entries(jobs).map(([job, tasks]) => [job, dryRun(tasks)])
  )
  const covers = (path) => (file) =>
    file === path || file.startsWith(`${path}/`)
  const filesOf = (task) =>
    Object.keys(task.inputs).map((file) => join(task.directory, file))

  const manifests = new Map(
    globSync(['packages/*', 'testing/*', 'docs', 'skills'], { cwd: root })
      .filter((dir) => existsSync(join(root, dir, 'package.json')))
      .map((dir) => {
        const manifest = JSON.parse(
          readFileSync(join(root, dir, 'package.json'), 'utf8')
        )
        return [manifest.name, { ...manifest, dir }]
      })
  )
  function selectedBy(name, seen = new Set()) {
    if (seen.has(name) || !manifests.has(name)) return seen
    seen.add(name)
    const { dependencies, devDependencies, peerDependencies } =
      manifests.get(name)
    for (const dependency of Object.keys({
      ...dependencies,
      ...devDependencies,
      ...peerDependencies
    })) {
      selectedBy(dependency, seen)
    }
    return seen
  }
  const outside = (task) => {
    const dirs = [...selectedBy(task.package)].map(
      (name) => manifests.get(name).dir
    )
    return filesOf(task).filter(
      (file) => !dirs.some((dir) => covers(dir)(file))
    )
  }

  for (const job of Object.keys(jobs)) {
    it(`are in the ${job} job's ROOT_INPUTS`, () => {
      const listed = rootInputs(job)
      const read = [...new Set(runs[job].flatMap(outside))]
      assert.deepEqual(
        read.filter((file) => !listed.some((path) => covers(path)(file))),
        []
      )
      assert.deepEqual(
        listed.filter((path) => !read.some(covers(path))),
        []
      )
    })
  }

  // Pooled with typecheck, which hashes them too, a test task could lose them.
  it('include the root tsconfigs in every typecheck and test task', () => {
    const missing = [...runs.check, ...runs.browser]
      .filter(({ task }) => task !== 'lint')
      .flatMap((task) =>
        ['tsconfig.base.json', 'tsconfig.react.json']
          .filter((file) => !filesOf(task).includes(file))
          .map((file) => `${task.taskId}: ${file}`)
      )
    assert.deepEqual(missing, [])
  })

  // The changes job skips the browser and build jobs on a PR that affects no
  // package, so its path check has to match these files too.
  it('start the browser and build jobs', () => {
    const [, pattern] = workflow.match(/grep -qE '(.+)' <<< "\$files"/)
    assert.deepEqual(
      rootInputs('browser').filter((file) => !new RegExp(pattern).test(file)),
      []
    )
  })

  it("reach the CSS guards in the source of packages components doesn't depend on", () => {
    // Reads which packages the sheet scans, not how anything looks.
    const sheet = readFileSync(
      // oxlint-disable-next-line roadie/no-css-source-in-jsdom
      join(root, 'packages/components/vitest.guards.css'),
      'utf8'
    )
    const scanned = [
      ...sheet.matchAll(/^@(?:source|import) '\.\.\/([\w-]+)\/src/gm)
    ].map(([, name]) => `packages/${name}/src`)
    const [guards] = dryRun('test:guards')
    const hashed = filesOf(guards)
    assert.ok(scanned.length > 0)
    assert.deepEqual(
      scanned.filter((dir) => !hashed.some(covers(dir))),
      []
    )
    assert.match(
      jobBody('browser'),
      /run: pnpm turbo test:guards --filter=@oztix\/roadie-components\n/
    )
  })
})
