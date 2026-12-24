import type { ReactNode } from 'react'

import { screen, waitFor } from '@testing-library/react'

import { recordFields } from '@oztix/roadie-core/records'

import { Records, useRecords } from '.'
import type { AnyRecordLayout } from './layouts'
import type { RecordsField } from './types'
import type { RecordsInstance, UseRecordsOptions } from './useRecords'

export type TestShow = {
  id: string
  show: string
  city: string
  sold: number | null
  gross: number | string | null
  status: string
  starts: string
}

const SHOWS = [
  'Ocean Alley',
  'Ball Park Music',
  'Julia Jacklin',
  'angie McMahon',
  'Alex Lahey',
  'Middle Kids'
]
const CITIES = ['Brisbane', 'Melbourne', 'Sydney', 'Perth', 'Hobart']
const STATUSES = ['on_sale', 'sold_out', 'cancelled']

export function testShows(count: number): TestShow[] {
  return Array.from({ length: count }, (_, index) => ({
    id: `show-${index}`,
    show: `${SHOWS[index % SHOWS.length]} ${Math.floor(index / SHOWS.length) + 1}`,
    city: CITIES[index % CITIES.length]!,
    sold: index % 7 === 0 ? null : (index * 37) % 2400,
    gross: index % 11 === 0 ? 'On sale soon' : (index * 7919) % 250000,
    status: STATUSES[index % STATUSES.length]!,
    starts: `2026-${String((index % 12) + 1).padStart(2, '0')}-${String((index % 28) + 1).padStart(2, '0')}`
  }))
}

const field = recordFields<TestShow>()

export const showFields = [
  field.text('show', { label: 'Show' }),
  field.text('city', { label: 'City' }),
  field.number('sold', { label: 'Sold' }),
  field.money('gross', { label: 'Gross', format: 'compactCurrency' }),
  field.option('status', {
    label: 'Status',
    status: {
      on_sale: { intent: 'success' },
      sold_out: { intent: 'danger' },
      cancelled: { intent: 'neutral' }
    }
  }),
  field.date('starts', { label: 'Starts', moment: 'date' })
]

const asOptions = (values: readonly string[]) =>
  values.map((value) => ({ value, label: value }))

/** The show fields with Show and City as option fields, so a view can group by three levels. */
export const groupedShowFields = showFields.map((one) =>
  one.key === 'city'
    ? field.option('city', { label: 'City', options: asOptions(CITIES) })
    : one.key === 'show'
      ? field.option('show', {
          label: 'Show',
          options: asOptions(SHOWS.map((show) => `${show} 1`))
        })
      : one
)

const middle = (top: number, bottom: number) => (top + bottom) / 2

/** In a boxed layout, how far a state sits from the centre of the space under the header. */
export function stateOffCentre(
  container: HTMLElement,
  layout: 'record-table' | 'record-grid',
  state: 'records-empty' | 'records-error'
) {
  const find = (slot: string) =>
    container.querySelector(`[data-slot="${slot}"]`)!.getBoundingClientRect()
  const shown = find(state)
  return Math.abs(
    middle(shown.top, shown.bottom) -
      middle(find(`${layout}-scroller`).top, find(`${layout}-viewport`).bottom)
  )
}

/** A state each boxed layout centres, and the props that show it. */
export const boxStates = [
  ['empty', 'records-empty', { data: [] }],
  ['error', 'records-error', { data: [], error: true }]
] as const

export type ShowRecordsProps = Omit<UseRecordsOptions<TestShow>, 'fields'> & {
  /** The show fields unless given. */
  fields?: readonly RecordsField[]
  layouts: readonly AnyRecordLayout[]
  caption?: string
  /** Records.Provider in place of Records.Root, so no element wraps the parts. */
  bare?: boolean
  /** The parts, or a function of the records for a test that reads them. Records.Content unless given. */
  children?: ReactNode | ((records: RecordsInstance<TestShow>) => ReactNode)
}

/** useRecords over test shows, in Records.Root with the given layouts. */
export function ShowRecords({
  fields = showFields,
  layouts,
  caption,
  bare = false,
  children = <Records.Content />,
  ...options
}: ShowRecordsProps) {
  const records = useRecords({ fields, ...options })
  const Wrapper = bare ? Records.Provider : Records.Root
  return (
    <Wrapper records={records} layouts={layouts} caption={caption}>
      {typeof children === 'function' ? children(records) : children}
    </Wrapper>
  )
}

/** The standard header's menu, which holds Select where the layout selects through Select mode. */
export const actionsMenu = () =>
  screen.queryByRole('button', { name: 'More actions' })

type Press = (element: Element) => Promise<unknown>

/** Starts Select mode from the standard header, with a user's click or a press of the test's own, such as a tap. */
export async function startSelecting(user: { click: Press } | Press) {
  const press: Press =
    typeof user === 'function' ? user : (element) => user.click(element)
  await press(actionsMenu()!)
  await press(await screen.findByRole('menuitem', { name: 'Select' }))
  // The menu hands focus to Done as it closes.
  await waitFor(() => {
    const done = screen.getByRole('button', { name: 'Done' })
    if (document.activeElement !== done) throw new Error('Done has no focus')
  })
}
