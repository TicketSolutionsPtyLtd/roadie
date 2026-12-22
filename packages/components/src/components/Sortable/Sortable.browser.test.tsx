import { type ReactNode, useState } from 'react'

import { DirectionProvider } from '@base-ui/react/direction-provider'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  onTestFinished,
  vi
} from 'vitest'
import { commands, userEvent } from 'vitest/browser'

import { keepFramesRunning } from '@oztix/roadie-browser-testing'
import { STILL, useStylesheet } from '@oztix/roadie-browser-testing/stylesheet'

import { Sortable, type SortableMove, type SortableProps } from '.'
import roadieCss from '../../../vitest.browser.css?inline'
import { releaseDragPointer } from '../../css/testUtils'
import { Card } from '../Card'
import { FileUpload } from '../FileUpload'
import { List } from '../List'
import { Popover } from '../Popover'
import { Lanes, type Transfer, listed } from './lanesTestUtils'

const COLUMNS = ['Date', 'Event', 'SKU', 'Price']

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
// After a drop the library covers the pointer until it moves, so each test
// starts by moving it inside the frame.
beforeEach(() => commands.pointer([{ type: 'move', x: 1, y: 1, steps: 2 }]))
afterEach(async () => {
  cleanup()
  await releaseDragPointer()
})

type Reorder = (next: string[], move: SortableMove) => void

function Columns({
  initial = COLUMNS,
  onReorder,
  wrap = (list) => list
}: {
  initial?: string[]
  onReorder?: Reorder
  wrap?: (list: ReactNode) => ReactNode
}) {
  const [items, setItems] = useState(initial)
  return wrap(
    <Sortable
      items={items}
      label='columns'
      onReorder={(next, move) => {
        setItems(next)
        onReorder?.(next, move)
      }}
    >
      <List>
        {items.map((value) => (
          <List.Item key={value} value={value} title={value} />
        ))}
      </List>
    </Sortable>
  )
}

const handle = (name: string) =>
  screen.getByRole('button', { name: `Reorder ${name}` })
const item = (name: string) =>
  handle(name).closest<HTMLElement>(
    '[data-slot="sortable-item"], [data-slot="file-upload-item"]'
  )!
const order = () =>
  Array.from(document.querySelectorAll('[data-slot="sortable-item"]')).map(
    (element) => element.textContent
  )

const centre = (element: Element) => {
  const box = element.getBoundingClientRect()
  return { x: box.left + box.width / 2, y: box.top + box.height / 2 }
}

/** Presses the handle and moves past the drag threshold, holding the drag. */
async function startDrag(name: string) {
  const from = centre(handle(name))
  await commands.pointer([
    { type: 'move', ...from },
    { type: 'down' },
    { type: 'move', x: from.x, y: from.y + 6, steps: 3 },
    { type: 'move', x: from.x, y: from.y + 12, steps: 3 }
  ])
}

/** Moves the held pointer to `fraction` of the way down an item. */
async function hover(element: Element, fraction: number) {
  const box = element.getBoundingClientRect()
  await commands.pointer([
    {
      type: 'move',
      x: box.left + box.width / 2,
      y: box.top + box.height * fraction,
      steps: 6
    }
  ])
}

const drop = () => commands.pointer([{ type: 'up' }])

