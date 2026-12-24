// The build of src/email/vendor.ts: the email packages in one file, with the
// licences they ask to travel with them.
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { isBuiltin } from 'node:module'
import path from 'node:path'

const VENDOR = 'src/email/vendor.ts'
const LICENCE_FILE = /^(licen[cs]e|copying|notice)([.-].*)?$/i

/** Leaves the vendor file out of the main build, which imports it instead. */
export const vendorEntry = VENDOR
export const vendorStaysApart = () => ({
  name: 'vendor-stays-apart',
  resolveId: (id) =>
    id === './vendor' ? { id: './vendor.js', external: true } : undefined
})

// MJML reads files only for `mj-include` and `.mjmlconfig`, which
// `renderEmail` never uses. Without them the file runs in a browser too, as
// the docs previews need. Any other Node module may be one it does use.
const UNUSED = new Set(['fs', 'path'])
export const withoutNode = () => ({
  name: 'without-node',
  resolveId: {
    order: 'pre',
    handler(id) {
      if (!isBuiltin(id)) return
      if (UNUSED.has(id.replace(/^node:/, ''))) return '\0without-node'
      this.error(
        `The email bundle imports ${id}, which a browser doesn't have.`
      )
    }
  },
  load: (id) => (id === '\0without-node' ? 'export default {}' : undefined)
})

// MJML takes some twenty of lodash's functions, but asks for all of it.
const LODASH = [
  'each',
  'escapeRegExp',
  'filter',
  'find',
  'forEach',
  'get',
  'identity',
  'isEmpty',
  'isFunction',
  'isNil',
  'isObject',
  'kebabCase',
  'map',
  'min',
  'negate',
  'omit',
  'omitBy',
  'range',
  'reduce',
  'repeat',
  'some'
]
const LODASH_ID = '\0lodash-in-use'
// `lodash/fp` brings all of lodash. MJML joins a background's parts with it.
const LODASH_FP = {
  filter: '(test) => (list) => list.filter(test)',
  flow: '(...steps) => (value) => steps.reduce((held, step) => step(held), value)',
  identity: '(value) => value',
  join: '(between) => (list) => list.join(between)'
}
const LODASH_FP_ID = '\0lodash-fp-in-use'
let lodashFolder
export const lodashInUse = () => ({
  name: 'lodash-in-use',
  resolveId: {
    order: 'pre',
    // Only MJML's packages can see lodash, so it's found from the one asking.
    async handler(id, importer) {
      if (id === 'lodash/fp') return LODASH_FP_ID
      if (id.startsWith('lodash/')) {
        this.error(`${importer} asks for ${id}, which the bundle leaves out.`)
      }
      if (id !== 'lodash') return
      const all = await this.resolve(id, importer, { skipSelf: true })
      if (!all || all.external) this.error('lodash was not found.')
      lodashFolder = path.dirname(all.id)
      return LODASH_ID
    }
  },
  load(id) {
    if (id === LODASH_ID) {
      return LODASH.map(
        (name) =>
          `export { default as ${name} } from ${JSON.stringify(path.join(lodashFolder, `${name}.js`))}`
      ).join('\n')
    }
    if (id === LODASH_FP_ID) {
      return Object.entries(LODASH_FP)
        .map(([name, code]) => `export const ${name} = ${code}`)
        .join('\n')
    }
  },
  // One missing from the list would only fail once an email needed it.
  transform(code, id) {
    if (!id.includes('/mjml')) return
    const uses = (pattern, names) => {
      for (const [, name] of code.matchAll(pattern)) {
        if (name !== 'default' && !names.includes(name)) {
          this.error(
            `${id} uses lodash's ${name}, which the bundle leaves out.`
          )
        }
      }
    }
    uses(/\b_?lodash\d*\.(\w+)/g, LODASH)
    uses(/\b_fp\d*\.(\w+)/g, Object.keys(LODASH_FP))
  }
})

/** Fails on a package the bundle can't hold: an app wouldn't have it. */
export const nothingOutside = () => ({
  name: 'nothing-outside',
  resolveId: {
    order: 'pre',
    async handler(id, importer, { kind } = {}) {
      if (!importer || kind === 'new-url') return
      const found = await this.resolve(id, importer, { skipSelf: true })
      if (!found || found.external) {
        this.error(`${importer} asks for ${id}, which isn't in the bundle.`)
      }
      return found
    }
  }
})

function packageOf(id) {
  let dir = path.dirname(id.split('?')[0].replace(/^\0/, ''))
  while (dir.includes('node_modules')) {
    const file = path.join(dir, 'package.json')
    if (existsSync(file)) {
      const { name, version, license } = JSON.parse(readFileSync(file, 'utf8'))
      if (name && version) return { dir, name, version, license }
    }
    dir = path.dirname(dir)
  }
}

const isOurs = (id) =>
  id === '\0without-node' ||
  id === '\0rolldown/runtime.js' ||
  id === LODASH_ID ||
  id === LODASH_FP_ID ||
  id === path.resolve(import.meta.dirname, '..', VENDOR)

/**
 * One entry for each package in the bundle, by name then version, and the
 * modules that belong to none, which nothing would audit or license.
 */
export function bundledPackages(moduleIds) {
  const found = new Map()
  const unknown = []
  for (const id of moduleIds) {
    const entry = packageOf(id)
    if (entry) found.set(`${entry.name}@${entry.version}`, entry)
    else if (!isOurs(id)) unknown.push(id)
  }
  const packages = [...found]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([, entry]) => entry)
  return { packages, unknown }
}

/** What `pnpm audit` can't see: a bundled version the lockfile doesn't hold. */
export function unaudited(packages, lockfile) {
  return packages
    .map(({ name, version }) => `${name}@${version}`)
    .filter(
      (key) =>
        !new RegExp(`^ {2}'?${RegExp.escape(key)}'?:`, 'm').test(lockfile)
    )
}

export function licenceText({ dir, name, version, license }) {
  const files = readdirSync(dir).filter((file) => LICENCE_FILE.test(file))
  const text = files
    .map((file) => readFileSync(path.join(dir, file), 'utf8').trim())
    .join('\n\n')
  return `${name} ${version}\nLicence: ${license}\n\n${text || 'The package ships no licence file.'}`
}

/** Writes the licences, and fails on a version `pnpm audit` can't check. */
export const vendorLicences = (lockfile) => ({
  name: 'vendor-licences',
  generateBundle(_, bundle) {
    const { packages, unknown } = bundledPackages(
      Object.values(bundle).flatMap((chunk) => Object.keys(chunk.modules ?? {}))
    )
    const missing = [
      ...unknown,
      ...unaudited(packages, readFileSync(lockfile, 'utf8'))
    ]
    if (packages.length === 0 || missing.length > 0) {
      this.error(
        `The email bundle holds ${missing.join(', ') || 'no packages'}, which pnpm-lock.yaml doesn't, so pnpm audit can't check it.`
      )
    }
    this.emitFile({
      type: 'asset',
      fileName: 'email/vendor.LICENSES.txt',
      source: packages.map(licenceText).join(`\n\n${'-'.repeat(72)}\n\n`) + '\n'
    })
  }
})
