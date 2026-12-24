import { type ComponentType, type ReactNode } from 'react'

import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { Records } from '.'
import { boardLayout } from '../RecordBoard'
import { RecordGrid, gridLayout } from '../RecordGrid'
import { RecordList, listLayout } from '../RecordList'
import { RecordTable, tableColumns, tableLayout } from '../RecordTable'
import {
  ShowRecords,
  type TestShow,
  groupedShowFields,
  testShows
} from './testUtils'

const parts = { title: 'show' } as const
const columns = [tableColumns<TestShow>(groupedShowFields).field('show')]
const layouts = [
  listLayout<TestShow>(parts),
  gridLayout<TestShow>(parts),
  tableLayout(columns)
]
const groupBy = ['status', 'city', 'show']
const levels = () =>
  screen
    .getAllByRole('heading')
    .slice(0, 3)
    .map((heading) => heading.tagName)

const show = (type: string, children?: ReactNode) =>
  render(
    <ShowRecords
      data={testShows(1)}
      fields={groupedShowFields}
      layouts={layouts}
      defaultView={{ layout: { type, groupBy } as never }}
    >
      {children}
    </ShowRecords>
  )

describe.each(['list', 'grid', 'table'])('a grouped %s', (type) => {
  it.each([
    [undefined, ['H2', 'H3', 'H4']],
    [3, ['H3', 'H4', 'H5']],
    [5, ['H5', 'H6', 'H6']]
  ] as const)(
    'starts its titles at groupHeadingLevel %s',
    (level, expected) => {
      show(type, <Records.Content groupHeadingLevel={level} />)
      expect(levels()).toEqual(expected)
    }
  )
})

it('starts a board’s lanes at groupHeadingLevel', () => {
  render(
    <ShowRecords
      data={testShows(1)}
      fields={groupedShowFields}
      layouts={[
        boardLayout<TestShow>({ ...parts, groupBy: ['status', 'city'] })
      ]}
      defaultView={{ layout: { type: 'board', groupBy: ['status', 'city'] } }}
    >
      <Records.Content groupHeadingLevel={4} />
    </ShowRecords>
  )
  expect(new Set(levels())).toEqual(new Set(['H4']))
})

const presets: [string, ComponentType<{ groupHeadingLevel: 3 }>][] = (
  [
    ['RecordList', 'list', RecordList, { row: parts }],
    ['RecordGrid', 'grid', RecordGrid, { card: parts }],
    ['RecordTable', 'table', RecordTable, { columns }]
  ] as const
).map(([name, type, Preset, props]) => {
  const Any = Preset as ComponentType<Record<string, unknown>>
  return [
    name,
    (given) => (
      <Any
        {...props}
        {...given}
        data={testShows(1)}
        fields={groupedShowFields}
        defaultView={{ layout: { type, groupBy } }}
      />
    )
  ]
})

it.each(presets)('%s passes groupHeadingLevel on', (_, Preset) => {
  render(<Preset groupHeadingLevel={3} />)
  expect(levels()).toEqual(['H3', 'H4', 'H5'])
})
