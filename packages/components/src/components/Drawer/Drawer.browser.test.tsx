import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import { commands, page } from 'vitest/browser'

import { useStylesheet } from '@oztix/roadie-browser-testing/stylesheet'

import { Drawer } from '.'
import roadieCss from '../../../vitest.browser.css?inline'
import { List } from '../List'

let removeStylesheet = () => {}
beforeAll(() => {
  removeStylesheet = useStylesheet(roadieCss)
})
afterAll(async () => {
  removeStylesheet()
  await page.viewport(1920, 1080)
})
afterEach(() => cleanup())

async function openBottom() {
  render(
    <Drawer defaultOpen>
      <Drawer.Content>
        <Drawer.Title>Your tickets</Drawer.Title>
      </Drawer.Content>
    </Drawer>
  )
  return (await screen.findByRole('dialog')).getBoundingClientRect()
}

describe('a bottom drawer', () => {
  it('runs edge to edge on a phone', async () => {
    await page.viewport(390, 844)
    const popup = await openBottom()

    expect(popup.left).toBe(0)
    expect(popup.width).toBe(390)
  })

  it('caps at the cart drawer width and centres in a wide window', async () => {
    await page.viewport(1280, 800)
    const popup = await openBottom()

    expect(popup.width).toBe(576)
    expect(popup.left).toBeCloseTo((1280 - 576) / 2, 0)
  })

  it('floats 0.5rem off the bottom edge in a wide window', async () => {
    await page.viewport(1280, 800)
    const popup = await openBottom()

    expect(800 - popup.bottom).toBeCloseTo(8, 0)
  })

  it('starts clear of the window, float included', async () => {
    await page.viewport(1280, 800)
    render(
      <Drawer defaultOpen>
        <Drawer.Content>
          <Drawer.Title>Your tickets</Drawer.Title>
        </Drawer.Content>
      </Drawer>
    )
    const popup = await screen.findByRole('dialog')
    popup.setAttribute('data-starting-style', '')
    popup.style.transition = 'none'

    expect(popup.getBoundingClientRect().top).toBeGreaterThanOrEqual(800)
  })
})

describe('a drawer body', () => {
  function openLong(rows = 60) {
    render(
      <Drawer defaultOpen>
        <Drawer.Content>
          <Drawer.Title>Your tickets</Drawer.Title>
          <Drawer.Body>
            {Array.from({ length: rows }, (_, index) => (
              <p key={index}>General admission {index + 1}</p>
            ))}
          </Drawer.Body>
        </Drawer.Content>
      </Drawer>
    )
    return screen.findByRole('dialog')
  }

  const body = () =>
    document.querySelector<HTMLElement>('[data-slot="drawer-body"]')!

  it('sizes the drawer to short content', async () => {
    await page.viewport(390, 844)
    const popup = await openLong(2)

    expect(body().scrollHeight).toBe(body().clientHeight)
    expect(popup.getBoundingClientRect().height).toBeLessThan(844 * 0.5)
  })

  it('caps the drawer and scrolls long content inside the body', async () => {
    await page.viewport(390, 844)
    const popup = await openLong()

    expect(popup.getBoundingClientRect().height).toBeLessThanOrEqual(
      844 - 32 + 1
    )
    expect(body().scrollHeight).toBeGreaterThan(body().clientHeight)
    body().scrollTop = 200
    expect(body().scrollTop).toBe(200)
  })

  // Base UI reads a touch swipe from touch events, which only Chromium lets a page construct.
  const canTouch = (() => {
    try {
      new Touch({ identifier: 0, target: document.body })
      return true
    } catch {
      return false
    }
  })()

  async function swipeDown(from: Element, distance: number) {
    const { left, top, width } = from.getBoundingClientRect()
    const x = left + width / 2
    const at = (type: string, y: number) => {
      const touch = new Touch({
        identifier: 1,
        target: from,
        clientX: x,
        clientY: y
      })
      const touches = type === 'touchend' ? [] : [touch]
      from.dispatchEvent(
        new TouchEvent(type, {
          bubbles: true,
          cancelable: true,
          touches,
          targetTouches: touches,
          changedTouches: [touch]
        })
      )
    }
    at('touchstart', top + 20)
    for (let step = 1; step <= 10; step++) {
      at('touchmove', top + 20 + (distance * step) / 10)
      await new Promise(requestAnimationFrame)
    }
    at('touchend', top + 20 + distance)
  }

  it.runIf(canTouch)(
    'dismisses on a swipe down from the top of the body',
    async () => {
      await page.viewport(390, 844)
      const popup = await openLong()

      await swipeDown(body().querySelector('p')!, 300)

      // Base UI decides on touchend, so the verdict is there at once.
      expect(popup).toHaveAttribute('data-swipe-dismiss')
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    }
  )

  it.runIf(canTouch)(
    'stays open when a swipe in a scrolled body is a scroll',
    async () => {
      await page.viewport(390, 844)
      const popup = await openLong()
      body().scrollTop = 400

      await swipeDown(body().querySelectorAll('p')[20]!, 300)

      expect(popup).not.toHaveAttribute('data-swipe-dismiss')
      expect(screen.queryByRole('dialog')).not.toBeNull()
    }
  )
})

