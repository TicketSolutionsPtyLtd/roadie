import { afterEach, describe, expect, it, vi } from 'vitest'

// jsdom has no layout, so a block test that fakes a size or an observer
// passes without measuring anything. The setup file locks every way to fake one.
describe('the jsdom layout lock', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it.each(['getBoundingClientRect', 'clientWidth'])(
    'refuses a faked %s',
    (key) => {
      expect(() =>
        Object.defineProperty(Element.prototype, key, { value: () => 100 })
      ).toThrow(TypeError)
    }
  )

  it.each(['ResizeObserver', 'IntersectionObserver'])(
    'refuses a stubbed %s, on the global and the document’s window',
    (name) => {
      expect(() => vi.stubGlobal(name, class {})).toThrow(TypeError)
      expect(() =>
        Object.defineProperty(document.defaultView!, name, { value: class {} })
      ).toThrow(TypeError)
    }
  )
})

describe('the jsdom media stub', () => {
  it('matches no media query, as on a narrow screen', () => {
    expect(window.matchMedia('(min-width: 640px)').matches).toBe(false)
  })
})
