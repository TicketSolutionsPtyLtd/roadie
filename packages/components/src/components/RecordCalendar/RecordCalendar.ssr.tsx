import { recordFields } from '@oztix/roadie-core/records'

import { RecordCalendar } from '.'
import { allowing } from '../../utils/hydrationTestUtils'

const events = ['11-03', '11-06', '11-06', '11-06', '11-06', '11-19'].map(
  (day, index) => ({
    id: `event-${index}`,
    name: `Marzipan Thunderclap ${index + 1}`,
    startsAt: `2026-${day}`
  })
)

const field = recordFields<(typeof events)[number]>()
const fields = [
  field.text('name', { label: 'Event' }),
  field.date('startsAt', { label: 'Start date', moment: 'date' })
]

// The server sends the month, which a phone swaps for an agenda once measured.
export const Month = allowing(
  () => (
    <RecordCalendar
      caption='Events'
      data={events}
      fields={fields}
      getRowId={(row) => row.id}
      calendar={{
        dateField: 'startsAt',
        title: 'name',
        defaultMonth: '2026-11-01'
      }}
    />
  ),
  { 390: { ticket: 'INNO-1915', shift: 263, removed: 5 } }
)
