import { afterEach, describe, expect, it } from 'vitest'

import { STRONG_BUTTON_CLASS } from '../email/strongButton'
import { simulatedDark } from './EmailPreviewFrame'

afterEach(() => {
  document.body.innerHTML = ''
})

async function frameOf(html: string) {
  const frame = document.createElement('iframe')
  const loaded = new Promise((resolve) =>
    frame.addEventListener('load', resolve)
  )
  frame.srcdoc = simulatedDark(html)
  document.body.append(frame)
  await loaded
  const doc = frame.contentDocument!
  return (selector: string) =>
    frame.contentWindow!.getComputedStyle(doc.querySelector(selector)!).filter
}

describe('simulatedDark', () => {
  it('turns a strong button back, so it keeps its colours, as most mail apps do', async () => {
    const filterOf = await frameOf(
      `<!doctype html><html><head></head><body><p>Hi</p><table><tr><td class="${STRONG_BUTTON_CLASS}"><a id="strong">Get tickets</a></td><td><a id="normal">Lineup</a></td></tr></table></body></html>`
    )
    expect(filterOf('html')).toBe('invert(1) hue-rotate(180deg)')
    expect(filterOf(`.${STRONG_BUTTON_CLASS}`)).toBe(
      'invert(1) hue-rotate(180deg)'
    )
    expect(filterOf('#normal')).toBe('none')
  })
})
