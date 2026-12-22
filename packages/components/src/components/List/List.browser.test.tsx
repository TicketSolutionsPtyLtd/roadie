import { cleanup, render, screen } from '@testing-library/react'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'

import { STILL, useStylesheet } from '@oztix/roadie-browser-testing/stylesheet'

import { List } from '.'
import roadieCss from '../../../vitest.browser.css?inline'
import { NumberField } from '../NumberField'
import { listItemVariants } from './variants'

let removeStylesheets = () => {}
beforeAll(() => {
  const removeRoadie = useStylesheet(roadieCss)
  const removeStill = useStylesheet(STILL)
  removeStylesheets = () => {
    removeStill()
    removeRoadie()
  }
})
afterAll(() => removeStylesheets())
afterEach(() => cleanup())

const row = (title: string) =>
  screen.getByText(title).closest<HTMLElement>('[data-slot="list-item"]')!

const dividerShows = (title: string) => {
  const content = row(title).querySelector('[data-slot="list-item-content"]')!
  return (
    getComputedStyle(content, '::after').backgroundColor !== 'rgba(0, 0, 0, 0)'
  )
}

const dividers = (titles: string[]) => titles.map(dividerShows)

describe('List dividers', () => {
  const titles = ['Shows', 'Orders', 'Payouts']

  it('draws one between rows and none after the last', () => {
    render(
      <List>
        {titles.map((title) => (
          <List.Item key={title} title={title} onClick={() => {}} />
        ))}
      </List>
    )
    expect(dividers(titles)).toEqual([true, true, false])
  })

  it('drops the ones around a hovered row', async () => {
    render(
      <List>
        {titles.map((title) => (
          <List.Item key={title} title={title} onClick={() => {}} />
        ))}
      </List>
    )
    await userEvent.hover(row('Orders'))
    expect(dividers(titles)).toEqual([false, false, false])
    await userEvent.hover(row('Shows'))
    expect(dividers(titles)).toEqual([false, true, false])
  })

  it('drops the ones around the current row', () => {
    render(
      <List>
        <List.Item title='Shows' href='/shows' />
        <List.Item title='Orders' href='/orders' current='page' />
        <List.Item title='Payouts' href='/payouts' />
      </List>
    )
    expect(dividers(titles)).toEqual([false, false, false])
  })

  it('drops the ones around a keyboard-focused row', async () => {
    render(
      <List>
        {titles.map((title) => (
          <List.Item key={title} title={title} onClick={() => {}} />
        ))}
      </List>
    )
    row('Shows').focus()
    await userEvent.tab()
    expect(document.activeElement).toBe(row('Orders'))
    expect(dividers(titles)).toEqual([false, false, false])
  })
})

describe('contained List', () => {
  it('draws one card with square rows', () => {
    render(
      <List contained emphasis='subtle'>
        <List.Item title='Shows' />
        <List.Item title='Orders' />
      </List>
    )
    const style = getComputedStyle(row('Shows'))
    expect(style.borderTopLeftRadius).toBe('0px')
    expect(style.marginLeft).toBe('0px')
    expect(style.borderTopWidth).toBe('0px')
    expect(dividers(['Shows', 'Orders'])).toEqual([true, false])
  })

  it('squares a custom row built from listItemVariants', () => {
    render(
      <List contained emphasis='subtle'>
        <li>
          <a href='/shows' data-slot='list-item' className={listItemVariants()}>
            Shows
          </a>
        </li>
      </List>
    )
    const style = getComputedStyle(row('Shows'))
    expect(style.borderTopLeftRadius).toBe('0px')
    expect(style.marginLeft).toBe('0px')
  })

  it('gives loose rows beside groups their own surface and no dividers', () => {
    const { container } = render(
      <List contained emphasis='subtle'>
        <List.Item title='Shows' />
        <List.Item title='Orders' />
        <List.Group>
          <List.GroupTitle>Money</List.GroupTitle>
          <List.Item title='Payouts' />
          <List.Item title='Refunds' />
        </List.Group>
      </List>
    )
    const root = container.querySelector<HTMLElement>('[data-slot="list"]')!
    const section = container.querySelector<HTMLElement>(
      '[data-slot="list-section"]'
    )!
    const loose = getComputedStyle(row('Shows'))
    expect(loose.backgroundColor).toBe(
      getComputedStyle(section).backgroundColor
    )
    expect(loose.backgroundColor).not.toBe(
      getComputedStyle(root).backgroundColor
    )
    expect(loose.borderTopLeftRadius).not.toBe('0px')
    expect(dividers(['Shows', 'Orders'])).toEqual([false, false])
    expect(getComputedStyle(row('Payouts')).borderTopLeftRadius).toBe('0px')
    expect(dividers(['Payouts', 'Refunds'])).toEqual([true, false])
  })
})

describe('List touch target', () => {
  it('keeps a row with one short line at least 44px tall', () => {
    expect(getComputedStyle(document.documentElement).fontSize).toBe('16px')
    render(
      <List>
        <li>
          <a href='/shows' data-slot='list-item' className={listItemVariants()}>
            Shows
          </a>
        </li>
      </List>
    )
    expect(row('Shows').getBoundingClientRect().height).toBeGreaterThanOrEqual(
      44
    )
  })
})

