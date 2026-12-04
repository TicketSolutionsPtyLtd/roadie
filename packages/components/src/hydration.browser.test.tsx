import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { commands, page, server } from 'vitest/browser'

import { useStylesheet } from '@oztix/roadie-browser-testing/stylesheet'

import roadieCss from '../vitest.browser.css?inline'
import { type Fixture, hydrationShift } from './utils/hydrationTestUtils'

// One file per component, each export a fixture: a component with no props.
const files = import.meta.glob<Record<string, Fixture>>(
  './components/*/*.ssr.tsx',
  { eager: true }
)
const fixtures = Object.entries(files).flatMap(([file, exports]) =>
  Object.entries(exports).map(([name, Fixture]) => ({ file, name, Fixture }))
)

// Every run reads this moment, on the server and the client, so a fixture that
// reads the clock paints the same today as on the day it was proven. November
// 2026 fills six weeks, as the Calendar's stand-in month does.
const NOW = Date.UTC(2026, 10, 18, 2)

let removeStylesheet = () => {}
beforeAll(() => {
  removeStylesheet = useStylesheet(roadieCss)
  // Only Date: the settling waits run on real timers and frames.
  vi.useFakeTimers({ toFake: ['Date'], now: NOW })
  // Every run reads as a Mac, the keyboard whose keys shift, on any machine.
  const userAgentData = { platform: 'macOS' }
  Object.defineProperty(navigator, 'userAgentData', {
    value: userAgentData,
    configurable: true
  })
})
afterAll(async () => {
  removeStylesheet()
  vi.useRealTimers()
  Reflect.deleteProperty(navigator, 'userAgentData')
  await page.viewport(1920, 1080)
})

describe.skipIf(server.browser !== 'chromium')('the clock', () => {
  it('reads the same moment on the server and the client', async () => {
    const html = await commands.serverRender(
      './utils/clock.ssr.tsx',
      'Now',
      NOW
    )
    const moment = new Date(NOW).toISOString()
    expect(html).toBe(`<time>${moment}</time>`)
    expect(new Date().toISOString()).toBe(moment)
  })
})

// Chromium only: the fixtures were proven there, and Node words dates as it does.
describe.skipIf(server.browser !== 'chromium').each([390, 1280])(
  'hydrating at %ipx wide',
  (width) => {
    beforeAll(() => page.viewport(width, 900))

    it.each(fixtures)(
      'keeps $file $name where the server painted it',
      { timeout: 20_000 },
      async ({ file, name, Fixture }) => {
        const html = await commands.serverRender(file, name, NOW)
        const allowance = Fixture.allowance?.[width]
        expect(await hydrationShift(html, <Fixture />, allowance)).toEqual([])
      }
    )
  }
)
