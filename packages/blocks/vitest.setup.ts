import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach, beforeAll } from 'vitest'

import { lockLayout } from '@oztix/roadie-browser-testing/jsdom'

// Stands in for jsdom's media queries (31.1 on), which match a wide screen:
// nothing matches, as on a narrow one.
function matchNothing(query: string) {
  return {
    matches: false,
    media: query,
    onchange: null,
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {},
    dispatchEvent: () => false
  } as unknown as MediaQueryList
}

// Carousel's Embla needs an IntersectionObserver; this one reports nothing,
// so no block view fires in jsdom.
lockLayout()

// Read before any test file loads, so a mock a test file sets stays.
const jsdomMatchMedia = window.matchMedia

beforeAll(() => {
  if (window.matchMedia === jsdomMatchMedia) window.matchMedia = matchNothing
})

afterEach(() => {
  cleanup()
})
