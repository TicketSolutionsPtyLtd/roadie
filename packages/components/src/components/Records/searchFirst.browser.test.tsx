import {
  cleanup,
  render,
  screen,
  waitFor,
  within
} from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import { useStylesheet } from '@oztix/roadie-browser-testing/stylesheet'
import type { RecordView } from '@oztix/roadie-core/records'

import { Records } from '.'
import roadieCss from '../../../vitest.browser.css?inline'
import { tableColumns, tableLayout } from '../RecordTable'
import { ShowRecords, showFields, testShows } from './testUtils'

let removeStylesheet = () => {}
beforeAll(() => {
  removeStylesheet = useStylesheet(roadieCss)
})
afterAll(() => removeStylesheet())
afterEach(cleanup)

const SHOWS = testShows(120)
const column = tableColumns(showFields)
const layouts = [
  tableLayout([column.field('show', { pin: true }), column.field('city')])
]
const searching = (search: string): RecordView => ({
  query: { search, filters: [], sort: [] },
  layout: { type: 'table' }
})
const shared = {
  layouts,
  caption: 'Shows',
  getRowId: (row: (typeof SHOWS)[number]) => row.id,
  recordName: { one: 'show', other: 'shows' },
  searchFirst: true
}

describe('Records that wait for a search', () => {
  it.each([320, 1000])(
    'keep focus in the records as Clear brings the wait back, %ipx wide',
    async (width) => {
      render(
        <div style={{ width }}>
          <ShowRecords
            {...shared}
            data={SHOWS}
            defaultView={searching('zzzz')}
          />
        </div>
      )
      await userEvent.click(
        screen.getByRole('button', { name: 'Clear search and filters' })
      )
      expect(await screen.findByText('Search for shows')).toBeVisible()
      expect(document.activeElement).toBe(
        document.querySelector('[data-slot="record-table-scroller"]')
      )
    }
  )

  it('load each new search by range after a wait', async () => {
    const asked: string[] = []
    const loadRange = async (request: {
      query: { search: string }
      start: number
      end: number
    }) => {
      const { search } = request.query
      asked.push(search)
      const rows = SHOWS.filter(({ show }) => show.startsWith(search))
      return {
        rows: rows.slice(request.start, request.end),
        rowCount: rows.length
      }
    }
    const shows = (search: string) => (
      <ShowRecords {...shared} view={searching(search)} loadRange={loadRange}>
        <Records.Content />
        <Records.Pagination />
      </ShowRecords>
    )
    const { rerender } = render(shows(''))
    for (const [search, first] of [
      ['Ocean', 'Ocean Alley 1'],
      ['Alex', 'Alex Lahey 1']
    ] as const) {
      rerender(shows(search))
      expect(await screen.findByText(first)).toBeVisible()
      expect(screen.getByText('20 shows')).toBeVisible()
      rerender(shows(''))
      expect(screen.getByText('Search for shows')).toBeVisible()
      expect(screen.queryByText('20 shows')).toBeNull()
      const table = screen.getByRole('table')
      expect(table).not.toHaveAttribute('aria-rowcount')
      expect(within(table).queryByText(first)).toBeNull()
    }
    await waitFor(() =>
      expect(new Set(asked)).toEqual(new Set(['Ocean', 'Alex']))
    )
  })
})