describe('a floating tall drawer', () => {
  it('leaves room at the top once it floats off the bottom edge', async () => {
    await page.viewport(1280, 800)
    render(
      <Drawer defaultOpen>
        <Drawer.Content size='lg'>
          <Drawer.Title>Your tickets</Drawer.Title>
        </Drawer.Content>
      </Drawer>
    )
    const popup = (await screen.findByRole('dialog')).getBoundingClientRect()

    expect(800 - popup.bottom).toBeCloseTo(8, 0)
    expect(popup.top).toBeCloseTo(32, 0)
  })
})

describe('a fixed-height drawer', () => {
  it.each([
    ['sm', (844 - 32) * 0.5],
    ['md', (844 - 32) * 0.75],
    ['lg', 844 - 32]
  ] as const)('stays %s tall whatever its content', async (size, height) => {
    await page.viewport(390, 844)
    render(
      <Drawer defaultOpen>
        <Drawer.Content size={size}>
          <Drawer.Title>Your tickets</Drawer.Title>
          <Drawer.Body>
            <p>General admission</p>
          </Drawer.Body>
        </Drawer.Content>
      </Drawer>
    )
    const popup = await screen.findByRole('dialog')

    expect(popup.getBoundingClientRect().height).toBeCloseTo(height, 0)
  })
})

describe('drawer scroll shadows', () => {
  function open(rows: number) {
    render(
      <Drawer defaultOpen>
        <Drawer.Content>
          <Drawer.Title>Your tickets</Drawer.Title>
          <Drawer.Body>
            {Array.from({ length: rows }, (_, index) => (
              <p key={index}>General admission {index + 1}</p>
            ))}
          </Drawer.Body>
          <Drawer.Footer>
            <button type='button'>Share tickets</button>
          </Drawer.Footer>
        </Drawer.Content>
      </Drawer>
    )
    return screen.findByRole('dialog')
  }

  const shadow = () =>
    getComputedStyle(
      document.querySelector('[data-slot="drawer-footer"]')!,
      '::after'
    )
  const body = () =>
    document.querySelector<HTMLElement>('[data-slot="drawer-body"]')!

  beforeAll(() => commands.reduceMotion(true))
  afterAll(() => commands.reduceMotion(false))

  it('casts a shadow up over rows still to scroll under it', async () => {
    await page.viewport(390, 844)
    await open(60)

    await expect.poll(() => shadow().opacity).toBe('1')
    expect(shadow().scale).toBe('1 -1')
  })

  it('drops the shadow once the list reaches its end', async () => {
    await page.viewport(390, 844)
    await open(60)
    await expect.poll(() => shadow().opacity).toBe('1')
    body().scrollTop = body().scrollHeight
    body().dispatchEvent(new Event('scroll'))

    await expect.poll(() => shadow().opacity).toBe('0')
  })

  const headerShadow = () =>
    getComputedStyle(
      document.querySelector('[data-slot="drawer-header"]')!,
      '::after'
    )

  it('shadows the header only once the body scrolls under it', async () => {
    await page.viewport(390, 844)
    render(
      <Drawer defaultOpen>
        <Drawer.Content>
          <Drawer.Header>
            <Drawer.Title>Your tickets</Drawer.Title>
          </Drawer.Header>
          <Drawer.Body>
            {Array.from({ length: 60 }, (_, index) => (
              <p key={index}>General admission {index + 1}</p>
            ))}
          </Drawer.Body>
        </Drawer.Content>
      </Drawer>
    )
    const popup = await screen.findByRole('dialog')
    await expect
      .poll(() => popup.hasAttribute('data-body-overflow-y-end'))
      .toBe(true)
    expect(headerShadow().opacity).toBe('0')

    body().scrollTop = 200
    body().dispatchEvent(new Event('scroll'))

    await expect.poll(() => headerShadow().opacity).toBe('1')
  })

  it('casts none when the content fits', async () => {
    await page.viewport(390, 844)
    await open(2)
    // Base UI writes this var a render before the attribute the shadow reads.
    await expect
      .poll(() => body().style.getPropertyValue('--scroll-area-overflow-y-end'))
      .toBe('0px')

    expect(shadow().opacity).toBe('0')
  })
})

