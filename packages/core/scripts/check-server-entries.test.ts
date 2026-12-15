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
