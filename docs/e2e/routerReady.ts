import type { Page } from 'playwright'

/**
 * Waits for Next's router to take over the page: it patches `pushState` once
 * it has hydrated and replaced the history entry. A hash pushed before then
 * is dropped, and a link clicked before then loads a whole page. Network idle
 * can come first, and `history.state` outlives a reload, so neither will do.
 */
export const routerReady = (page: Page) =>
  page.waitForFunction(
    () => !String(window.history.pushState).includes('[native code]')
  )

/**
 * Waits for a page `goto` loaded to settle: hydrated, with its fonts ready.
 * Before hydration the layout can differ, such as guideline cards stacked one
 * to a row. It doesn't wait for network idle, which a slow request can hold
 * past the timeout and which says nothing about hydration. A test that needs
 * an image waits for that element itself.
 *
 * The export streams a page's content in a hidden `S:` div at the end of the
 * body, which React's inline script moves into place on a later frame. When
 * hydration wins that race, React renders its own copy, and both are in the
 * document until the script removes the hidden one.
 */
export async function settled(page: Page) {
  await routerReady(page)
  await page.waitForFunction(
    () => !document.querySelector('body > div[hidden][id^="S:"]')
  )
  await page.evaluate(() => document.fonts.ready)
}