describe('Sortable drag and drop', () => {
  it('reorders with a native drag from the handle', async () => {
    const onReorder = vi.fn<Reorder>()
    render(<Columns onReorder={onReorder} />)
    await startDrag('Date')
    await hover(item('SKU'), 0.8)
    await drop()
    await waitFor(() =>
      expect(onReorder).toHaveBeenCalledWith(
        ['Event', 'SKU', 'Date', 'Price'],
        {
          value: 'Date',
          from: 0,
          to: 2
        }
      )
    )
    expect(order()).toEqual(['Event', 'SKU', 'Date', 'Price'])
    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent(
        'Date moved to position 3 of 4 columns'
      )
    )
  })

  it('reorders with the user-event drag helper', async () => {
    const onReorder = vi.fn<Reorder>()
    render(<Columns onReorder={onReorder} />)
    const target = item('Event')
    await userEvent.dragAndDrop(handle('Price'), target, {
      targetPosition: { x: 40, y: 4 }
    })
    await waitFor(() =>
      expect(onReorder).toHaveBeenCalledWith(
        ['Date', 'Price', 'Event', 'SKU'],
        {
          value: 'Price',
          from: 3,
          to: 1
        }
      )
    )
  })

  // Chromium under Playwright fires dragover only once, so the edge follows
  // where the pointer enters an item rather than where it rests in it.
  it('dims the dragged item and draws an accent line on the closest edge', async () => {
    render(<Columns />)
    await startDrag('Date')
    await hover(item('Price'), 0.5)
    await hover(item('SKU'), 0.8)
    await waitFor(() =>
      expect(item('SKU')).toHaveAttribute('data-drop-edge', 'bottom')
    )
    expect(item('Date')).toHaveAttribute('data-dragging')
    expect(Number(getComputedStyle(item('Date')).opacity)).toBeLessThan(1)

    const line = item('SKU').querySelector<HTMLElement>(
      '[data-slot="sortable-drop-indicator"]'
    )!
    const lineBox = line.getBoundingClientRect()
    const itemBox = item('SKU').getBoundingClientRect()
    expect(lineBox.height).toBe(2)
    expect(lineBox.width).toBeLessThan(itemBox.width)
    expect(Math.abs(lineBox.top + 1 - itemBox.bottom)).toBeLessThanOrEqual(1)
    expect(getComputedStyle(line).backgroundColor).not.toBe('rgba(0, 0, 0, 0)')

    await hover(item('Event'), 0.5)
    await hover(item('SKU'), 0.2)
    await waitFor(() =>
      expect(item('SKU')).toHaveAttribute('data-drop-edge', 'top')
    )
    expect(item('Event')).not.toHaveAttribute('data-drop-edge')
    await drop()
    await waitFor(() =>
      expect(item('Date')).not.toHaveAttribute('data-dragging')
    )
    expect(document.querySelector('[data-drop-edge]')).toBeNull()
  })

  it('draws no line where the drop would change nothing', async () => {
    const onReorder = vi.fn<Reorder>()
    render(<Columns onReorder={onReorder} />)
    const edges: string[] = []
    const observer = new MutationObserver((records) =>
      records.forEach(({ target }) => {
        const edge = (target as Element).getAttribute('data-drop-edge')
        if (edge) edges.push(edge)
      })
    )
    observer.observe(document.body, {
      subtree: true,
      attributeFilter: ['data-drop-edge']
    })
    onTestFinished(() => observer.disconnect())
    await startDrag('Event')
    await hover(item('Date'), 0.8)
    await hover(item('SKU'), 0.2)
    await waitFor(() => expect(item('Event')).toHaveAttribute('data-dragging'))
    await drop()
    await waitFor(() =>
      expect(item('Event')).not.toHaveAttribute('data-dragging')
    )
    expect(edges).toEqual([])
    expect(onReorder).not.toHaveBeenCalled()
  })

  it('keeps the layout still while dragging', async () => {
    render(<Columns />)
    const before = COLUMNS.map((name) => item(name).getBoundingClientRect().top)
    await startDrag('Date')
    await hover(item('SKU'), 0.5)
    await waitFor(() => expect(item('SKU')).toHaveAttribute('data-drop-edge'))
    expect(
      COLUMNS.map((name) => item(name).getBoundingClientRect().top)
    ).toEqual(before)
    await drop()
  })

  it('does not drag a disabled item', async () => {
    const onReorder = vi.fn<Reorder>()
    render(
      <Sortable items={COLUMNS} onReorder={onReorder}>
        <List>
          {COLUMNS.map((value) => (
            <Sortable.Item
              key={value}
              value={value}
              label={value}
              disabled={value === 'Date'}
              render={<li />}
            >
              <Sortable.Handle />
              {value}
            </Sortable.Item>
          ))}
        </List>
      </Sortable>
    )
    await startDrag('Date')
    await hover(item('SKU'), 0.8)
    await drop()
    // A drag that follows lands after anything the first could have done.
    await startDrag('Event')
    await hover(item('SKU'), 0.8)
    await drop()
    await waitFor(() => expect(onReorder).toHaveBeenCalled())
    expect(onReorder.mock.calls).toEqual([
      [['Date', 'SKU', 'Event', 'Price'], { value: 'Event', from: 1, to: 2 }]
    ])
  })

  it('does not open the Move menu when a drag starts', async () => {
    render(<Columns />)
    await startDrag('Date')
    await hover(item('Event'), 0.8)
    await drop()
    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent(
        'Date moved to position 2 of 4 columns'
      )
    )
    expect(screen.queryByRole('menu')).toBeNull()
  })

  it('shows a grab cursor on the handle', () => {
    render(<Columns />)
    expect(getComputedStyle(handle('Date')).cursor).toBe('grab')
  })
})

/** A row of chips, read in `direction`. */
function Row({
  onReorder,
  direction = 'ltr'
}: {
  onReorder?: Reorder
  direction?: 'ltr' | 'rtl'
}) {
  const [items, setItems] = useState(['A', 'B', 'C', 'D'])
  return (
    <DirectionProvider direction={direction}>
      <div dir={direction}>
        <Sortable
          items={items}
          label='chips'
          orientation='horizontal'
          onReorder={(next, move) => {
            setItems(next)
            onReorder?.(next, move)
          }}
        >
          <ul className='flex gap-2 [--sortable-gap:--spacing(2)]'>
            {items.map((value) => (
              <Sortable.Item
                key={value}
                value={value}
                label={value}
                render={<li className='flex w-24 items-center gap-1' />}
              >
                <Sortable.Handle />
                {value}
              </Sortable.Item>
            ))}
          </ul>
        </Sortable>
      </div>
    </DirectionProvider>
  )
}

/** Moves the held pointer to `fraction` of the way across an item. */
async function hoverAcross(element: Element, fraction: number) {
  const box = element.getBoundingClientRect()
  await commands.pointer([
    {
      type: 'move',
      x: box.left + box.width * fraction,
      y: box.top + box.height / 2,
      steps: 6
    }
  ])
}

