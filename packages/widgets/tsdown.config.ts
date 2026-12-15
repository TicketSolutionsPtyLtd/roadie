import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'tsdown'

import { skipUnchangedWrites } from '../../scripts/tsdown-watch.mjs'

type Hook = (this: { environment?: object }, ...args: never[]) => unknown

// plugin-vue 6.1 reads `this.environment.config` in its hooks to check a dev
// server's file allow list. Only Vite sets `environment`; tsdown has no dev
// server, so an empty one is all the check needs.
function vueOutsideVite() {
  const plugin = vue() as unknown as Record<string, unknown>
  const withEnvironment = (hook: Hook): Hook =>
    function (...args) {
      this.environment ??= {}
      return hook.apply(this, args)
    }
  for (const [name, hook] of Object.entries(plugin)) {
    if (typeof hook === 'function') {
      plugin[name] = withEnvironment(hook as Hook)
    } else if (
      hook !== null &&
      typeof hook === 'object' &&
      'handler' in hook &&
      typeof hook.handler === 'function'
    ) {
      plugin[name] = { ...hook, handler: withEnvironment(hook.handler as Hook) }
    }
  }
  return plugin as unknown as ReturnType<typeof vue>
}

export default defineConfig(({ watch }) => ({
  // Object entries (not array) so the key becomes the output path; otherwise
  // tsdown collapses to the common ancestor and drops the widget layer.
  entry: {
    'cart/index': 'src/cart/index.ts',
    // Back-compat shim — re-exports `cart` for existing
    // `@oztix/roadie-widgets/cart-drawer/core` consumers.
    'cart-drawer/core/index': 'src/cart-drawer/core/index.ts',
    'cart-drawer/react/index': 'src/cart-drawer/react/index.ts',
    'cart-drawer/vue/index': 'src/cart-drawer/vue/index.ts',
    'cart-contents/react/index': 'src/cart-contents/react/index.ts',
    'cart-contents/vue/index': 'src/cart-contents/vue/index.ts'
  },
  format: ['esm'],
  platform: 'neutral',
  plugins: watch
    ? [vueOutsideVite(), skipUnchangedWrites()]
    : [vueOutsideVite()],
  // The docs dev server reads only JS, so watch skips the declarations.
  dts: !watch && {
    resolve: true,
    tsc: { vue: true },
    compilerOptions: { composite: false, incremental: false }
  },
  sourcemap: true,
  clean: !watch,
  // The docs' API reference reads the manifest, so props stay live in dev.
  onSuccess: watch ? 'pnpm generate:manifest' : undefined,
  target: 'es2022',
  minify: true,
  shims: true,
  outDir: 'dist',
  outExtensions: () => ({ js: '.js' }),
  deps: {
    neverBundle: [
      'react',
      'react-dom',
      'vue',
      'motion',
      '@number-flow/react',
      '@number-flow/vue',
      'react-focus-lock',
      'focus-trap',
      '@oztix/roadie-core',
      '@oztix/roadie-components'
    ]
  }
}))
