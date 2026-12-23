import { act, cleanup, render, screen } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi
} from 'vitest'
import { userEvent as browserUser } from 'vitest/browser'

import { pickMenuItem } from '@oztix/roadie-browser-testing'
import {
  loadBrandFont,
  useStylesheet
} from '@oztix/roadie-browser-testing/stylesheet'
import { recordFields } from '@oztix/roadie-core/records'

import roadieCss from '../../../vitest.browser.css?inline'
import { releaseDragPointer } from '../../css/testUtils'
import { type TestShow, showFields, testShows } from '../Records/testUtils'
import { type Move, Shows, column, titles } from './boardTestUtils'

let removeStylesheet = () => {}
beforeAll(async () => {
  removeStylesheet = useStylesheet(roadieCss)
  await loadBrandFont()
})
afterAll(() => removeStylesheet())
afterEach(async () => {
  cleanup()
  await releaseDragPointer()
})

describe('boardLayout in a browser', { timeout: 30_000 }, () => {
  it('puts a column per option in option order, then "No status"', () => {
    render(<Shows />)
    expect(
      screen
        .getAllByRole('region')
        .map((region) => region.getAttribute('aria-label'))
    ).toEqual(['On sale', 'Sold out', 'Cancelled', 'No status'])
    expect(titles('On sale')).toEqual(['Ocean Alley 1'])
    expect(titles('Sold out')).toEqual(['Ball Park Music 1'])
    expect(titles('No status')).toEqual(['angie McMahon 1'])
  })

  it('keeps an empty "No status" column to move cards into', () => {
    render(<Shows shows={testShows(3)} />)
    expect(titles('No status')).toEqual([])
  })

  it('shows no handles without onMove', () => {
    render(<Shows movable={false} />)
    expect(screen.queryByRole('button', { name: /^Reorder/ })).toBeNull()
    expect(titles('On sale')).toEqual(['Ocean Alley 1'])
  })

  it('moves a card to another column from its Move menu, and calls onMove with the field it changes', async () => {
    const user = userEvent.setup()
    const onMove = vi.fn<Move>()
    render(<Shows onMove={onMove} />)
    await pickMenuItem(user, {
      from: screen.getByRole('button', { name: 'Reorder Ocean Alley 1' }),
      item: 'Move Ocean Alley 1 to Cancelled'
    })
    expect(onMove).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'show-0' }),
      { status: 'cancelled' }
    )
    await expect.poll(() => titles('Cancelled')).toContain('Ocean Alley 1')
    expect(titles('On sale')).toEqual([])
  })

  it('moves a card into "No status" with the field set to null', async () => {
    const user = userEvent.setup()
    const onMove = vi.fn<Move>()
    render(<Shows onMove={onMove} />)
    await pickMenuItem(user, {
      from: screen.getByRole('button', { name: 'Reorder Ocean Alley 1' }),
      item: 'Move Ocean Alley 1 to No status'
    })
    expect(onMove).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'show-0' }),
      { status: null }
    )
  })

  it('names the field the view groups by, when it isn’t the definition’s', async () => {
    const user = userEvent.setup()
    const onMove = vi.fn<Move>()
    const city = recordFields<TestShow>().option('city', {
      label: 'City',
      options: [
        { value: 'Brisbane', label: 'Brisbane' },
        { value: 'Melbourne', label: 'Melbourne' }
      ]
    })
    render(
      <Shows
        onMove={onMove}
        save={() => undefined}
        fields={[...showFields.filter(({ key }) => key !== 'city'), city]}
        defaultView={{ layout: { type: 'board', groupBy: ['city'] } }}
      />
    )
    await pickMenuItem(user, {
      from: screen.getByRole('button', { name: 'Reorder Ocean Alley 1' }),
      item: 'Move Ocean Alley 1 to Melbourne'
    })
    expect(onMove).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'show-0' }),
      { city: 'Melbourne' }
    )
  })

  it('drags a card into an empty column', async () => {
    const onMove = vi.fn<Move>()
    render(<Shows onMove={onMove} shows={testShows(3)} />)
    expect(titles('No status')).toEqual([])
    await browserUser.dragAndDrop(
      screen.getByRole('button', { name: 'Reorder Ocean Alley 1' }),
      column('No status').querySelector('[data-slot="sortable-drop-zone"]')!
    )
    expect(onMove).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'show-0' }),
      { status: null }
    )
    await expect.poll(() => titles('No status')).toEqual(['Ocean Alley 1'])
  })

  it('puts a card back, with the message, when onMove rejects', async () => {
    const user = userEvent.setup()
    let reject = (_: Error) => {}
    render(
      <Shows
        onMove={() =>
          new Promise((_, fail) => {
            reject = fail
          })
        }
      />
    )
    await pickMenuItem(user, {
      from: screen.getByRole('button', { name: 'Reorder Ocean Alley 1' }),
      item: 'Move Ocean Alley 1 to Cancelled'
    })
    // Shown in its new column while the app saves it.
    await expect.poll(() => titles('Cancelled')).toContain('Ocean Alley 1')
    reject(new Error('Cancelled shows can’t go back on sale.'))
    await expect.poll(() => titles('On sale')).toEqual(['Ocean Alley 1'])
    expect(titles('Cancelled')).not.toContain('Ocean Alley 1')
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Cancelled shows can’t go back on sale.'
    )
    // The handle went with the card, so focus follows it back.
    expect(
      screen.getByRole('button', { name: 'Reorder Ocean Alley 1' })
    ).toHaveFocus()
  })

  it('shows no message for a move a later move of the same card replaced', async () => {
    const user = userEvent.setup()
    const pending: {
      promise: Promise<void>
      reject: (error: Error) => void
    }[] = []
    render(
      <Shows
        onMove={(_, changes) =>
          changes.status === 'cancelled'
            ? (() => {
                let reject = (_: Error) => {}
                const promise = new Promise<void>((_, fail) => {
                  reject = fail
                })
                pending.push({ promise, reject })
                return promise
              })()
            : undefined
        }
      />
    )
    const moveTo = async (column: string) => {
      await pickMenuItem(user, {
        from: screen.getByRole('button', { name: 'Reorder Ocean Alley 1' }),
        item: `Move Ocean Alley 1 to ${column}`
      })
    }
    await moveTo('Cancelled')
    await moveTo('Sold out')
    await expect.poll(() => titles('Sold out')).toContain('Ocean Alley 1')
    // The board's own handler ran first, so its updates land within this act.
    await act(async () => {
      pending[0]!.reject(new Error('Too late.'))
      await pending[0]!.promise.catch(() => {})
    })
    expect(screen.queryByRole('alert')).toBeNull()
    expect(titles('Sold out')).toContain('Ocean Alley 1')
  })

  // Each move of Ocean Alley 1, for a test to save or reject in any order.
  async function movesInTurn() {
    const user = userEvent.setup()
    const saves: {
      settle: (how: 'resolve' | 'reject') => Promise<void>
    }[] = []
    render(
      <Shows
        save={() => undefined}
        onMove={() => {
          const { promise, resolve, reject } = Promise.withResolvers<void>()
          saves.push({
            settle: (how) =>
              act(async () => {
                if (how === 'resolve') resolve()
                else reject(new Error('Not allowed.'))
                await promise.catch(() => {})
              })
          })
          return promise
        }}
      />
    )
    const moveTo = async (column: string) => {
      await pickMenuItem(user, {
        from: screen.getByRole('button', { name: 'Reorder Ocean Alley 1' }),
        item: `Move Ocean Alley 1 to ${column}`
      })
      await expect.poll(() => titles(column)).toContain('Ocean Alley 1')
    }
    return { saves, moveTo }
  }

  it('puts a card back where its saved move left it when the next move rejects', async () => {
    const { saves, moveTo } = await movesInTurn()
    await moveTo('Cancelled')
    await saves[0]!.settle('resolve')
    await moveTo('Sold out')
    await saves[1]!.settle('reject')
    expect(titles('Cancelled')).toContain('Ocean Alley 1')
    expect(titles('Sold out')).not.toContain('Ocean Alley 1')
    expect(titles('On sale')).toEqual([])
    expect(screen.getByRole('alert')).toHaveTextContent('Not allowed.')
  })

  it('puts a card back where a move still saving put it when the next move rejects', async () => {
    const { saves, moveTo } = await movesInTurn()
    await moveTo('Cancelled')
    await moveTo('Sold out')
    await saves[1]!.settle('reject')
    expect(titles('Cancelled')).toContain('Ocean Alley 1')
    await saves[0]!.settle('resolve')
    expect(titles('Cancelled')).toContain('Ocean Alley 1')
    expect(titles('On sale')).toEqual([])
  })

  it('puts a card back in its first column once both its moves reject, in either order', async () => {
    for (const order of [
      [0, 1],
      [1, 0]
    ]) {
      const { saves, moveTo } = await movesInTurn()
      await moveTo('Cancelled')
      await moveTo('Sold out')
      for (const index of order) await saves[index]!.settle('reject')
      expect(titles('On sale')).toEqual(['Ocean Alley 1'])
      expect(screen.getByRole('alert')).toHaveTextContent('Not allowed.')
      cleanup()
    }
  })

  it('keeps a blank option out of the columns, so "No status" is the only home for blanks', () => {
    const status = recordFields<TestShow>().option('status', {
      label: 'Status',
      options: [
        { value: '', label: 'None' },
        { value: 'on_sale', label: 'On sale' }
      ]
    })
    render(
      <Shows
        shows={testShows(2).map((show, index) =>
          index === 1 ? { ...show, status: '' } : show
        )}
        fields={[...showFields.filter(({ key }) => key !== 'status'), status]}
      />
    )
    expect(
      screen
        .getAllByRole('region')
        .map((region) => region.getAttribute('aria-label'))
    ).toEqual(['On sale', 'No status'])
    expect(titles('No status')).toEqual(['Ball Park Music 1'])
  })

  it('shows no handles in Select mode', () => {
    render(<Shows selected={['show-0']} />)
    expect(
      screen.getByRole('checkbox', { name: 'Select Ocean Alley 1' })
    ).toBeChecked()
    expect(screen.queryByRole('button', { name: /^Reorder/ })).toBeNull()
  })

  it('keeps a moved card in its new column once the app confirms, before its data catches up', async () => {
    const user = userEvent.setup()
    let confirm = () => {}
    render(
      <Shows
        onMove={() =>
          new Promise<void>((done) => {
            confirm = done
          })
        }
        save={() => undefined}
      />
    )
    await pickMenuItem(user, {
      from: screen.getByRole('button', { name: 'Reorder Ocean Alley 1' }),
      item: 'Move Ocean Alley 1 to Cancelled'
    })
    await expect.poll(() => titles('Cancelled')).toContain('Ocean Alley 1')
    await act(async () => confirm())
    expect(titles('Cancelled')).toContain('Ocean Alley 1')
    expect(titles('On sale')).toEqual([])
  })

  it('shows the value the app saved when it differs from the column', async () => {
    const user = userEvent.setup()
    render(<Shows save={() => 'sold_out'} />)
    await pickMenuItem(user, {
      from: screen.getByRole('button', { name: 'Reorder Ocean Alley 1' }),
      item: 'Move Ocean Alley 1 to Cancelled'
    })
    await expect.poll(() => titles('Sold out')).toContain('Ocean Alley 1')
    expect(titles('Cancelled')).not.toContain('Ocean Alley 1')
  })

  it('says the card wasn’t moved when the rejection has no message', async () => {
    const user = userEvent.setup()
    render(<Shows onMove={() => Promise.reject(new Error(''))} />)
    await pickMenuItem(user, {
      from: screen.getByRole('button', { name: 'Reorder Ocean Alley 1' }),
      item: 'Move Ocean Alley 1 to Cancelled'
    })
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Ocean Alley 1 wasn’t moved. Try again.'
    )
    expect(titles('On sale')).toEqual(['Ocean Alley 1'])
  })

  it.each(['light', 'dark'])(
    'lifts each card off its column as a raised surface, in %s mode',
    (mode) => {
      document.documentElement.classList.toggle('dark', mode === 'dark')
      try {
        render(<Shows />)
        const card = column('On sale').querySelector(
          '[data-slot="record-card"]'
        )!
        expect(card).toHaveClass('emphasis-raised')
        expect(getComputedStyle(card).boxShadow).not.toBe('none')
        expect(getComputedStyle(card).backgroundColor).not.toBe(
          getComputedStyle(column('On sale')).backgroundColor
        )
      } finally {
        document.documentElement.classList.remove('dark')
      }
    }
  )

  it('keeps a selected card subtle in accent, not raised', () => {
    render(<Shows selected={['show-0']} />)
    const card = column('On sale').querySelector('[data-slot="record-card"]')!
    expect(card).toHaveClass('emphasis-subtle', 'intent-accent')
    expect(card).not.toHaveClass('emphasis-raised')
  })

  it('keeps a card the same size when it is selected', async () => {
    render(<Shows selected={['show-1']} />)
    const card = column('On sale').querySelector('[data-slot="record-card"]')!
    const before = card.getBoundingClientRect()
    await userEvent.click(
      screen.getByRole('checkbox', { name: 'Select Ocean Alley 1' })
    )
    await expect.poll(() => card.className).toContain('emphasis-subtle')
    const after = card.getBoundingClientRect()
    expect([after.width, after.height]).toEqual([before.width, before.height])
  })

  it('raises its loading placeholders to match the cards', () => {
    render(<Shows shows={[]} loading />)
    const skeleton = document.querySelector(
      '[data-slot="record-board-skeleton"]'
    )!
    const placeholders = skeleton.querySelectorAll(
      '[data-slot="record-table-placeholder-row"] > div'
    )
    expect(placeholders.length).toBeGreaterThan(0)
    for (const placeholder of placeholders)
      expect(placeholder).toHaveClass('emphasis-raised')
  })

  it('fits every column side by side on a wide screen', () => {
    render(<Shows width={1100} />)
    const row = column('On sale').parentElement!.getBoundingClientRect()
    const last = column('No status').getBoundingClientRect()
    expect(last.right).toBeLessThanOrEqual(row.right)
    expect(column('On sale').getBoundingClientRect().width).toBeGreaterThan(200)
  })

  it('lays columns out as a scroll-snap row on a phone, the next one peeking in', () => {
    render(<Shows width={375} />)
    const first = column('On sale').getBoundingClientRect()
    const second = column('Sold out').getBoundingClientRect()
    expect(first.width / 375).toBeGreaterThan(0.75)
    expect(first.width / 375).toBeLessThan(0.9)
    expect(second.left).toBeLessThan(375)
    const row = column('On sale').parentElement!
    expect(getComputedStyle(row).scrollSnapType).toMatch(/x/)
    expect(getComputedStyle(column('On sale')).scrollSnapAlign).toBe('start')
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
      window.innerWidth
    )
  })
})