describe('Sortable across a row', () => {
  it('drops after the item whose right half it is over', async () => {
    const onReorder = vi.fn<Reorder>()
    render(<Row onReorder={onReorder} />)
    await startDrag('A')
    await hoverAcross(item('C'), 0.8)
    await drop()
    await waitFor(() =>
      expect(onReorder).toHaveBeenCalledWith(['B', 'C', 'A', 'D'], {
        value: 'A',
        from: 0,
        to: 2
      })
    )
  })

  it('reads the right half as before the item in right to left', async () => {
    const onReorder = vi.fn<Reorder>()
    render(<Row onReorder={onReorder} direction='rtl' />)
    await startDrag('A')
    await hoverAcross(item('C'), 0.8)
    await drop()
    await waitFor(() =>
      expect(onReorder).toHaveBeenCalledWith(['B', 'A', 'C', 'D'], {
        value: 'A',
        from: 0,
        to: 1
      })
    )
  })
})

describe('Sortable lists that are not connected', () => {
  it('draws no line and moves nothing on a drop into the other list', async () => {
    const first = vi.fn<Reorder>()
    const second = vi.fn<Reorder>()
    render(
      <>
        <Columns onReorder={first} />
        <Columns initial={['Venue', 'Tickets']} onReorder={second} />
      </>
    )
    const edges: string[] = []
    // Only the other list's rows: the pointer crosses its own on the way.
    const observer = new MutationObserver((records) =>
      records.forEach(({ target }) => {
        const edge = (target as Element).getAttribute('data-drop-edge')
        if (edge) edges.push(`${(target as Element).textContent} ${edge}`)
      })
    )
    observer.observe(screen.getAllByRole('list')[1]!, {
      subtree: true,
      attributeFilter: ['data-drop-edge']
    })
    onTestFinished(() => observer.disconnect())
    await startDrag('Date')
    await waitFor(() => expect(item('Date')).toHaveAttribute('data-dragging'))
    await hover(item('Venue'), 0.8)
    await hover(item('Tickets'), 0.2)
    await drop()
    await waitFor(() =>
      expect(item('Date')).not.toHaveAttribute('data-dragging')
    )
    expect(edges).toEqual([])
    expect(first).not.toHaveBeenCalled()
    expect(second).not.toHaveBeenCalled()
    expect(order()).toEqual([...COLUMNS, 'Venue', 'Tickets'])
  })
})

