import babel from '@rolldown/plugin-babel'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { playwright } from '@vitest/browser-playwright'
import { fileURLToPath } from 'node:url'
import { runnerImport } from 'vite'
import { configDefaults, defineConfig } from 'vitest/config'
import { BaseSequencer, type BrowserCommand } from 'vitest/node'

import { pointer } from '@oztix/roadie-browser-testing/config'

import {
  browserInstances,
  browserRetry,
  browserRunOptions,
  sizeBalanced,
  quarantineInclude
} from '../../vitest.browsers.config.ts'
import { reactCompilerPreset } from '../core/scripts/react-compiler.config.ts'
import type { EmailBlockOutput } from './src/email/index.ts'
import type { EditorValue } from './src/schema/index.ts'

const reducedMotion: BrowserCommand<[active: boolean]> = ({ page }, active) =>
  page.emulateMedia({ reducedMotion: active ? 'reduce' : 'no-preference' })

// Loaded once, outside the browser's own pipeline, so MJML stays in Node. In
// watch mode, restart to see a change to the renderer.
let loaded: Promise<{ module: typeof import('./src/email/index.ts') }>
const emailModule = () =>
  (loaded ??= runnerImport(`${ROOT}src/email/index.ts`, { configFile: false }))

/** What `renderEmail` sends, as MJML runs only in Node. Each app block sends its output. */
const sentEmail: BrowserCommand<
  [value: EditorValue, outputs?: Record<string, EmailBlockOutput>]
> = async (_, value, outputs = {}) => {
  const { module } = await emailModule()
  const blocks = Object.fromEntries(
    Object.entries(outputs).map(([name, output]) => [name, () => output])
  )
  const { html } = await module.renderEmail(
    { kind: 'design', value },
    {
      blocks,
      syntax: 'liquid',
      variables: [{ key: 'vip', label: 'VIP', tokens: { liquid: '{{ vip }}' } }]
    }
  )
  // As the sending system leaves an email whose rules all hold.
  return html.replace(/\{%.*?%\}/g, '')
}

const BROWSER_TESTS = 'src/**/*.browser.test.{ts,tsx}'
const ROOT = fileURLToPath(new URL('./', import.meta.url))

export default defineConfig({
  plugins: [react(), babel({ presets: [reactCompilerPreset] })],
  resolve: {
    dedupe: ['react', 'react-dom']
  },
  server: {
    fs: {
      allow: ['../..']
    }
  },
  test: {
    ...browserRunOptions,
    sequence: { sequencer: sizeBalanced(BaseSequencer) },
    globals: true,
    projects: [
      {
        extends: true,
        test: {
          name: 'node',
          environment: 'node',
          exclude: [...configDefaults.exclude, BROWSER_TESTS]
        }
      },
      {
        extends: true,
        plugins: [tailwindcss()],
        optimizeDeps: {
          include: [
            '@oztix/roadie-components/badge',
            '@oztix/roadie-components/button',
            '@oztix/roadie-components/callout',
            '@oztix/roadie-components/dialog',
            '@oztix/roadie-components/field',
            '@oztix/roadie-components/fieldset',
            '@oztix/roadie-components/menu',
            '@oztix/roadie-components/popover',
            '@oztix/roadie-components/prose',
            '@oztix/roadie-components/radio-group',
            '@oztix/roadie-components/scroll-area',
            '@oztix/roadie-components/select',
            '@oztix/roadie-components/skeleton',
            '@oztix/roadie-components/toggle',
            '@oztix/roadie-components/toggle-group',
            '@oztix/roadie-components/toolbar',
            '@oztix/roadie-components/tooltip',
            '@phosphor-icons/react',
            '@testing-library/jest-dom/vitest',
            '@testing-library/react',
            '@tiptap/core',
            '@tiptap/extension-heading',
            '@tiptap/extension-link',
            '@tiptap/extensions',
            '@tiptap/pm/model',
            '@tiptap/pm/state',
            '@tiptap/pm/view',
            '@tiptap/react',
            '@tiptap/react/menus',
            '@tiptap/starter-kit',
            'class-variance-authority',
            'react/compiler-runtime',
            'react/jsx-dev-runtime',
            'react/jsx-runtime',
            'react-dom',
            'react-dom/client',
            'react-dom/server'
          ]
        },
        test: {
          name: 'browser',
          include: quarantineInclude(ROOT, [BROWSER_TESTS]),
          setupFiles: ['./vitest.setup.ts'],
          retry: browserRetry,
          browser: {
            enabled: true,
            headless: true,
            provider: playwright(),
            viewport: { width: 1280, height: 800 },
            commands: { pointer, reducedMotion, sentEmail },
            instances: browserInstances
          }
        }
      }
    ]
  }
})
