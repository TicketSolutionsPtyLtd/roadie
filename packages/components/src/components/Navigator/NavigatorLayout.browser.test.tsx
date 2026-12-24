import { type ReactElement } from 'react'

import { act, cleanup, render } from '@testing-library/react'
import { hydrateRoot } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import { page, userEvent } from 'vitest/browser'

import { useStylesheet } from '@oztix/roadie-browser-testing/stylesheet'

import { Navigator } from '.'
import roadieCss from '../../../vitest.browser.css?inline'
import { Pane } from '../Pane'
import {
  type PaneLayout,
  modelLayoutAt,
  readRow,
  rowSpecOf
} from '../Pane/testUtils'
import { FakeIcon, withStubLink } from './testUtils'

let removeStylesheet = () => {}
beforeAll(() => {
  removeStylesheet = useStylesheet(roadieCss)
})
afterAll(() => removeStylesheet())
afterEach(() => {
  cleanup()
  document.body.innerHTML = ''
})

const frames = (count = 2) =>
  new Promise<void>((settle) => {
    const step = (left: number) =>
      left === 0 ? settle() : requestAnimationFrame(() => step(left - 1))
    step(count)
  })

function frame(width: number, dir = 'ltr') {
  const host = document.createElement('div')
  host.dir = dir
  host.style.width = `${width}px`
  document.body.append(host)
  return host
}

async function serve(ui: ReactElement, width: number) {
  const host = frame(width)
  host.innerHTML = renderToString(ui)
  await frames()
  return host
}

async function hydrate(host: HTMLElement, ui: ReactElement) {
  const root = await act(async () => hydrateRoot(host, ui))
  await frames(4)
  return root
}

const panesOf = (host: HTMLElement) =>
  Array.from(
    host.querySelectorAll<HTMLElement>('[data-slot="pane"][data-stack]')
  )

const onScreen = (pane: HTMLElement) =>
  getComputedStyle(pane).display !== 'none' &&
  getComputedStyle(pane).visibility === 'visible'

const drawn = (pane: HTMLElement, slot: 'pane-back' | 'pane-close') => {
  const cell = pane.querySelector(`[data-slot="${slot}"]`)
  return cell !== null && getComputedStyle(cell).display !== 'none'
}

const offsetOf = (pane: HTMLElement) => {
  const row = pane.closest<HTMLElement>('[data-slot="navigator-panes"]')!
  const start = parseFloat(getComputedStyle(pane).insetInlineStart)
  return Math.round(
    pane.getBoundingClientRect().left - row.getBoundingClientRect().left - start
  )
}

const moving = (pane: HTMLElement) =>
  pane
    .getAnimations()
    .filter(
      (animation) =>
        Number(animation.effect?.getComputedTiming().duration ?? 0) > 1
    ).length

describe('a lone pane that is not reached', () => {
  const Lone = () => (
    <Navigator value='/a'>
      <Pane reached={false}>Solo</Pane>
    </Navigator>
  )

  it('is on screen in the server HTML, and stays put through hydration', async () => {
    const host = await serve(<Lone />, 600)
    const [pane] = panesOf(host)
    expect(pane).not.toHaveAttribute('data-reached')
    expect(onScreen(pane!)).toBe(true)
    expect(offsetOf(pane!)).toBe(0)

    const root = hydrateRoot(host, <Lone />)
    let slid = 0
    for (let at = 0; at < 6; at += 1) {
      await frames(1)
      slid += moving(pane!)
      expect(offsetOf(pane!)).toBe(0)
    }
    expect(slid).toBe(0)
    expect(onScreen(pane!)).toBe(true)
    root.unmount()
  })
})

describe('an overview with its own backHref', () => {
  const PageFirst = () => (
    <Navigator value='/a'>
      <Pane>
        <Pane.Header backHref='/elsewhere' />
        Page
      </Pane>
    </Navigator>
  )

  it.each([600, 1400])(
    'never draws Back or Close, before or after hydration, at %ipx',
    async (width) => {
      const host = await serve(<PageFirst />, width)
      const [pane] = panesOf(host)
      expect(pane).toHaveAttribute('data-depth', '1')
      expect(onScreen(pane!)).toBe(true)
      expect(drawn(pane!, 'pane-back')).toBe(false)
      expect(drawn(pane!, 'pane-close')).toBe(false)

      const root = await hydrate(host, <PageFirst />)
      expect(onScreen(pane!)).toBe(true)
      expect(drawn(pane!, 'pane-back')).toBe(false)
      expect(drawn(pane!, 'pane-close')).toBe(false)
      root.unmount()
    }
  )
})