describe('Sortable connected lists', () => {
  it('moves an item into another list at the edge it is dropped on', async () => {
    const onTransfer = vi.fn<Transfer>()
    render(<Lanes onTransfer={onTransfer} />)
    const row = () => handle('SKU').closest('[data-slot="list-item"]')!
    const restingFill = getComputedStyle(row()).backgroundColor
    await startDrag('Date')
    await hover(item('Event'), 0.5)
    await hover(item('SKU'), 0.2)
    await waitFor(() =>
      expect(item('SKU')).toHaveAttribute('data-drop-edge', 'top')
    )
    const zone = screen.getByTestId('done')
    expect(zone).toHaveAttribute('data-drop-target')
    expect(getComputedStyle(zone, '::after').borderTopWidth).toBe('2px')
    // The ring's accent stays on the ring, not the items in the zone.
    expect(getComputedStyle(row()).backgroundColor).toBe(restingFill)
    await drop()
    await waitFor(() =>
      expect(onTransfer).toHaveBeenCalledWith({
        value: 'Date',
        from: 'todo',
        to: 'done',
        index: 0
      })
    )
    expect(listed('todo')).toEqual(['Event'])
    expect(listed('done')).toEqual(['Date', 'SKU'])
    await waitFor(() =>
      expect(screen.getAllByRole('status')[1]).toHaveTextContent(
        'Date moved to position 1 of 2 done'
      )
    )
  })

  it('drops into an empty list through its drop zone', async () => {
    const onTransfer = vi.fn<Transfer>()
    render(
      <Lanes initial={{ todo: ['Date'], done: [] }} onTransfer={onTransfer} />
    )
    await startDrag('Date')
    await hover(screen.getByTestId('done'), 0.5)
    await waitFor(() =>
      expect(screen.getByTestId('done')).toHaveAttribute('data-drop-target')
    )
    await drop()
    await waitFor(() =>
      expect(onTransfer).toHaveBeenCalledWith({
        value: 'Date',
        from: 'todo',
        to: 'done',
        index: 0
      })
    )
    expect(listed('done')).toEqual(['Date'])
    expect(screen.getByTestId('done')).not.toHaveAttribute('data-drop-target')
  })

  it('drops past the last item through the drop zone', async () => {
    const onTransfer = vi.fn<Transfer>()
    render(<Lanes onTransfer={onTransfer} />)
    await startDrag('Date')
    await hover(screen.getByTestId('done'), 0.95)
    await waitFor(() =>
      expect(screen.getByTestId('done')).toHaveAttribute('data-drop-target')
    )
    expect(item('SKU')).not.toHaveAttribute('data-drop-edge')
    await drop()
    await waitFor(() =>
      expect(onTransfer).toHaveBeenCalledWith({
        value: 'Date',
        from: 'todo',
        to: 'done',
        index: 1
      })
    )
    expect(listed('done')).toEqual(['SKU', 'Date'])
  })

  it('leaves the drop zone to items from other lists', async () => {
    render(<Lanes initial={{ todo: ['Date'], done: [] }} />)
    const todo = screen.getByTestId('todo')
    const done = screen.getByTestId('done')
    await startDrag('Date')
    await hover(done, 0.5)
    await waitFor(() => expect(done).toHaveAttribute('data-drop-target'))
    await hover(todo, 0.95)
    await waitFor(() => expect(done).not.toHaveAttribute('data-drop-target'))
    expect(todo).not.toHaveAttribute('data-drop-target')
  })

  it('refuses a drop the target list turns down', async () => {
    const onTransfer = vi.fn<Transfer>()
    const canDrop = vi.fn<NonNullable<SortableProps['canDrop']>>(() => false)
    render(<Lanes onTransfer={onTransfer} canDrop={canDrop} />)
    await startDrag('Date')
    await hover(item('Event'), 0.5)
    await hover(item('SKU'), 0.2)
    await waitFor(() =>
      expect(canDrop).toHaveBeenCalledWith({ value: 'Date', from: 'todo' })
    )
    expect(item('SKU')).not.toHaveAttribute('data-drop-edge')
    expect(screen.getByTestId('done')).not.toHaveAttribute('data-drop-target')
    await drop()
    await waitFor(() =>
      expect(item('Date')).not.toHaveAttribute('data-dragging')
    )
    expect(onTransfer).not.toHaveBeenCalled()
    expect(listed('todo')).toEqual(['Date', 'Event'])
  })

  it.each([
    ['is disabled', { disabled: true }],
    ['has no onTransfer', { onTransfer: undefined }]
  ] as const)('takes nothing into a list that %s', async (_, done) => {
    const onTransfer = vi.fn<Transfer>()
    render(<Lanes onTransfer={onTransfer} done={done} />)
    await startDrag('Date')
    await hover(item('Event'), 0.5)
    await hover(item('SKU'), 0.2)
    await waitFor(() => expect(item('Date')).toHaveAttribute('data-dragging'))
    expect(item('SKU')).not.toHaveAttribute('data-drop-edge')
    expect(screen.getByTestId('done')).not.toHaveAttribute('data-drop-target')
    await drop()
    await waitFor(() =>
      expect(item('Date')).not.toHaveAttribute('data-dragging')
    )
    expect(onTransfer).not.toHaveBeenCalled()
    expect(listed('todo')).toEqual(['Date', 'Event'])
  })

  it('shows the edge on an item with the same value in the other list', async () => {
    render(<Lanes initial={{ todo: ['Date'], done: ['Date', 'SKU'] }} />)
    const [from, onto] = screen.getAllByRole('button', { name: 'Reorder Date' })
    const box = from!.getBoundingClientRect()
    await commands.pointer([
      { type: 'move', x: box.left + 12, y: box.top + 12 },
      { type: 'down' },
      { type: 'move', x: box.left + 12, y: box.top + 30, steps: 4 }
    ])
    await hover(item('SKU'), 0.5)
    const target = onto!.closest('[data-slot="sortable-item"]')!
    await hover(target, 0.2)
    await waitFor(() => expect(target).toHaveAttribute('data-drop-edge', 'top'))
    await drop()
  })

  it('scrolls the list it is dragged into', async () => {
    const many = Array.from({ length: 30 }, (_, index) => `Row ${index + 1}`)
    const onTransfer = vi.fn<Transfer>()
    render(
      <Lanes
        initial={{ todo: ['Date'], done: many }}
        onTransfer={onTransfer}
        doneZone='h-60 overflow-y-auto'
      />
    )
    const scroller = screen.getByTestId('done')
    await startDrag('Date')
    const box = scroller.getBoundingClientRect()
    const edge = { x: box.left + box.width / 2, y: box.bottom - 4 }
    await commands.pointer([{ type: 'move', ...edge, steps: 8 }])
    const stopFrames = keepFramesRunning(() => edge)
    try {
      await waitFor(() => expect(scroller.scrollTop).toBeGreaterThan(40), {
        timeout: 5000
      })
    } finally {
      await stopFrames()
    }
    await drop()
    await waitFor(() => expect(onTransfer).toHaveBeenCalled())
    expect(onTransfer.mock.calls[0]![0].index).toBeGreaterThan(3)
  })

  it('scrolls a container the lists share without registering it twice', async () => {
    const warn = vi.spyOn(console, 'warn')
    onTestFinished(() => warn.mockRestore())
    render(
      <div className='h-60 overflow-y-auto'>
        <Lanes />
      </div>
    )
    await startDrag('Date')
    await hover(item('SKU'), 0.2)
    await waitFor(() =>
      expect(item('SKU')).toHaveAttribute('data-drop-edge', 'top')
    )
    await drop()
    expect(warn).not.toHaveBeenCalledWith(
      expect.stringContaining('already registered'),
      expect.anything()
    )
  })
})

describe('Sortable Move to another list', () => {
  async function openMenu(name: string) {
    handle(name).focus()
    await userEvent.keyboard('{Enter}')
    return screen.findByRole('menu')
  }

  it('moves an item to the end of another list by keyboard', async () => {
    const onTransfer = vi.fn<Transfer>()
    render(
      <Lanes
        initial={{ todo: ['Date', 'Event'], done: ['SKU'] }}
        onTransfer={onTransfer}
      />
    )
    await openMenu('Date')
    await userEvent.keyboard('{End}')
    await waitFor(() =>
      expect(
        screen.getByRole('menuitem', { name: 'Move Date to done' })
      ).toHaveFocus()
    )
    await userEvent.keyboard('{Enter}')
    expect(onTransfer).toHaveBeenCalledWith({
      value: 'Date',
      from: 'todo',
      to: 'done',
      index: 1
    })
    expect(listed('todo')).toEqual(['Event'])
    expect(listed('done')).toEqual(['SKU', 'Date'])
    await waitFor(() => expect(handle('Date')).toHaveFocus())
    await waitFor(() =>
      // Said in the list the menu was in, which stays in sight.
      expect(screen.getAllByRole('status')[0]).toHaveTextContent(
        'Date moved to position 2 of 2 done'
      )
    )
  })
})

