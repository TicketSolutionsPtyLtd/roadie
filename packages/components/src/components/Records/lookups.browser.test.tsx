import { cleanup, render, screen } from '@testing-library/react'
import { afterAll, afterEach, beforeAll, expect, it } from 'vitest'

import { useStylesheet } from '@oztix/roadie-browser-testing/stylesheet'
import { recordFields } from '@oztix/roadie-core/records'

import { Records, useRecords } from '.'
import roadieCss from '../../../vitest.browser.css?inline'
import { tableColumns, tableLayout } from '../RecordTable'

let removeStylesheet = () => {}
beforeAll(() => {
  removeStylesheet = useStylesheet(roadieCss)
})
afterAll(() => removeStylesheet())
afterEach(cleanup)

type Settlement = { id: string; ref: string; event: string }
const field = recordFields<Settlement>()

it('holds a name’s place in a row while it loads, at the row’s height', async () => {
  let answer = () => {}
  const fields = [
    field.text('ref', { label: 'Ref' }),
    {
      ...field.option('event', { label: 'Event' }),
      resolveLabels: () =>
        new Promise<{ value: string; label: string }[]>((resolve) => {
          answer = () => resolve([{ value: 'e1', label: 'Lampshade Disco' }])
        })
    }
  ]
  const column = tableColumns<Settlement>(fields)
  const layouts = [tableLayout([column.field('ref'), column.field('event')])]
  const data = [{ id: '1', ref: 'S-1', event: 'e1' }]
  function Settlements() {
    const records = useRecords({ data, fields, getRowId: (row) => row.id })
    return (
      <div style={{ width: 900 }}>
        <Records.Root records={records} layouts={layouts} caption='Settlements'>
          <Records.Content />
        </Records.Root>
      </div>
    )
  }
  render(<Settlements />)
  const cell = await screen.findByRole('cell', { name: 'Loading' })
  const bar = cell.querySelector('[data-slot=skeleton]')!
  expect(bar.getBoundingClientRect().width).toBe(96)
  const { height } = cell.getBoundingClientRect()
  answer()
  const named = await screen.findByRole('cell', { name: 'Lampshade Disco' })
  expect(named.getBoundingClientRect().height).toBe(height)
})