describe('a drawer header', () => {
  it('clips edge-to-edge chrome to its rounded corners', async () => {
    await page.viewport(1280, 800)
    render(
      <Drawer defaultOpen>
        <Drawer.Content>
          <Drawer.Title>Your tickets</Drawer.Title>
        </Drawer.Content>
      </Drawer>
    )
    const popup = await screen.findByRole('dialog')

    expect(getComputedStyle(popup).overflow).toBe('clip')
    expect(getComputedStyle(popup).borderTopLeftRadius).toBe('32px')
  })

  it('keeps Close 24px from the top when a wrapper sits between handle and header', async () => {
    await page.viewport(390, 844)
    render(
      <Drawer defaultOpen>
        <Drawer.Content>
          <form>
            <Drawer.Header>
              <Drawer.Close aria-label='Close'>×</Drawer.Close>
              <Drawer.Title>Edit ticket details</Drawer.Title>
            </Drawer.Header>
          </form>
        </Drawer.Content>
      </Drawer>
    )
    await screen.findByRole('dialog')
    const close = document
      .querySelector('[data-slot="drawer-close"]')!
      .getBoundingClientRect()
    const popup = document
      .querySelector('[data-slot="drawer-popup"]')!
      .getBoundingClientRect()

    expect(close.top - popup.top).toBeCloseTo(24, 0)
  })

  it.each(['bottom', 'right', 'top'] as const)(
    'sets Close in the top-left corner of a %s drawer, as far from the top as the side',
    async (side) => {
      await page.viewport(390, 844)
      render(
        <Drawer defaultOpen side={side}>
          <Drawer.Content>
            <Drawer.Header>
              <Drawer.Title>638 tickets</Drawer.Title>
              <Drawer.Description>Weekly Pass</Drawer.Description>
              <Drawer.Close aria-label='Close'>×</Drawer.Close>
            </Drawer.Header>
          </Drawer.Content>
        </Drawer>
      )
      await screen.findByRole('dialog')
      const box = (slot: string) =>
        document
          .querySelector(`[data-slot="drawer-${slot}"]`)!
          .getBoundingClientRect()
      const header = box('header')
      const title = box('title')
      const description = box('description')
      const close = box('close')
      const popup = box('popup')

      expect(close.left).toBeCloseTo(header.left + 24, 0)
      expect(close.top - popup.top).toBeCloseTo(close.left - popup.left, 0)
      expect(close.bottom).toBeLessThanOrEqual(title.top)
      expect(title.left).toBeCloseTo(header.left + 24, 0)
      expect(description.top).toBeGreaterThanOrEqual(title.bottom)
    }
  )
})

// A colour with no alpha component is opaque.
const alpha = (colour: string) =>
  Number(/\/\s*([\d.]+)\s*\)$/.exec(colour)?.[1] ?? 1)

const lightness = (colour: string) =>
  Number(/^oklch\(([\d.]+)/.exec(colour)?.[1] ?? NaN)

describe('the page behind a drawer', () => {
  afterEach(() => commands.reduceTransparency(false))

  async function backdrop(emphasis: 'normal' | 'subtle') {
    render(
      <Drawer defaultOpen side='right' emphasis={emphasis}>
        <Drawer.Content>
          <Drawer.Title>Your tickets</Drawer.Title>
        </Drawer.Content>
      </Drawer>
    )
    await screen.findByRole('dialog')
    return getComputedStyle(
      document.querySelector('[data-slot="drawer-backdrop"]')!
    )
  }

  it('dims and blurs behind a normal drawer', async () => {
    const style = await backdrop('normal')

    expect(style.backdropFilter).toBe('blur(8px)')
    expect(lightness(style.backgroundColor)).toBeCloseTo(0.1, 2)
    expect(alpha(style.backgroundColor)).toBeCloseTo(0.55, 2)
  })

  it('dims lightly and stays sharp behind a subtle drawer', async () => {
    const style = await backdrop('subtle')

    expect(style.backdropFilter).toBe('none')
    expect(lightness(style.backgroundColor)).toBeCloseTo(0.1, 2)
    expect(alpha(style.backgroundColor)).toBeCloseTo(0.25, 2)
  })

  it('dims without blurring for someone who reduces transparency', async ({
    skip
  }) => {
    if (!(await commands.reduceTransparency(true)))
      skip('Only Chromium can emulate reduced transparency')
    const style = await backdrop('normal')

    expect(style.backdropFilter).toBe('none')
    expect(alpha(style.backgroundColor)).toBeCloseTo(0.55, 2)
  })
})

it('lands a List in the body on the same edge as the title', async () => {
  await page.viewport(390, 844)
  render(
    <Drawer defaultOpen>
      <Drawer.Content>
        <Drawer.Header>
          <Drawer.Title>Filters</Drawer.Title>
        </Drawer.Header>
        <Drawer.Body>
          <List>
            <List.Item title='Music' />
          </List>
        </Drawer.Body>
      </Drawer.Content>
    </Drawer>
  )
  await screen.findByRole('dialog')

  // The row's 1px border is all that sets its text off the title's edge.
  const left = (text: string) =>
    screen.getByText(text).getBoundingClientRect().left
  expect(left('Music') - left('Filters')).toBeCloseTo(1, 0)
})