describe('Sortable drop line', () => {
  const lineOn = async (name: string, edge: string) => {
    await waitFor(() =>
      expect(item(name)).toHaveAttribute('data-drop-edge', edge)
    )
    return item(name)
      .querySelector('[data-slot="sortable-drop-indicator"]')!
      .getBoundingClientRect()
  }

  it.each<[string, (rows: ReactNode) => ReactNode]>([
    [
      'a list with its own gap',
      (rows) => (
        <ul className='grid gap-2 [--sortable-gap:--spacing(2)]'>{rows}</ul>
      )
    ],
    ['a subtle List', (rows) => <List emphasis='subtle'>{rows}</List>],
    ['a List', (rows) => <List>{rows}</List>],
    [
      'a group of a subtle List',
      (rows) => (
        <List emphasis='subtle'>
          <List.Group>{rows}</List.Group>
        </List>
      )
    ]
  ])('is in one place from either side of the gap in %s', async (_, list) => {
    render(
      <Sortable items={COLUMNS} onReorder={() => {}}>
        {list(
          COLUMNS.map((value) => (
            <List.Item key={value} value={value} title={value} />
          ))
        )}
      </Sortable>
    )
    await startDrag('Date')
    await hover(item('Price'), 0.5)
    await hover(item('SKU'), 0.8)
    const after = await lineOn('SKU', 'bottom')
    await hover(item('Event'), 0.5)
    await hover(item('Price'), 0.2)
    const before = await lineOn('Price', 'top')
    expect(Math.abs(after.top - before.top)).toBeLessThan(1)
    const middle =
      (item('SKU').getBoundingClientRect().bottom +
        item('Price').getBoundingClientRect().top) /
      2
    expect(before.top + 1).toBeCloseTo(middle, 0)
    await drop()
  })

  it.each(['ltr', 'rtl'] as const)(
    'is in the middle of the gap from either side across a row in %s',
    async (direction) => {
      render(<Row direction={direction} />)
      const rtl = direction === 'rtl'
      const [before, after] = rtl ? ['C', 'B'] : ['B', 'C']
      // Read with each line, as the row can move once a drag starts.
      const middle = () =>
        (item(before).getBoundingClientRect().right +
          item(after).getBoundingClientRect().left) /
        2
      await startDrag(rtl ? 'A' : 'D')
      await hoverAcross(item(before), 0.8)
      const right = await lineOn(before, 'right')
      expect(right.left + 1).toBeCloseTo(middle(), 0)
      await hoverAcross(item(after), 0.2)
      const left = await lineOn(after, 'left')
      expect(left.left + 1).toBeCloseTo(middle(), 0)
      await drop()
    }
  )

  it('sits between the files of an upload inside a list with a gap', async () => {
    const files = ['a.csv', 'b.csv', 'c.csv'].map((name) => new File([], name))
    render(
      <Sortable items={['Uploads']} onReorder={() => {}}>
        <ul className='grid gap-2 [--sortable-gap:--spacing(2)]'>
          <Sortable.Item value='Uploads' render={<li />}>
            <FileUpload maxFiles={3} defaultValue={files}>
              <FileUpload.List>
                {({ file }) => (
                  <FileUpload.Item key={file.name}>{file.name}</FileUpload.Item>
                )}
              </FileUpload.List>
            </FileUpload>
          </Sortable.Item>
        </ul>
      </Sortable>
    )
    // Rows pop in, which would move the handle from under the press.
    await Promise.all(document.getAnimations().map((each) => each.finished))
    await startDrag('c.csv')
    await hover(item('a.csv'), 0.6)
    const after = await lineOn('a.csv', 'bottom')
    await hover(item('b.csv'), 0.2)
    const before = await lineOn('b.csv', 'top')
    expect(Math.abs(after.top - before.top)).toBeLessThan(1)
    await drop()
  })

  it.each([
    ['a card', false],
    ['a grouped card', true]
  ])('shows whole at either end of %s', async (_, grouped) => {
    const rows = COLUMNS.map((value) => (
      <List.Item key={value} value={value} title={value} />
    ))
    render(
      <Sortable items={COLUMNS} onReorder={() => {}}>
        <List contained emphasis='normal'>
          {grouped ? <List.Group>{rows}</List.Group> : rows}
        </List>
      </Sortable>
    )
    // The card clips at the inside of its border.
    const card = item('Date').parentElement!
    const { top: cardTop } = card.getBoundingClientRect()
    const clip = {
      top: cardTop + card.clientTop,
      bottom: cardTop + card.clientTop + card.clientHeight
    }
    await startDrag('Event')
    await hover(item('SKU'), 0.5)
    await hover(item('Price'), 0.8)
    const last = await lineOn('Price', 'bottom')
    expect(last.height).toBe(2)
    expect(last.bottom).toBeLessThanOrEqual(clip.bottom)
    // In one step, so the pointer enters the row by its top half.
    const { left, top, height } = item('Date').getBoundingClientRect()
    await commands.pointer([
      { type: 'move', x: left + 80, y: top + height * 0.2 }
    ])
    const first = await lineOn('Date', 'top')
    expect(first.height).toBe(2)
    expect(first.top).toBeGreaterThanOrEqual(clip.top)
    await drop()
  })
})