describe('List width', () => {
  it('keeps a row with a long unbroken title inside a narrow frame', () => {
    const title = 'Kazoo_Hollow_Room_late_show_with_a_very_long_unbroken_name'
    render(
      <div data-testid='frame' style={{ width: 320 }}>
        <List>
          <List.Item href='#show' title={title} trailing='1,284' />
        </List>
      </div>
    )
    const frame = screen.getByTestId('frame').getBoundingClientRect()
    const count = screen.getByText('1,284').getBoundingClientRect()
    expect(count.right).toBeLessThanOrEqual(frame.right)
  })
})

describe('List.Item with neither href nor onClick', () => {
  it.each([
    ['subtler', false],
    ['subtle', false],
    ['normal', false],
    ['subtler', true],
    ['subtle', true],
    ['normal', true]
  ] as const)(
    'rests like an actionable row on %s (contained: %s)',
    (emphasis, contained) => {
      render(
        <List emphasis={emphasis} contained={contained}>
          <List.Item title='Shows' onClick={() => {}} />
          <List.Item title='Booking fee' />
        </List>
      )
      expect(getComputedStyle(row('Booking fee')).backgroundColor).toBe(
        getComputedStyle(row('Shows')).backgroundColor
      )
    }
  )

  const titles = ['Shows', 'Booking fee', 'Payouts']

  it('is not a button or link and takes no focus', async () => {
    render(
      <List>
        <List.Item title='Shows' onClick={() => {}} />
        <List.Item title='Booking fee' trailing='$4.50' />
        <List.Item title='Payouts' onClick={() => {}} />
      </List>
    )
    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual([
      'Shows',
      'Payouts'
    ])
    expect(screen.queryByRole('link')).toBeNull()
    expect(row('Booking fee').closest('li')).not.toBeNull()
    row('Shows').focus()
    await userEvent.tab()
    expect(document.activeElement).toBe(row('Payouts'))
  })

  it('neither tints nor drops its dividers on hover', async () => {
    render(
      <List>
        <List.Item title='Shows' />
        <List.Item title='Booking fee' />
        <List.Item title='Payouts' />
      </List>
    )
    const rest = getComputedStyle(row('Booking fee')).backgroundColor
    await userEvent.hover(row('Booking fee'))
    expect(getComputedStyle(row('Booking fee')).backgroundColor).toBe(rest)
    expect(getComputedStyle(row('Booking fee')).cursor).not.toBe('pointer')
    expect(dividers(titles)).toEqual([true, true, false])
  })

  it('holds a NumberField without nesting it in a button', async () => {
    render(
      <List contained emphasis='subtle'>
        <List.Item
          title='General admission'
          description='$65.00 each'
          trailing={
            <NumberField aria-label='Quantity' defaultValue={2} min={0} />
          }
        />
      </List>
    )
    const input = screen.getByRole('textbox', { name: 'Quantity' })
    expect(input.closest('[data-slot="list-item"]')).not.toBeNull()
    for (const button of screen.getAllByRole('button')) {
      expect(button.parentElement!.closest('button')).toBeNull()
    }
    expect(row('General admission').closest('button')).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: /increase/i }))
    expect(input).toHaveValue('3')
  })

  it('keeps the dividers either side when a control inside it has focus', async () => {
    render(
      <List>
        <List.Item title='Shows' />
        <List.Item
          title='Booking fee'
          trailing={
            <NumberField aria-label='Quantity' defaultValue={2} min={0} />
          }
        />
        <List.Item title='Payouts' />
      </List>
    )
    await userEvent.tab()
    expect(document.activeElement).toBe(
      screen.getByRole('textbox', { name: 'Quantity' })
    )
    expect(document.activeElement!.matches(':focus-visible')).toBe(true)
    expect(dividers(titles)).toEqual([true, true, false])
  })
})

describe('List row box', () => {
  const rows = (
    <>
      <List.Item title='Notifications' href='#notifications' />
      <List.Item title='Account' href='#account' />
    </>
  )
  const box = (row: HTMLElement) => {
    const list = row.closest('ul')!.getBoundingClientRect()
    const { borderRadius, borderTopWidth } = getComputedStyle(row)
    const { left, right } = row.getBoundingClientRect()
    return {
      borderRadius,
      borderTopWidth,
      left: left - list.left,
      right: right - list.right
    }
  }
  const row = () =>
    document.querySelector<HTMLElement>('[data-slot=list-item]')!
  const bleeding = {
    borderRadius: '12px',
    borderTopWidth: '1px',
    left: -12,
    right: 12
  }
  const flush = {
    borderRadius: '0px',
    borderTopWidth: '0px',
    left: 0,
    right: 0
  }

  it('is rounded and bleeds sideways, so its text lines up with the page', () => {
    render(<List>{rows}</List>)
    expect(box(row())).toEqual(bleeding)
  })

  it.each([
    ['a card', <List contained>{rows}</List>],
    [
      'a grouped card',
      <List contained>
        <List.Group>{rows}</List.Group>
      </List>
    ],
    [
      'a list inside a card',
      <List contained>
        <li>
          <List>{rows}</List>
        </li>
      </List>
    ]
  ])('fills %s edge to edge, square and with no border', (_, list) => {
    render(list)
    expect(box(row())).toEqual(flush)
  })

  it('keeps its own corners beside the groups of a contained list', () => {
    render(
      <List contained emphasis='subtle'>
        <List.Item title='Notifications' href='#notifications' />
        <List.Group>
          <List.Item title='Account' href='#account' />
        </List.Group>
      </List>
    )
    expect(box(row())).toEqual({ ...bleeding, left: 0, right: 0 })
  })
})
