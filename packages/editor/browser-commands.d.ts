import type { PointerStep } from '@oztix/roadie-browser-testing/config'

import type { EmailBlockOutput } from './src/email'
import type { EditorValue } from './src/schema'

declare module 'vitest/browser' {
  interface BrowserCommands {
    /** Drives a real mouse, in the test frame's CSS pixels. */
    pointer: (steps: PointerStep[]) => Promise<void>
    reducedMotion: (active: boolean) => Promise<void>
    /**
     * The HTML `renderEmail` sends, as MJML runs only in Node. `outputs` is
     * what each app block sends, by its name. A `vip` merge tag is there for
     * rules, and what a rule shows is sent with its tags left out.
     */
    sentEmail: (
      value: EditorValue,
      outputs?: Record<string, EmailBlockOutput>
    ) => Promise<string>
  }
}

export {}