describe('Sortable List rows', () => {
  const background = (name: string) =>
    getComputedStyle(
      handle(name).closest<HTMLElement>('[data-slot="list-item"]')!
    ).backgroundColor

  it('paint nothing at rest in a subtler list, like plain rows', () => {
    render(<Columns />)
    expect(background('Date')).toBe('rgba(0, 0, 0, 0)')
  })

  it('keep the fill of a subtle list', () => {
    render(
      <Sortable items={['Date']} onReorder={() => {}}>
        <List emphasis='subtle'>
          <List.Item value='Date' title='Date' />
        </List>
      </Sortable>
    )
    expect(background('Date')).not.toBe('rgba(0, 0, 0, 0)')
  })
})

describe('Sortable Move menu', () => {
  it('opens on a click of the handle', async () => {
    render(<Columns />)
    await userEvent.click(handle('SKU'))
    expect(await screen.findByRole('menu')).toBeVisible()
  })

  it('closes on a second, slow click of the handle and stays closed', async () => {
    render(<Columns />)
    await userEvent.click(handle('SKU'))
    await screen.findByRole('menu')
    expect(handle('SKU')).toHaveAttribute('aria-expanded', 'true')
    const at = centre(handle('SKU'))
    await commands.pointer([{ type: 'move', ...at }, { type: 'down' }])
    const stopPressFrames = keepFramesRunning(() => at)
    try {
      await waitFor(
        () => expect(handle('SKU')).toHaveAttribute('aria-expanded', 'false'),
        { timeout: 5000 }
      )
    } finally {
      try {
        await stopPressFrames()
      } finally {
        await commands.pointer([{ type: 'up' }])
      }
    }
    const stopFrames = keepFramesRunning(() => at)
    try {
      // The exit runs on past the release's click, so a reopen would stop it.
      await waitFor(() => expect(screen.queryByRole('menu')).toBeNull(), {
        timeout: 5000
      })
      expect(handle('SKU')).toHaveAttribute('aria-expanded', 'false')
    } finally {
      await stopFrames()
    }
  })

  it('returns focus to a handle a click opened the menu of, and still drags by it', async () => {
    render(<Columns />)
    await userEvent.click(handle('Price'))
    await waitFor(() => expect(screen.getByRole('menu')).toHaveFocus())
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(handle('Price')).toHaveFocus())
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull())
    await userEvent.dragAndDrop(handle('Price'), item('Event'), {
      targetPosition: { x: 40, y: 4 }
    })
    await waitFor(() =>
      expect(order()).toEqual(['Date', 'Price', 'Event', 'SKU'])
    )
  })

  it('moves by keyboard and keeps focus on the handle', async () => {
    const onReorder = vi.fn<Reorder>()
    render(<Columns onReorder={onReorder} />)
    handle('Date').focus()
    await userEvent.keyboard('{Enter}')
    await screen.findByRole('menu')
    await waitFor(() =>
      expect(
        screen.getByRole('menuitem', { name: 'Move Date down' })
      ).toHaveFocus()
    )
    await userEvent.keyboard('{Enter}')
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull())
    expect(onReorder).toHaveBeenCalledWith(['Event', 'Date', 'SKU', 'Price'], {
      value: 'Date',
      from: 0,
      to: 1
    })
    await waitFor(() => expect(handle('Date')).toHaveFocus())
  })
})

describe('Sortable in context', () => {
  it('drags inside a modal popover', async () => {
    const onReorder = vi.fn<Reorder>()
    render(
      <Columns
        onReorder={onReorder}
        wrap={(list) => (
          <Popover modal defaultOpen>
            <Popover.Trigger>Columns</Popover.Trigger>
            <Popover.Content>
              <Popover.Body>{list}</Popover.Body>
            </Popover.Content>
          </Popover>
        )}
      />
    )
    await screen.findByRole('dialog')
    await waitFor(() => expect(handle('Date')).toBeVisible())
    await startDrag('Date')
    await hover(item('Price'), 0.8)
    await drop()
    await waitFor(() =>
      expect(onReorder).toHaveBeenCalledWith(
        ['Event', 'SKU', 'Price', 'Date'],
        {
          value: 'Date',
          from: 0,
          to: 3
        }
      )
    )
    expect(screen.getByRole('dialog')).toBeVisible()
  })

  it('scrolls its container while dragging near the edge', async () => {
    const many = Array.from({ length: 30 }, (_, index) => `Column ${index + 1}`)
    const onReorder = vi.fn<Reorder>()
    render(
      <Columns
        initial={many}
        onReorder={onReorder}
        wrap={(list) => (
          <div data-testid='scroller' className='h-60 overflow-y-auto'>
            {list}
          </div>
        )}
      />
    )
    const scroller = screen.getByTestId('scroller')
    expect(scroller.scrollTop).toBe(0)
    await startDrag('Column 1')
    const box = scroller.getBoundingClientRect()
    const edge = { x: box.left + box.width / 2, y: box.bottom - 4 }
    await commands.pointer([{ type: 'move', ...edge, steps: 8 }])
    // Each wiggle is a dragover, which drives the auto-scroll.
    const stopFrames = keepFramesRunning(() => edge)
    try {
      await waitFor(() => expect(scroller.scrollTop).toBeGreaterThan(40), {
        timeout: 5000
      })
    } finally {
      await stopFrames()
    }
    await drop()
    await waitFor(() => expect(onReorder).toHaveBeenCalled())
    expect(onReorder.mock.calls[0]![1].to).toBeGreaterThan(3)
  })
})

