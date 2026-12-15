import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, symlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

import { isClientModule } from './check-server-entries.mjs'

describe('isClientModule', () => {
  it.each([
    ["'use client'\nexport const x = 1", true],
    ['"use client";\nexport const x = 1', true],
    ['/* license */// note\n  /** doc ***/\n"use client"', true],
    ["// 'use client'\nexport const x = 1", false],
    ["/* a */\nconst x = 1\n/* b */\n'use client'", false],
    ["/* unclosed 'use client'", false],
    ['export const x = 1', false],
    [`/*${'*//*'.repeat(10_000)}*/x`, false],
    [`//${'//'.repeat(10_000)}\nx`, false]
  ])('classifies %j as %s', (source, expected) => {
    expect(isClientModule(source)).toBe(expected)
  })
})

describe('check-server-entries', () => {
  it.skipIf(process.platform === 'win32')(
    'runs when it is started through a symlink',
    () => {
      const dir = mkdtempSync(join(tmpdir(), 'check-server-entries-'))
      try {
        const link = join(dir, 'check.mjs')
        symlinkSync(
          fileURLToPath(new URL('check-server-entries.mjs', import.meta.url)),
          link
        )

        const run = spawnSync(process.execPath, [link], {
          cwd: fileURLToPath(new URL('..', import.meta.url)),
          encoding: 'utf8'
        })

        expect(run.stderr).toContain('--conditions=react-server')
        expect(run.status).toBe(1)
      } finally {
        rmSync(dir, { recursive: true, force: true })
      }
    }
  )
})
