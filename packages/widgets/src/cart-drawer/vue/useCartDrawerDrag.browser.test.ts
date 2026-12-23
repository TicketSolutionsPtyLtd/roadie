import { describe, expect, it, onTestFinished } from 'vitest'
import { type Ref, createApp, defineComponent, h, nextTick, watch } from 'vue'

import { withFrames } from '@oztix/roadie-browser-testing'

import { useCartDrawerDrag } from './useCartDrawerDrag'

type Drag = ReturnType<typeof useCartDrawerDrag>

function mountDrag() {
  let drag: Drag | undefined
  const host = document.body.appendChild(document.createElement('div'))
  const app = createApp(
    defineComponent({
      setup() {
        drag = useCartDrawerDrag({ initialState: 'closed' })
        return () => h('div')
      }
    })
  )
  app.mount(host)
  onTestFinished(() => {
    app.unmount()
    host.remove()
  })
  return drag!
}

function box(height: number) {
  const element = document.body.appendChild(document.createElement('div'))
  element.style.height = `${height}px`
  onTestFinished(() => element.remove())
  return element
}

// Runs `during` inside the next report about `element` from an observer made
// now. Observers report in the order they were made, so the drawer's own
// observer of the same element has already reported in this update.
const duringNextReport = (element: Element, during: () => void) =>
  withFrames(
    () =>
      new Promise<void>((done) => {
        const probe = new ResizeObserver(() => {
          probe.disconnect()
          during()
          done()
        })
        probe.observe(element)
      })
  )

// So a later report, not the observer's first, carries the resize.
const firstReports = (element: Element) => duringNextReport(element, () => {})

// The drawer writes in a frame callback, so one more frame has run it.
const nextFrame = () =>
  withFrames(async () => {
    await new Promise(requestAnimationFrame)
    await nextTick()
  })

// Every value written, as a later write can cover a wrong one within a frame.
function writesTo(height: Ref<number>) {
  const writes: number[] = []
  onTestFinished(
    watch(height, (value) => writes.push(value), { flush: 'sync' })
  )
  return writes
}

describe('useCartDrawerDrag height tracking', () => {
  it.each([
    ['header', 'setHeaderElement', 'headerHeight'],
    ['footer', 'setFooterElement', 'footerHeight']
  ] as const)(
    'writes a resized %s’s height after its observer reports, not in the report',
    async (_, setElement, height) => {
      const drag = mountDrag()
      const element = box(40)
      drag[setElement](element)
      expect(drag[height].value).toBe(40)
      await firstReports(element)

      element.style.height = '80px'
      let inReport = 0
      await duringNextReport(element, () => (inReport = drag[height].value))
      // A write inside the report is what trips the "ResizeObserver loop" warning.
      expect(inReport).toBe(40)

      await nextFrame()
      expect(drag[height].value).toBe(80)
    }
  )

  it('drops a pending header write when the drawer opens before it lands', async () => {
    const drag = mountDrag()
    const header = box(40)
    drag.setHeaderElement(header)
    await firstReports(header)
    const writes = writesTo(drag.headerHeight)

    header.style.height = '80px'
    // Open, an observation would inflate the docked height.
    await duringNextReport(header, () => drag.setState('open'))
    await nextFrame()
    await nextFrame()

    expect(writes).toEqual([])
  })

  it('measures the header and the footer as each is set, before any report', () => {
    const drag = mountDrag()
    drag.setHeaderElement(box(40))
    drag.setFooterElement(box(50))
    expect(drag.headerHeight.value).toBe(40)
    expect(drag.footerHeight.value).toBe(50)
    expect(drag.dragHeight.value).toBe(90)
  })

  it('measures again once it has closed, with no report to come', async () => {
    const drag = mountDrag()
    const header = box(40)
    drag.setHeaderElement(header)
    await firstReports(header)
    drag.setState('open')
    header.style.height = '80px'
    await firstReports(header)
    await nextFrame()
    expect(drag.headerHeight.value).toBe(40)

    drag.snapTo('closed')

    await expect.poll(() => drag.headerHeight.value).toBe(80)
    await expect
      .poll(() => drag.dragHeight.value)
      .toBe(80 + drag.footerHeight.value)
  })

  it('takes a header and footer that both shrank while open in one step', async () => {
    const drag = mountDrag()
    const header = box(40)
    const footer = box(50)
    drag.setHeaderElement(header)
    drag.setFooterElement(footer)
    await firstReports(footer)
    await nextFrame()
    drag.setState('open')
    header.style.height = '30px'
    footer.style.height = '35px'
    await firstReports(footer)
    await nextFrame()
    const docked: number[] = []
    onTestFinished(watch(drag.closedHeight, (height) => docked.push(height)))

    drag.snapTo('closed')

    await expect.poll(() => drag.dragHeight.value, { timeout: 3000 }).toBe(65)
    expect(docked).toEqual([65])
  })

  it('drops a pending header write when a new header element is set', async () => {
    const drag = mountDrag()
    const header = box(40)
    drag.setHeaderElement(header)
    await firstReports(header)
    const writes = writesTo(drag.headerHeight)

    header.style.height = '80px'
    await duringNextReport(header, () => drag.setHeaderElement(box(55)))
    await nextFrame()
    await nextFrame()

    expect(writes).toEqual([55])
  })
})
