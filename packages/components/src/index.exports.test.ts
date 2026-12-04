import ts from 'typescript'
import { describe, expect, it } from 'vitest'

import { readExports } from '../../core/scripts/package-exports.mjs'

// The package's tsconfig has no Node types, so files go through ts.sys.
const PACKAGE_DIR = expect.getState().testPath!.replace(/\/src\/[^/]+$/, '')

// Subpath-only on purpose: the illustrations are an asset set, _snapshot is
// Countdown's test seam, and Combobox and Autocomplete each export their own
// useFilter, Filter, and FilterOptions, where the barrel can carry only one
// (Combobox's).
const SUBPATH_ONLY: Record<string, string[] | 'all'> = {
  './spot-illustrations': 'all',
  './countdown': ['_snapshot'],
  './autocomplete': ['useFilter', 'Filter', 'FilterOptions']
}

function subpathEntries() {
  return readExports(PACKAGE_DIR).flatMap(({ subpath, kind, source }) => {
    if (subpath === '.' || kind !== 'js') return []
    if (!source) throw new Error(`No source for ${subpath}`)
    return [{ subpath, source }]
  })
}

function exportsOf(files: string[]) {
  const config = ts.getParsedCommandLineOfConfigFile(
    `${PACKAGE_DIR}/tsconfig.json`,
    {},
    { ...ts.sys, onUnRecoverableConfigFileDiagnostic: () => {} }
  )
  const program = ts.createProgram(files, { ...config?.options, noEmit: true })
  const checker = program.getTypeChecker()
  // A re-export is an alias, so resolve it: the barrel and the subpath must
  // reach the same declaration, not just share a name.
  const resolve = (symbol: ts.Symbol) =>
    symbol.flags & ts.SymbolFlags.Alias
      ? checker.getAliasedSymbol(symbol)
      : symbol
  return (file: string) => {
    const module = checker.getSymbolAtLocation(program.getSourceFile(file)!)!
    return new Map(
      checker
        .getExportsOfModule(module)
        .map((symbol) => [symbol.name, resolve(symbol)])
    )
  }
}

describe('root barrel', () => {
  it('exports everything each component subpath exports, from the same module', () => {
    const barrel = `${PACKAGE_DIR}/src/index.tsx`
    const entries = subpathEntries()
    const exportsIn = exportsOf([barrel, ...entries.map((e) => e.source)])
    const inBarrel = exportsIn(barrel)

    const problems = entries.flatMap(({ subpath, source }) => {
      const skip = SUBPATH_ONLY[subpath]
      if (skip === 'all') return []
      return [...exportsIn(source)].flatMap(([name, symbol]) => {
        if (skip?.includes(name)) return []
        const fromBarrel = inBarrel.get(name)
        if (!fromBarrel) return [`${subpath}: ${name} is missing`]
        if (fromBarrel !== symbol) {
          return [`${subpath}: ${name} comes from a different module`]
        }
        return []
      })
    })

    expect(problems).toEqual([])
  }, 60_000)
})