describe('declared depths', () => {
  const DeclaredFirst = () => (
    <Navigator value='/a'>
      <Pane column='list'>List</Pane>
      <Pane depth={2}>
        <Pane.Header onBack={() => {}}>
          <Pane.Title>Sub</Pane.Title>
        </Pane.Header>
      </Pane>
      <Pane>
        <Pane.Header onBack={() => {}}>
          <Pane.Title>Detail</Pane.Title>
        </Pane.Header>
      </Pane>
    </Navigator>
  )

  it('tops the stack with the deepest declared depth, wherever it sits', async () => {
    render(<DeclaredFirst />, { container: frame(600) })
    await frames(4)
    const [list, sub, detail] = panesOf(document.body)
    expect(onScreen(sub!)).toBe(true)
    expect(offsetOf(sub!)).toBe(0)
    expect(drawn(sub!, 'pane-back')).toBe(true)
    expect(onScreen(list!)).toBe(false)
    expect(onScreen(detail!)).toBe(false)
    expect(offsetOf(detail!)).toBeLessThan(0)
  })

  const FivePanes = () => (
    <Navigator value='/a'>
      <Pane column='list'>A</Pane>
      <Pane>B</Pane>
      <Pane depth={2}>C</Pane>
      <Pane depth={3} reached={false}>
        D
      </Pane>
      <Pane depth={3}>
        <Pane.Header onBack={() => {}}>
          <Pane.Title>E</Pane.Title>
        </Pane.Header>
      </Pane>
    </Navigator>
  )

  it.each([600, 1400])(
    'covers the row with a reached fifth pane that offers Back, never Close, at %ipx',
    async (width) => {
      render(<FivePanes />, { container: frame(width) })
      await frames(4)
      const fifth = panesOf(document.body)[4]!
      expect(fifth).toHaveAttribute('data-depth', 'deep')
      expect(onScreen(fifth)).toBe(true)
      expect(getComputedStyle(fifth).zIndex).toBe('3')
      expect(offsetOf(fifth)).toBe(0)
      const row = fifth.closest('[data-slot="navigator-panes"]')!
      const inset = 2 * parseFloat(getComputedStyle(fifth).insetInlineEnd)
      expect(
        Math.round(
          row.getBoundingClientRect().width -
            fifth.getBoundingClientRect().width -
            inset
        )
      ).toBe(0)
      expect(drawn(fifth, 'pane-back')).toBe(true)
      expect(drawn(fifth, 'pane-close')).toBe(false)
    }
  )
})

describe('right to left, beside a vertical primary', () => {
  const Expandable = () => (
    <Navigator value='/a'>
      <Navigator.Primary aria-label='Main'>
        <Navigator.Brand>Brand</Navigator.Brand>
        <Navigator.Item value='/a' href='/a'>
          Alpha
        </Navigator.Item>
        <Navigator.Item value='/b' href='/b'>
          Beta
        </Navigator.Item>
      </Navigator.Primary>
      <Pane column='list'>List</Pane>
      <Pane>Detail</Pane>
    </Navigator>
  )

  it('drops the content gutter on the side of the navigation', async () => {
    render(<Expandable />, { container: frame(600, 'rtl') })
    await frames(4)
    const primary = document.querySelector<HTMLElement>(
      '[data-slot="navigator-primary"][data-orientation="vertical"]'
    )!
    const content = document.querySelector<HTMLElement>(
      '[data-slot="navigator-content"]'
    )!
    expect(getComputedStyle(primary).display).not.toBe('none')
    const style = getComputedStyle(content)
    expect(style.marginRight).toBe('-8px')
    expect(style.paddingRight).toBe('8px')
    expect(style.marginLeft).toBe('0px')
    const [, detail] = panesOf(document.body)
    const row = detail!.closest('[data-slot="navigator-panes"]')!
    expect(
      Math.round(
        row.getBoundingClientRect().right -
          detail!.getBoundingClientRect().right
      )
    ).toBe(0)
  })
})