describe('Sortable handle alignment', () => {
  const SIZES = ['xs', 'sm', 'md', 'lg'] as const
  const offset = (name: string) => {
    const icon = handle(name).querySelector('svg')!
    return centre(icon).y - centre(item(name)).y
  }

  it.each(SIZES)('centres a %s handle in a horizontal pill', (size) => {
    render(
      <Sortable
        items={['A']}
        label='tags'
        orientation='horizontal'
        onReorder={() => {}}
      >
        <Sortable.Item
          value='A'
          label='A'
          className='flex h-10 shrink-0 items-center gap-1 rounded-full emphasis-subtle ps-1 pe-4'
        >
          <Sortable.Handle size={size} />
          <span className='font-semibold text-strong'>A</span>
        </Sortable.Item>
      </Sortable>
    )
    expect(Math.abs(offset('A'))).toBeLessThanOrEqual(1)
  })

  it.each(SIZES)('centres a %s handle in a tall vertical row', (size) => {
    render(
      <Sortable items={['A']} label='rows' onReorder={() => {}}>
        <Sortable.Item
          value='A'
          label='A'
          className='flex h-16 emphasis-normal items-center gap-3 rounded-xl p-2'
        >
          <Sortable.Handle size={size} />
          <span className='font-semibold'>A</span>
        </Sortable.Item>
      </Sortable>
    )
    expect(Math.abs(offset('A'))).toBeLessThanOrEqual(1)
  })

  it.each([
    ['without', undefined],
    ['with', <span className='size-10' />]
  ])('centres the handle in a List row %s a leading slot', (_, leading) => {
    render(
      <Sortable items={['A']} label='rows' onReorder={() => {}}>
        <List>
          <List.Item
            value='A'
            title='A'
            description='Two lines tall'
            leading={leading}
          />
        </List>
      </Sortable>
    )
    const row = item('A').querySelector('[data-slot="list-item"]')!
    const icon = handle('A').querySelector('svg')!
    expect(Math.abs(centre(icon).y - centre(row).y)).toBeLessThanOrEqual(1)
  })

  it('follows a row that aligns its items to the start', () => {
    render(
      <Sortable items={['A']} label='rows' onReorder={() => {}}>
        <Sortable.Item
          value='A'
          label='A'
          className='flex h-16 emphasis-normal items-start gap-3 rounded-xl p-2'
        >
          <Sortable.Handle />
          <span className='font-semibold'>A</span>
        </Sortable.Item>
      </Sortable>
    )
    const labelTop = screen.getByText('A').getBoundingClientRect().top
    expect(handle('A').getBoundingClientRect().top).toBeCloseTo(labelTop, 0)
  })
})

