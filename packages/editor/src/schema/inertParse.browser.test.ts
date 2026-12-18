import { afterEach, describe, expect, it } from 'vitest'

import { htmlWarning } from '../EmailHtmlField/htmlWarning'
import { htmlToEditorValue, importEmail } from './index'

declare global {
  interface Window {
    __ran?: string[]
  }
}

const PARSED = 'inert-parsed'
const LIVE = 'inert-live'

const ran = (id: string, name: string) => `window.__ran.push('${id} ${name}')`

// Everything a page could run or load, each naming itself.
const HOSTILE = [
  `<script>${ran(PARSED, 'script')}</script>`,
  `<script src="/${PARSED}-script.js"></script>`,
  `<img src="/${PARSED}-img.png" onerror="${ran(PARSED, 'img onerror')}" onload="${ran(PARSED, 'img onload')}">`,
  `<img srcset="/${PARSED}-srcset.png 2x">`,
  `<svg onload="${ran(PARSED, 'svg onload')}"><image href="/${PARSED}-svg.png" /></svg>`,
  `<link rel="stylesheet" href="/${PARSED}-link.css">`,
  `<style>@import url(/${PARSED}-import.css); p { background: url(/${PARSED}-bg.png) }</style>`,
  `<iframe src="/${PARSED}-frame.html"></iframe>`,
  `<iframe srcdoc="<script>parent.__ran.push('${PARSED} frame')</script>"></iframe>`,
  `<video poster="/${PARSED}-poster.jpg" src="/${PARSED}-video.mp4" autoplay></video>`,
  `<audio src="/${PARSED}-audio.mp3" autoplay></audio>`,
  `<object data="/${PARSED}-object.html"></object>`,
  `<embed src="/${PARSED}-embed.html">`,
  `<input autofocus onfocus="${ran(PARSED, 'onfocus')}">`,
  `<details open ontoggle="${ran(PARSED, 'ontoggle')}"><summary>Doors</summary></details>`,
  `<body onload="${ran(PARSED, 'body onload')}">`,
  '<p>Doors 7pm</p>'
].join('')

const requested = (id: string) =>
  performance
    .getEntriesByType('resource')
    .map((entry) => entry.name)
    .filter((name) => name.includes(id))

// An image in the page does load and run its handler. Waiting for it gives
// anything the parse started the time to show, and proves both checks can fail.
async function liveImage() {
  const live = document.createElement('div')
  live.dataset.probe = ''
  live.innerHTML = `<img src="/${LIVE}-img.png" onerror="${ran(LIVE, 'img onerror')}">`
  document.body.append(live)
  await expect.poll(() => window.__ran).toContain(`${LIVE} img onerror`)
  await expect.poll(() => requested(LIVE)).toHaveLength(1)
}

afterEach(() => {
  delete window.__ran
  document.querySelectorAll('[data-probe]').forEach((node) => node.remove())
})

describe('reading HTML', () => {
  it.each([
    ['htmlWarning', (html: string) => htmlWarning(html)],
    ['htmlToEditorValue', (html: string) => htmlToEditorValue(html, 'rich')],
    ['importEmail', (html: string) => importEmail(html)]
  ])('%s runs and loads nothing in the HTML', async (_name, read) => {
    window.__ran = []
    // The runner's own modules fill the buffer, and a full one records nothing.
    performance.clearResourceTimings()

    read(HOSTILE)
    await liveImage()

    expect(window.__ran).toEqual([`${LIVE} img onerror`])
    expect(requested(PARSED)).toEqual([])
  })
})
