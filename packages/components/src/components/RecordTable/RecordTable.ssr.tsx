import { RecordTable, tableColumns } from '.'
import { allowing } from '../../utils/hydrationTestUtils'
import { Pane } from '../Pane'
import { groupedShowFields, showFields, testShows } from '../Records/testUtils'

const column = tableColumns(showFields)
const columns = (['city', 'sold', 'gross'] as const).map((key) =>
  column.field(key)
)
const table = (rows: number, selectable?: boolean) => (
  <RecordTable
    caption='Upcoming shows'
    data={testShows(rows)}
    fields={showFields}
    columns={[column.field('show', { pin: true }), ...columns]}
    getRowId={(row) => row.id}
    defaultPosition={{ pageSize: rows }}
    selectable={selectable}
  />
)

const phone = (shift: number, removed: number) => ({
  ticket: 'INNO-1686',
  shift,
  removed
})

export const SixtyRows = () => table(60)

// The window trims a row past the screen once it measures; nothing moves.
export const ThreeHundredRows = allowing(() => table(300), {
  390: phone(0, 1),
  1280: phone(0, 2)
})

export const SelectableInPane = allowing(
  () => (
    <div className='h-120 rounded-2xl bg-sunken p-3'>
      <Pane className='h-full'>
        <Pane.Header>
          <Pane.Title>Shows</Pane.Title>
        </Pane.Header>
        {table(60, true)}
      </Pane>
    </div>
  ),
  // The pane's scrollbar starts under its header once measured, at either width.
  {
    390: { ticket: 'INNO-1678', shift: 80 },
    1280: { ticket: 'INNO-1678', shift: 98 }
  }
)

// Each group's title is a disclosure, open as the server paints it, and a
// phone re-flows the grouped rows as it does any other table's.
export const GroupedByTwoLevels = () => (
  <RecordTable
    caption='Upcoming shows'
    data={testShows(12)}
    fields={groupedShowFields}
    columns={[column.field('show'), ...columns]}
    getRowId={(row) => row.id}
    defaultView={{ layout: { type: 'table', groupBy: ['status', 'city'] } }}
  />
)

// A phone wraps the totals onto one line above the rows.
export const WithTotals = () => (
  <RecordTable
    caption='Upcoming shows'
    data={testShows(20)}
    fields={showFields}
    columns={[column.field('show', { pin: true }), ...columns]}
    getRowId={(row) => row.id}
    defaultPosition={{ pageSize: 20 }}
    totals
  />
)

// The server sends the message, never the rows.
export const WaitingForASearch = () => (
  <RecordTable
    caption='Upcoming shows'
    data={testShows(20)}
    fields={showFields}
    columns={[column.field('show', { pin: true }), ...columns]}
    getRowId={(row) => row.id}
    searchFirst
    totals
  />
)

// A wide table's bar sits in its header from the first paint. A phone's table
// re-flows once measured, as every narrow table does, and only then floats the
// bar, as a bulk selection's does with a default selection.
export const AlwaysSelecting = allowing(
  () => (
    <RecordTable
      caption='Upcoming shows'
      data={testShows(12)}
      fields={showFields}
      columns={[column.field('show', { pin: true }), ...columns]}
      getRowId={(row) => row.id}
      selectable='always'
      selectionLimit={3}
      defaultSelection={{ ids: ['show-0', 'show-1'] }}
    />
  ),
  { 390: { ticket: 'INNO-1487', shift: 60 } }
)