describe('Sortable.Item dragFrom="item"', { timeout: 30_000 }, () => {
  const thumbnail =
    'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="40" height="40"/%3E'
  function Linked({ onReorder }: { onReorder: SortableProps['onReorder'] }) {
    return (
      <Sortable items={['a', 'b']} onReorder={onReorder} label='links'>
        <ul>
          {['a', 'b'].map((value) => (
            <Sortable.Item
              key={value}
              value={value}
              label={value}
              dragFrom='item'
              render={<li />}
            >
              <a href={`#${value}`} className='flex gap-2 p-2'>
                <img src={thumbnail} alt={`Thumbnail ${value}`} />
                {value}
              </a>
            </Sortable.Item>
          ))}
        </ul>
      </Sortable>
    )
  }

  it('drags from an image inside a link, and gives the link its drag back', async () => {
    const onReorder = vi.fn<SortableProps['onReorder']>()
    render(<Linked onReorder={onReorder} />)
    const link = screen.getByRole('link', { name: 'Thumbnail a a' })
    await userEvent.dragAndDrop(
      screen.getByRole('img', { name: 'Thumbnail a' }),
      screen.getByRole('link', { name: 'Thumbnail b b' }),
      { targetPosition: { x: 20, y: 50 } }
    )
    await expect.poll(() => onReorder.mock.calls[0]?.[0]).toEqual(['b', 'a'])
    cleanup()
    expect(link.hasAttribute('draggable')).toBe(false)
  })

  it('leaves a drag that starts on a button to the button', async () => {
    const onReorder = vi.fn<SortableProps['onReorder']>()
    render(
      <Sortable items={['a', 'b']} onReorder={onReorder} label='buttons'>
        <ul>
          {['a', 'b'].map((value) => (
            <Sortable.Item
              key={value}
              value={value}
              label={value}
              dragFrom='item'
              render={<li className='flex gap-2 p-2' />}
            >
              <span>{value}</span>
              <button type='button'>Edit {value}</button>
            </Sortable.Item>
          ))}
        </ul>
      </Sortable>
    )
    const b = screen.getByText('b', { exact: true }).closest('li')!
    // Past b's bottom edge, so a drop there moves a after it.
    const below = { x: 4, y: b.getBoundingClientRect().height - 2 }
    await userEvent.dragAndDrop(
      screen.getByRole('button', { name: 'Edit a' }),
      b,
      { targetPosition: below }
    )
    expect(onReorder).not.toHaveBeenCalled()
    await userEvent.dragAndDrop(screen.getByText('a', { exact: true }), b, {
      targetPosition: below
    })
    await expect.poll(() => onReorder.mock.calls[0]?.[0]).toEqual(['b', 'a'])
  })
  function Cards({
    onReorder,
    rename = false,
    dragFrom = 'item'
  }: {
    onReorder: SortableProps['onReorder']
    rename?: boolean
    dragFrom?: 'handle' | 'item'
  }) {
    return (
      <Sortable items={['a', 'b']} onReorder={onReorder} label='cards'>
        <ul className='grid gap-2'>
          {['a', 'b'].map((value) => (
            <Sortable.Item
              key={value}
              value={value}
              label={value}
              dragFrom={dragFrom}
              render={<li />}
            >
              <Card emphasis='raised'>
                <Card.Content className='flex items-center gap-2'>
                  <Sortable.Handle />
                  <Card.Title>
                    <Card.Link href={`#card-${value}`}>Story {value}</Card.Link>
                  </Card.Title>
                  {rename ? (
                    <input
                      aria-label={`Rename ${value}`}
                      defaultValue={`Story ${value}`}
                    />
                  ) : null}
                </Card.Content>
              </Card>
            </Sortable.Item>
          ))}
        </ul>
      </Sortable>
    )
  }

  it('drags a card from its stretched link', async () => {
    const onReorder = vi.fn<SortableProps['onReorder']>()
    render(<Cards onReorder={onReorder} />)
    const b = screen.getByRole('link', { name: 'Story b' }).closest('li')!
    await userEvent.dragAndDrop(
      screen.getByRole('link', { name: 'Story a' }),
      b,
      {
        targetPosition: { x: 4, y: b.getBoundingClientRect().height - 2 }
      }
    )
    await expect.poll(() => onReorder.mock.calls[0]?.[0]).toEqual(['b', 'a'])
  })

  it('drags a card from its handle too', async () => {
    const onReorder = vi.fn<SortableProps['onReorder']>()
    render(<Cards onReorder={onReorder} />)
    const b = screen.getByRole('link', { name: 'Story b' }).closest('li')!
    await userEvent.dragAndDrop(handle('a'), b, {
      targetPosition: { x: 4, y: b.getBoundingClientRect().height - 2 }
    })
    await expect.poll(() => onReorder.mock.calls[0]?.[0]).toEqual(['b', 'a'])
  })

  it('follows a stretched link on a click', async () => {
    onTestFinished(() => history.replaceState(null, '', location.pathname))
    render(<Cards onReorder={() => {}} />)
    await userEvent.click(screen.getByRole('link', { name: 'Story a' }))
    expect(location.hash).toBe('#card-a')
  })

  it('opens the Move menu from the handle on a click', async () => {
    render(<Cards onReorder={() => {}} />)
    await userEvent.click(handle('a'))
    expect(
      await screen.findByRole('menuitem', { name: 'Move a down' })
    ).toBeInTheDocument()
  })

  it('leaves a text field its own press: a click places the caret, and a drag starts no move', async () => {
    const onReorder = vi.fn<SortableProps['onReorder']>()
    render(<Cards onReorder={onReorder} rename />)
    const input = screen.getByRole<HTMLInputElement>('textbox', {
      name: 'Rename a'
    })
    await userEvent.click(input, { position: { x: 2, y: 4 } })
    expect(document.activeElement).toBe(input)
    expect(input.selectionStart).toBe(0)
    await userEvent.keyboard('New ')
    expect(input.value).toBe('New Story a')
    const b = screen.getByRole('link', { name: 'Story b' }).closest('li')!
    const below = { x: 4, y: b.getBoundingClientRect().height - 2 }
    await userEvent.dragAndDrop(input, b, { targetPosition: below })
    expect(onReorder).not.toHaveBeenCalled()
    // The next press outside the field drags the card again.
    await userEvent.dragAndDrop(
      screen.getByRole('link', { name: 'Story a' }),
      b,
      { targetPosition: below }
    )
    await expect.poll(() => onReorder.mock.calls[0]?.[0]).toEqual(['b', 'a'])
  })

  it('places the caret where a field is pressed in an item dragged by its handle', async () => {
    render(<Cards onReorder={() => {}} rename dragFrom='handle' />)
    const input = screen.getByRole<HTMLInputElement>('textbox', {
      name: 'Rename a'
    })
    await userEvent.click(input, { position: { x: 2, y: 4 } })
    expect(input.selectionStart).toBe(0)
  })

  it('keeps an item undraggable once disabled after a press on its field', async () => {
    const { rerender } = render(
      <Sortable items={['a']} onReorder={() => {}} label='fields'>
        <Sortable.Item value='a' label='a' dragFrom='item'>
          <input aria-label='Rename a' />
        </Sortable.Item>
      </Sortable>
    )
    const field = screen.getByRole('textbox', { name: 'Rename a' })
    await userEvent.click(field)
    rerender(
      <Sortable items={['a']} onReorder={() => {}} label='fields' disabled>
        <Sortable.Item value='a' label='a' dragFrom='item'>
          <input aria-label='Rename a' />
        </Sortable.Item>
      </Sortable>
    )
    expect(
      field.closest('[data-slot="sortable-item"]')!.hasAttribute('draggable')
    ).toBe(false)
  })
})