describe('items without an icon', () => {
  const Svg = () => <svg viewBox='0 0 1 1' />
  it('take the icon column unless a capsule sibling has an icon', async () => {
    render(
      <Navigator value='/settings'>
        <Navigator.Primary aria-label='Main'>
          <Navigator.Item value='/home' href='/home' icon={<Svg />}>
            Home
          </Navigator.Item>
          <Navigator.Item value='/about' href='/about'>
            about us
          </Navigator.Item>
          <Navigator.Group>
            <Navigator.Item value='/settings' href='/settings'>
              Settings
            </Navigator.Item>
          </Navigator.Group>
        </Navigator.Primary>
      </Navigator>,
      { container: frame(1280) }
    )
    await frames(4)
    const label = (name: string) =>
      getComputedStyle(
        [
          ...document.querySelectorAll<HTMLElement>(
            '[data-orientation="vertical"] [data-slot="navigator-item-label"]'
          )
        ].find((node) => node.textContent === name)!
      )
    const home = label('Home')
    expect(label('about us').gridColumnStart).toBe(home.gridColumnStart)
    expect(label('about us').marginInlineStart).toBe(home.marginInlineStart)
    expect(label('Settings').gridColumnStart).toBe('1')
    expect(['span 2', '3']).toContain(label('Settings').gridColumnEnd)
    expect(label('Settings').marginInlineStart).toBe('0px')
  })
})

describe('the panes container', () => {
  afterAll(() => page.viewport(1920, 1080))

  const ListAndDetail = () => (
    <Navigator value='/a'>
      <Pane column='list'>List</Pane>
      <Pane>Detail</Pane>
    </Navigator>
  )

  it.each([390, 1400])(
    'clips the panes it parks past its edge at a %ipx viewport',
    async (viewport) => {
      await page.viewport(viewport, 900)
      render(<ListAndDetail />, { container: frame(Math.min(viewport, 600)) })
      await frames(4)
      const content = document.querySelector<HTMLElement>(
        '[data-slot="navigator-content"]'
      )!
      const [list] = panesOf(document.body)
      const style = getComputedStyle(content)

      expect(list).toHaveAttribute('data-stack-position', 'behind')
      expect(list!.getBoundingClientRect().left).toBeLessThan(
        content.getBoundingClientRect().left
      )
      expect([style.overflowX, style.overflowY]).toEqual(['clip', 'clip'])
      expect([style.containerName, style.containerType]).toEqual([
        'panes',
        'inline-size'
      ])
    }
  )

  it.each([
    [390, 0],
    [800, 12],
    [1400, 12]
  ])(
    'at a %ipx viewport, insets the top of a stack %ipx from each side',
    async (viewport, inset) => {
      await page.viewport(viewport, 900)
      render(<ListAndDetail />, { container: frame(Math.min(viewport, 600)) })
      await frames(4)
      const [, detail] = panesOf(document.body)
      const pane = detail!.getBoundingClientRect()
      const row = detail!
        .closest('[data-slot="navigator-panes"]')!
        .getBoundingClientRect()

      expect(pane.left - row.left).toBeCloseTo(inset, 0)
      expect(row.right - pane.right).toBeCloseTo(inset, 0)
    }
  )
})

describe('stack geometry', () => {
  // Back and Close come from each pane's header, which these panes leave out.
  const placement = (layouts: PaneLayout[]) =>
    layouts.map(({ shown, left, width, zIndex, opacity }) =>
      shown ? { left, width, zIndex, opacity } : 'hidden'
    )

  const Stack = () => (
    <Navigator value='/a'>
      <Pane column='list'>List</Pane>
      <Pane>Detail</Pane>
      <Pane column='inspector'>Details</Pane>
    </Navigator>
  )

  it.each([600, 1000, 1400])(
    'lays out the stack its attributes describe at %ipx',
    async (width) => {
      render(<Stack />, { container: frame(width) })
      await frames(4)
      const content = document.querySelector<HTMLElement>(
        '[data-slot="navigator-content"]'
      )!
      const row = content.querySelector('[data-slot="navigator-panes"]')!
      const expected = modelLayoutAt(
        rowSpecOf(row),
        Math.round(content.getBoundingClientRect().width)
      )

      expect(placement(readRow(content))).toEqual(placement(expected))
    }
  )

  it('lets the list, the detail, and the inspector take pointer events', async () => {
    render(<Stack />, { container: frame(1400) })
    await frames(4)
    const hits = (pane: HTMLElement) => {
      const box = pane.getBoundingClientRect()
      return pane.contains(
        document.elementFromPoint(box.left + box.width / 2, box.top + 40)
      )
    }

    expect(panesOf(document.body).map(hits)).toEqual([true, true])
    const inspector = document.querySelector<HTMLElement>(
      '[data-slot="pane"][data-column="inspector"]'
    )!
    expect(hits(inspector)).toBe(true)
  })
})

