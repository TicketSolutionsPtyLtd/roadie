import babel from '@rolldown/plugin-babel'
import { type UserConfig, defineConfig } from 'tsdown'

import { devOnlyPreset } from '../../scripts/dev-only.mjs'
import {
  cacheTransforms,
  skipUnchangedWrites
} from '../../scripts/tsdown-watch.mjs'
import { shippedSources } from '../core/scripts/package-exports.mjs'
import { reactCompilerPreset } from '../core/scripts/react-compiler.config.ts'
import {
  lodashInUse,
  nothingOutside,
  vendorEntry,
  vendorLicences,
  vendorStaysApart,
  withoutNode
} from './scripts/bundle-vendor.mjs'

// Unbundle mode is load-bearing for RSC safety, and keeps 'use client' per file
// so its warning is noise — see packages/components/tsdown.config.ts.
const editor = (watch: unknown): UserConfig => ({
  entry: [...shippedSources(), `!${vendorEntry}`],
  unbundle: true,
  suppressWarnings: 'module level directive "use client"',
  // With one subpath, the common base would be src/schema and drop it from dist.
  root: 'src',
  format: ['esm'],
  platform: 'neutral',
  // The docs dev server reads only JS, so watch skips the declarations.
  dts: !watch && {
    resolve: true,
    compilerOptions: {
      composite: false,
      incremental: false
    }
  },
  sourcemap: true,
  clean: !watch,
  onSuccess: watch ? 'pnpm generate:manifest' : undefined,
  target: 'es2022',
  minify: true,
  shims: true,
  outDir: 'dist',
  outExtensions: () => ({ js: '.js' }),
  plugins: watch
    ? [
        vendorStaysApart(),
        cacheTransforms(
          babel({ presets: [devOnlyPreset, reactCompilerPreset] })
        ),
        skipUnchangedWrites()
      ]
    : [
        vendorStaysApart(),
        babel({ presets: [devOnlyPreset, reactCompilerPreset] })
      ],
  deps: {
    neverBundle: [
      'react',
      'react-dom',
      '@oztix/roadie-core',
      /^@oztix\/roadie-components/
    ]
  }
})

// The one file that carries its dependencies: see src/email/vendor.ts.
const email: UserConfig = {
  entry: { 'email/vendor': vendorEntry },
  format: ['esm'],
  platform: 'browser',
  dts: false,
  // The editor's build cleans dist for both.
  clean: false,
  target: 'es2022',
  minify: true,
  outDir: 'dist',
  outExtensions: () => ({ js: '.js' }),
  plugins: [
    withoutNode(),
    lodashInUse(),
    nothingOutside(),
    vendorLicences('../../pnpm-lock.yaml')
  ],
  deps: { alwaysBundle: [/.*/], onlyBundle: false }
}

export default defineConfig(({ watch }) => [editor(watch), email])
