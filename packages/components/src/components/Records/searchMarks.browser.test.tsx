import { cleanup, render, screen } from '@testing-library/react'
import { renderToString } from 'react-dom/server'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'

import { useStylesheet } from '@oztix/roadie-browser-testing/stylesheet'
import { recordFields } from '@oztix/roadie-core/records'

import { RecordValue, Records, useRecords } from '.'
import roadieCss from '../../../vitest.browser.css?inline'
import { gridLayout } from '../RecordGrid'
import { tableColumns, tableLayout } from '../RecordTable'

let removeStylesheet = () => {}
beforeAll(() => {
  removeStylesheet = useStylesheet(roadieCss)
})
afterAll(() => removeStylesheet())
afterEach(() => {
  cleanup()
  document.documentElement.classList.remove('dark')
})

type Venue = {
  id: string
  name: string
  note: string
  code: string
  state: string
}
const field = recordFields<Venue>()
const fields = [
  field.text('name', { label: 'Venue' }),
  field.text('note', { label: 'Note' }),
  field.text('code', { label: 'Code', searchable: false }),
  field.option('state', {
    label: 'State',
    searchable: true,
    options: [{ value: 'open', label: 'Kazoo open' }]
  })
]
const venues: Venue[] = [
  {
    id: 'a',
    name: 'Kazoo Hollow Room',
    note: 'The hollow (upstairs) with a very long note that a narrow column cuts short',
    code: 'kazoo-1',
    state: 'open'
  },
  { id: 'b', name: 'Antler Hall', note: 'Quiet', code: 'antler', state: 'open' }
]
const column = tableColumns(fields)
const table = tableLayout<Venue>([
  column.field('name'),
  column.field('note', {
    cell: (context) => (
      <em>
        <RecordValue field={context.field} row={context.row} />
      </em>
    )
  }),
  column.field('code'),
  column.field('state')
])
const grid = gridLayout<Venue>({
  title: 'name',
  description: 'note',
  details: ['code', 'state']
})

function Venues({
  search,
  layout = table,
  server = false
}: {
  search: string
  layout?: typeof table | typeof grid
  server?: boolean
}) {
  const records = useRecords({
    data: venues,
    fields,
    getRowId: (row) => row.id,
    getRowHref: (row) => `/venues/${row.id}`,
    defaultView: { query: { search } },
    ...(server && { rowCount: 2 })
  })
  return (
    <div style={{ width: 900 }}>
      <Records.Root records={records} layouts={[layout]} caption='Venues'>
        <Records.Search />
        <Records.Content />
      </Records.Root>
    </div>
  )
}

const marks = () =>
  [...document.querySelectorAll('mark')].map((mark) => mark.textContent)

describe('Records search marks', () => {
  it.each([
    ['table', table],
    ['grid', grid]
  ])(
    'marks each word in searchable text, in any order and case, in a %s',
    async (_, layout) => {
      render(<Venues search='HOLLOW kaz' layout={layout} />)
      await screen.findByRole('link', { name: 'Kazoo Hollow Room' })

      // Not the code, which search skips, nor the state's label, which it reads.
      expect(marks()).toEqual(['Kaz', 'Hollow', 'hollow'])
    }
  )

  it('takes the search as typed, not as a pattern', () => {
    render(<Venues search='(upstairs) h.' />)
    expect(marks()).toEqual([])
    cleanup()
    render(<Venues search='(upstairs)' />)
    expect(marks()).toEqual(['(upstairs)'])
  })

  it.each([
    ['ollow hol', ['Hollow', 'hollow']],
    ['azoo kaz', ['Kazoo']]
  ])('marks all of words that overlap, in "%s"', (search, expected) => {
    render(<Venues search={search} />)
    expect(marks()).toEqual(expected)
  })

  it('follows the search box, and marks nothing once it’s clear', async () => {
    render(<Venues search='' />)
    expect(marks()).toEqual([])
    const box = screen.getByRole('combobox')
    await userEvent.type(box, 'antler')
    await expect.poll(marks).toEqual(['Antler'])
    await userEvent.clear(box)
    await expect.poll(marks).toEqual([])
  })

  it('leaves a server’s matches alone', async () => {
    render(<Venues search='kazoo' server />)
    await screen.findByRole('link', { name: 'Kazoo Hollow Room' })
    expect(marks()).toEqual([])
  })

  it('takes no room, and cuts short where the text alone would', async () => {
    const width = () => {
      const link = screen.getByRole('link', { name: 'Kazoo Hollow Room' })
      const range = document.createRange()
      range.selectNodeContents(link)
      return range.getBoundingClientRect().width
    }
    render(<Venues search='' />)
    const plain = width()
    cleanup()
    render(<Venues search='kaz room' />)
    expect(marks()).toHaveLength(2)
    expect(width()).toBeCloseTo(plain, 0)
  })

  it.each(['light', 'dark'])(
    'colours them with the mark tokens in %s',
    async (theme) => {
      document.documentElement.classList.toggle('dark', theme === 'dark')
      render(
        <>
          <span className='bg-mark text-mark intent-info'>Token</span>
          <Venues search='kazoo' />
        </>
      )
      const colours = (element: Element) => {
        const { backgroundColor, color } = getComputedStyle(element)
        return { backgroundColor, color }
      }
      const mark = document.querySelector('mark')!
      expect(colours(mark)).toEqual(colours(screen.getByText('Token')))
      expect(colours(mark).backgroundColor).not.toBe('rgba(0, 0, 0, 0)')
    }
  )

  it('marks them on the server too, and hydrates without a mismatch', () => {
    const container = document.createElement('div')
    document.body.append(container)
    container.innerHTML = renderToString(<Venues search='kaz room' />)
    expect(marks()).toEqual(['Kaz', 'Room'])
    const mark = container.querySelector('mark')
    const errors: unknown[] = []
    render(<Venues search='kaz room' />, {
      container,
      hydrate: true,
      onRecoverableError: (error) => errors.push(error)
    })
    expect(errors).toEqual([])
    expect(container.querySelector('mark')).toBe(mark)
  })
})
