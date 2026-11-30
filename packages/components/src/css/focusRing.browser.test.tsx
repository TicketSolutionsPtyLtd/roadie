import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import { apcaLc, flatten, over } from '@oztix/roadie-browser-testing/contrast'
import { useStylesheet } from '@oztix/roadie-browser-testing/stylesheet'

import roadieCss from '../../vitest.browser.css?inline'
import { focusAfterKey, focusRing, plainLinkRing } from './testUtils'

const STILL = '*, *::before, *::after { transition-duration: 0s !important }'

let removeStylesheets = () => {}
beforeAll(() => {
  const removeRoadie = useStylesheet(roadieCss)
  const removeStill = useStylesheet(STILL)
  removeStylesheets = () => {
    removeRoadie()
    removeStill()
  }
})
afterAll(() => removeStylesheets())
afterEach(() => {
  document.body.replaceChildren()
  document.documentElement.classList.remove('dark')
})

function element(markup: string, within: HTMLElement = document.body) {
  const template = document.createElement('template')
  template.innerHTML = markup
  const node = template.content.firstElementChild as HTMLElement
  within.append(node)
  return node
}

const opacityToken = (name: string) =>
  parseFloat(
    getComputedStyle(document.documentElement).getPropertyValue(name)
  ) / 100

/** The ring's step of a scale (9, or 11 in dark mode) at the given alpha, as the browser serialises it. */
function ringStepAt(scale: string, alpha: number) {
  const step = document.documentElement.classList.contains('dark') ? 11 : 9
  const probe = element(
    `<span style="color: var(--color-${scale}-${step})"></span>`
  )
  const { color } = getComputedStyle(probe)
  probe.remove()
  return color.replace(/\)$/, ` / ${alpha})`)
}

describe('base focus ring', () => {
  it.each([
    ['light', false, '--focus-ring-opacity'],
    ['dark', true, '--focus-ring-opacity']
  ])(
    'shows a plain link a 4px accent ring with no gap in %s mode',
    async (_mode, dark, opacity) => {
      document.documentElement.classList.toggle('dark', dark)

      const ring = await plainLinkRing()

      expect(ring).toEqual({
        style: 'solid',
        width: '4px',
        color: ringStepAt('accent', opacityToken(opacity)),
        offset: '0px'
      })
    }
  )

  it.each(['danger', 'success', 'brand'])(
    'keeps a plain link’s ring accent inside a %s intent',
    async (intent) => {
      const parent = element(`<div class="intent-${intent}"></div>`)

      const ring = await plainLinkRing(parent)

      expect(ring.color).toBe(
        ringStepAt('accent', opacityToken('--focus-ring-opacity'))
      )
    }
  )

  it('colours an invalid control’s ring danger', async () => {
    const input = await focusAfterKey(
      element('<input aria-invalid="true" aria-label="Email" />')
    )

    expect(focusRing(input).color).toBe(
      ringStepAt('danger', opacityToken('--focus-ring-opacity'))
    )
  })

  it('gives a plain button the same ring as a plain link', async () => {
    const expected = await plainLinkRing()

    const button = await focusAfterKey(
      element('<button type="button">Buy tickets</button>')
    )

    expect(focusRing(button)).toEqual(expected)
  })
})

describe('one focus ring', () => {
  it.each(['is-focusable', 'is-interactive'])(
    'gives %s the base ring, inside an intent too',
    async (className) => {
      for (const parent of [
        document.body,
        element('<div class="intent-danger"></div>')
      ]) {
        const expected = await plainLinkRing(parent)

        const target = await focusAfterKey(
          element(`<div class="${className}" tabindex="0">Region</div>`, parent)
        )

        expect(focusRing(target)).toEqual(expected)
        target.remove()
      }
    }
  )
})

describe('focus ring contrast', () => {
  // A soft ring still has to show: step 9 at 30% measured Lc 0 on a dark
  // surface, so dark mode mixes step 11 at 50%.
  it.each([
    ['light', false, 15],
    ['dark', true, 25]
  ])('stands out from the page in %s mode', async (_mode, dark, floor) => {
    document.documentElement.classList.toggle('dark', dark)
    for (const token of ['--focus-ring-color', '--focus-ring-color-danger']) {
      const surface = element('<div class="bg-normal"></div>')
      const page = flatten(
        '#fff',
        getComputedStyle(document.body).backgroundColor,
        getComputedStyle(surface).backgroundColor
      )
      const probe = element(
        `<span style="color: var(${token})"></span>`,
        surface
      )
      const ring = over(page, getComputedStyle(probe).color)
      surface.remove()

      expect(Math.abs(apcaLc(ring, page)), token).toBeGreaterThanOrEqual(floor)
    }
  })
})