describe('the generated list pane', () => {
  const Docs = ({ searchable = false }: { searchable?: boolean }) => (
    <Navigator value='/s/one'>
      <Navigator.Primary aria-label='Main'>
        <Navigator.Item value='/s' href='/s' icon={<FakeIcon />}>
          Secondary
          <Navigator.Secondary
            aria-label='Secondary pages'
            searchable={searchable}
          >
            <Navigator.Item value='/s/one' href='/s/one'>
              One
            </Navigator.Item>
          </Navigator.Secondary>
        </Navigator.Item>
      </Navigator.Primary>
      <Pane>Detail</Pane>
    </Navigator>
  )

  const widthOf = (selector: string) =>
    document.querySelector(selector)!.getBoundingClientRect().width

  it('stops at 18rem beside a detail, where a declared list takes 24rem', async () => {
    render(withStubLink(<Docs />), { container: frame(1400) })
    await frames(4)
    expect(widthOf('[data-navigator-secondary="/s"]')).toBe(18 * 16)

    cleanup()
    render(
      <Navigator value='/a'>
        <Pane column='list'>List</Pane>
        <Pane>Detail</Pane>
      </Navigator>,
      { container: frame(1400) }
    )
    await frames(4)
    expect(widthOf('[data-slot="pane"][data-column="list"]')).toBe(24 * 16)
  })

  it('opens its search as a plain 40px field, not a raised one', async () => {
    render(withStubLink(<Docs searchable />), { container: frame(1400) })
    await frames(4)
    document
      .querySelector<HTMLButtonElement>('[aria-label="Search secondary"]')!
      .click()
    await frames(2)
    const field = document.querySelector<HTMLElement>(
      '[data-slot="pane-search-field"]'
    )!
    const plain = document.createElement('input')
    plain.className = 'emphasis-field'
    field.parentElement!.append(plain)
    const paint = (element: HTMLElement) => {
      const style = getComputedStyle(element)
      return [style.backgroundColor, style.boxShadow, style.borderTopColor]
    }

    expect(paint(field)).toEqual(paint(plain))
    field.focus()
    await frames(2)
    const cancel = document.querySelector('[data-slot="pane-search-cancel"]')!
    await expect
      .poll(() =>
        [field, cancel].map((element) => element.getBoundingClientRect().height)
      )
      .toEqual([40, 40])
    await expect
      .poll(() => widthOf('[data-slot="pane-search-cancel-slot"]'))
      .toBe(40)
    expect(
      parseFloat(getComputedStyle(field).borderRadius)
    ).toBeGreaterThanOrEqual(field.getBoundingClientRect().height / 2)
  })

  it.each([
    ['Escape', () => userEvent.keyboard('{Escape}')],
    [
      'Cancel',
      () =>
        userEvent.click(
          document.querySelector('[data-slot="pane-search-cancel"]')!
        )
    ]
  ])(
    'hides its button in place while searching, and gives it focus back on %s',
    async (_, leave) => {
      render(withStubLink(<Docs searchable />), { container: frame(1400) })
      await frames(4)
      const toggle = document.querySelector<HTMLButtonElement>(
        '[aria-label="Search secondary"]'
      )!
      const title = document.querySelector('[data-slot="pane-title"]')!
      const before = title.getBoundingClientRect().toJSON()
      await userEvent.click(toggle)
      await frames(2)

      expect(toggle.checkVisibility({ visibilityProperty: true })).toBe(false)
      expect(title.getBoundingClientRect().toJSON()).toEqual(before)
      await leave()
      await expect.poll(() => document.activeElement).toBe(toggle)
      expect(document.querySelector('[data-slot="pane-search"]')).toBeNull()
    }
  )

  it('leaves Cmd/Ctrl+/ alone while the page covers the list', async () => {
    render(withStubLink(<Docs searchable />), { container: frame(400) })
    await frames(4)
    const list = document.querySelector<HTMLElement>(
      '[data-navigator-secondary]'
    )!
    expect(onScreen(list)).toBe(false)

    const apple = /mac|iphone|ipad|ipod/i.test(navigator.platform)
    const shortcut = new KeyboardEvent('keydown', {
      key: '/',
      metaKey: apple,
      ctrlKey: !apple,
      bubbles: true,
      cancelable: true
    })
    document.body.dispatchEvent(shortcut)
    await frames(2)

    expect(shortcut.defaultPrevented).toBe(false)
    expect(list.querySelector('[data-slot="pane-search"]')).toBeNull()
  })

  it('keeps every row 40px tall beside a fine pointer', async () => {
    render(withStubLink(<Docs />), { container: frame(1400) })
    await frames(4)
    const row = document.querySelector(
      '[data-navigator-secondary] [data-slot="list-item"]'
    )!
    expect(row.getBoundingClientRect().height).toBe(40)
  })
})
