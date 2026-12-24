import { describe, expect, it } from 'vitest'

import { recordFields } from './builder'
import { recordsToCsv } from './csv'
import { describeRecordFilter, recordOperatorLabel } from './describe'
import {
  isRecordOptionField,
  recordFilterOperators,
  recordPlaceReader,
  recordPlaces
} from './fields'
import { recordFilterKey } from './filterKey'
import { formatRecordValue } from './format'
import { matchesRecordQuery } from './match'
import { toMeilisearch } from './meilisearch'
import { parseRecordQuery } from './parse'
import { toRecordsRequest } from './request'
import { resolveRecordQuery } from './resolve'
import {
  recordViewFromSearchParams,
  recordViewToSearchParams
} from './searchParams'
import { sortRecords } from './sort'
import type {
  RecordField,
  RecordFilter,
  RecordOption,
  RecordView
} from './types'
import { validateRecordView } from './validate'

const field = recordFields<{
  name: string
  location?: string
  point?: { lat: number; lng: number }
}>()
const location = field.location('location', {
  label: 'Location',
  options: [
    { value: 'perth', label: 'Perth' },
    { value: 'brisbane', label: 'Brisbane' },
    { value: 'sa', label: 'Adelaide' }
  ]
})
const fields = [field.text('name', { label: 'Name' }), location]

const options = {
  now: new Date('2026-10-03T02:00:00Z'),
  timeZone: 'Australia/Sydney'
}

const rows = [
  { name: 'One', location: 'perth' },
  { name: 'Two', location: 'brisbane' },
  { name: 'Three' },
  { name: 'Four', location: 'sa' }
]

const view = (filters: RecordFilter[]): RecordView => ({
  query: { search: '', filters, sort: [] },
  layout: { type: 'table' }
})

const matching = (filter: RecordFilter) =>
  rows
    .filter((row) =>
      matchesRecordQuery(
        row,
        resolveRecordQuery(view([filter]).query, fields, options),
        fields
      )
    )
    .map((row) => row.name)

describe('a location field', () => {
  it('is built with its type', () => {
    expect(location.type).toBe('location')
    expect(isRecordOptionField(location)).toBe(true)
    expect(isRecordOptionField(fields[0]!)).toBe(false)
  })

  it('takes no has all, even for a list of places', () => {
    const places = { ...location, multiple: true }
    expect(recordFilterOperators(places)).toEqual(
      recordFilterOperators(location)
    )
    const { problems } = validateRecordView(
      view([
        { field: 'location', operator: 'has-all', values: ['perth', 'sa'] }
      ]),
      [places]
    )
    expect(problems[0]).toMatchObject({
      path: 'query.filters[0].operator',
      message: expect.stringContaining('Use is, is-not, is-set or is-not-set')
    })
  })

  it('filters like a single option', () => {
    expect(recordFilterOperators(location)).toEqual([
      'is',
      'is-not',
      'is-set',
      'is-not-set'
    ])
  })

  it.each<[RecordFilter, string[]]>([
    [{ field: 'location', operator: 'is', values: ['perth'] }, ['One']],
    [
      { field: 'location', operator: 'is-not', values: ['perth'] },
      ['Two', 'Three', 'Four']
    ],
    [{ field: 'location', operator: 'is-not-set' }, ['Three']]
  ])('matches %j', (filter, names) => {
    expect(matching(filter)).toEqual(names)
  })

  it('validates its operators', () => {
    expect(
      validateRecordView(
        view([{ field: 'location', operator: 'is-not', values: ['perth'] }]),
        fields
      ).ok
    ).toBe(true)
    const result = validateRecordView(
      view([{ field: 'location', operator: 'contains', value: 'per' }]),
      fields
    )
    expect(result.problems[0]?.message).toContain('is a location field')
  })

  it('reads as its chip', () => {
    expect(
      describeRecordFilter(
        { field: 'location', operator: 'is', values: ['brisbane', 'perth'] },
        fields,
        options
      ).label
    ).toBe('Location is in Brisbane or Perth')
  })

  it.each(['perth', 'location:perth'])('suggests a value for "%s"', (text) => {
    const [first] = parseRecordQuery(text, { fields, ...options })
    expect(first).toMatchObject({
      kind: 'filter',
      label: 'Location is in Perth',
      value: { field: 'location', operator: 'is', values: ['perth'] }
    })
  })

  it.each(['location is not perth', 'not perth', '-perth'])(
    'reads "%s" as its opposite',
    (text) => {
      const [first] = parseRecordQuery(text, { fields, ...options })
      expect(first).toMatchObject({
        kind: 'filter',
        label: 'Location is not in Perth',
        value: { field: 'location', operator: 'is-not', values: ['perth'] },
        remainder: ''
      })
    }
  )

  it('round trips through the URL', () => {
    const written = view([
      { field: 'location', operator: 'is-not', values: ['perth', 'sa'] }
    ])
    const read = recordViewFromSearchParams(
      recordViewToSearchParams(written),
      fields
    )
    expect(read.source).toBe('url')
    expect(read.view.query.filters).toEqual(written.query.filters)
  })

  it('shows, exports and sorts by its labels', () => {
    expect(formatRecordValue(rows[0]!, location, options)).toBe('Perth')
    expect(recordsToCsv(rows.slice(0, 1), fields, options)).toBe(
      'Name,Location\r\nOne,Perth'
    )
    expect(
      sortRecords(
        rows,
        [{ field: 'location', direction: 'ascending' }],
        fields,
        options
      ).map((row) => row.name)
    ).toEqual(['Four', 'Two', 'One', 'Three'])
  })
})

const places = field.location('location', {
  label: 'Location',
  options: [
    { value: 'au', label: 'Australia', kind: 'country' },
    { value: 'au-qld', label: 'Queensland', kind: 'state', parent: 'au' },
    {
      value: 'au-qld-brisbane',
      label: 'Brisbane',
      kind: 'city',
      parent: 'au-qld'
    },
    {
      value: 'au-qld-fortitude-valley',
      label: 'Fortitude Valley',
      kind: 'suburb',
      parent: 'au-qld-brisbane'
    },
    {
      value: 'au-qld-west-end',
      label: 'West End',
      kind: 'suburb',
      parent: 'au-qld-brisbane'
    },
    { value: 'au-vic', label: 'Victoria', parent: 'au' },
    {
      value: 'au-vic-fitzroy',
      label: 'Fitzroy',
      kind: 'suburb',
      parent: 'au-vic'
    }
  ]
})
const placeFields = [field.text('name', { label: 'Name' }), places]

const placeRows: { name: string; location?: string | string[] }[] = [
  { name: 'Valley', location: 'au-qld-fortitude-valley' },
  { name: 'West End', location: 'AU-QLD-WEST-END' },
  { name: 'Brisbane', location: 'au-qld-brisbane' },
  { name: 'Fitzroy', location: 'au-vic-fitzroy' },
  { name: 'Indexed', location: ['nz', 'nz-auckland'] },
  { name: 'Nowhere' },
  { name: 'Hobart', location: 'au-tas-hobart' }
]

const inPlaces = (filter: RecordFilter, fields = placeFields) =>
  placeRows
    .filter((row) =>
      matchesRecordQuery(
        row,
        resolveRecordQuery(view([filter]).query, fields, options),
        fields
      )
    )
    .map((row) => row.name)

describe("a location's places", () => {
  it("lists a record's place, then the places it is in", () => {
    expect(recordPlaces(places, 'au-qld-fortitude-valley')).toEqual([
      'au-qld-fortitude-valley',
      'au-qld-brisbane',
      'au-qld',
      'au'
    ])
  })

  it('lists each of several places once, with theirs', () => {
    expect(
      recordPlaces(places, ['au-qld-west-end', 'au-vic-fitzroy', 'au-qld'])
    ).toEqual([
      'au-qld-west-end',
      'au-qld-brisbane',
      'au-qld',
      'au',
      'au-vic-fitzroy',
      'au-vic'
    ])
  })

  it('finds a place named in another case, and lists it by its id', () => {
    expect(recordPlaces(places, 'AU-VIC-FITZROY')).toEqual([
      'au-vic-fitzroy',
      'au-vic',
      'au'
    ])
    expect(recordPlaces(places, ['au-vic', 'AU-VIC-FITZROY'])).toEqual([
      'au-vic',
      'au',
      'au-vic-fitzroy'
    ])
    const capitalised = field.location('location', {
      label: 'Location',
      options: [
        { value: 'VIC', label: 'Victoria' },
        { value: 'Fitzroy', label: 'Fitzroy', parent: 'Vic' }
      ]
    })
    expect(recordPlaces(capitalised, 'fitzroy')).toEqual(['Fitzroy', 'VIC'])
  })

  it("lists a place it doesn't know, or nothing for no place, alone", () => {
    expect(recordPlaces(places, 'au-tas-hobart')).toEqual(['au-tas-hobart'])
    expect(recordPlaces(places, undefined)).toEqual([])
    expect(recordPlaces(places, '')).toEqual([])
  })

  it("stops at a parent it doesn't know", () => {
    const orphaned = field.location('location', {
      label: 'Location',
      options: [
        { value: 'fitzroy', label: 'Fitzroy', parent: 'melbourne' },
        { value: 'carlton', label: 'Carlton', parent: 'fitzroy' }
      ]
    })
    expect(recordPlaces(orphaned, 'carlton')).toEqual(['carlton', 'fitzroy'])
  })

  it('stops at a cycle', () => {
    const looped = field.location('location', {
      label: 'Location',
      options: [
        { value: 'a', label: 'A', parent: 'b' },
        { value: 'b', label: 'B', parent: 'a' },
        { value: 'c', label: 'C', parent: 'c' }
      ]
    })
    expect(recordPlaces(looped, 'a')).toEqual(['a', 'b'])
    expect(recordPlaces(looped, 'c')).toEqual(['c'])
  })

  it('lists only the values on a field without places', () => {
    const unlisted = field.location('location', { label: 'Location' })
    const nested: RecordField = {
      key: 'session',
      label: 'Session',
      type: 'option',
      options: [
        { value: 'weekender', label: 'Weekender' },
        { value: 'opening', label: 'Opening night', parent: 'weekender' }
      ]
    }
    expect(recordPlaces(unlisted, 'au-qld-brisbane')).toEqual([
      'au-qld-brisbane'
    ])
    expect(recordPlaces(nested, 'opening')).toEqual(['opening'])
  })

  it("reads each record's places as recordPlaces does, with one reader per field", () => {
    const placesOf = recordPlaceReader(places)
    const cases: [string | string[], string[]][] = [
      [
        'au-qld-fortitude-valley',
        ['au-qld-fortitude-valley', 'au-qld-brisbane', 'au-qld', 'au']
      ],
      [
        ['au-qld-west-end', 'au-vic-fitzroy', 'au-qld'],
        [
          'au-qld-west-end',
          'au-qld-brisbane',
          'au-qld',
          'au',
          'au-vic-fitzroy',
          'au-vic'
        ]
      ],
      ['AU-VIC-FITZROY', ['au-vic-fitzroy', 'au-vic', 'au']],
      [
        ['au-vic', 'AU-VIC-FITZROY'],
        ['au-vic', 'au', 'au-vic-fitzroy']
      ],
      ['au-tas-hobart', ['au-tas-hobart']],
      ['', []],
      [[], []]
    ]
    for (const [value, expected] of cases) {
      expect(placesOf(value)).toEqual(expected)
      expect(recordPlaces(places, value)).toEqual(expected)
    }
    const looped = recordPlaceReader(
      field.location('location', {
        label: 'Location',
        options: [
          { value: 'a', label: 'A', parent: 'b' },
          { value: 'b', label: 'B', parent: 'a' },
          { value: 'fitzroy', label: 'Fitzroy', parent: 'melbourne' }
        ]
      })
    )
    expect(looped('a')).toEqual(['a', 'b'])
    expect(looped('fitzroy')).toEqual(['fitzroy'])
    expect(
      recordPlaceReader(field.location('location', { label: 'Location' }))(
        'au-qld-brisbane'
      )
    ).toEqual(['au-qld-brisbane'])
  })

  it('reads the options once for a reader, however many records it reads', () => {
    let reads = 0
    const counted = new Proxy([...(places.options ?? [])], {
      get(target, key, receiver) {
        if (key === 'length') reads++
        return Reflect.get(target, key, receiver)
      }
    })
    const placesOf = recordPlaceReader({ ...places, options: counted })
    const built = reads
    expect(built).toBeGreaterThan(0)
    placesOf('au-qld-fortitude-valley')
    placesOf(['au-vic-fitzroy', 'au-qld-west-end'])
    placesOf('au-tas-hobart')
    expect(reads).toBe(built)
  })

  it.each<[RecordFilter, string[]]>([
    [
      { field: 'location', operator: 'is', values: ['au-qld-brisbane'] },
      ['Valley', 'West End', 'Brisbane']
    ],
    [
      { field: 'location', operator: 'is', values: ['au'] },
      ['Valley', 'West End', 'Brisbane', 'Fitzroy']
    ],
    [
      {
        field: 'location',
        operator: 'is',
        values: ['au-qld-west-end', 'au-vic']
      },
      ['West End', 'Fitzroy']
    ],
    [
      { field: 'location', operator: 'is-not', values: ['au-qld'] },
      ['Fitzroy', 'Indexed', 'Nowhere', 'Hobart']
    ],
    [{ field: 'location', operator: 'is', values: ['nz'] }, ['Indexed']],
    [
      { field: 'location', operator: 'is', values: ['au-tas-hobart'] },
      ['Hobart']
    ],
    [{ field: 'location', operator: 'is', values: ['au-tas'] }, []],
    [{ field: 'location', operator: 'is-not-set' }, ['Nowhere']],
    [
      { field: 'location', operator: 'is-set' },
      ['Valley', 'West End', 'Brisbane', 'Fitzroy', 'Indexed', 'Hobart']
    ]
  ])('matches %j by place', (filter, names) => {
    expect(inPlaces(filter)).toEqual(names)
  })

  it('matches only the value itself on a field without places', () => {
    const unlisted = field.location('location', { label: 'Location' })
    expect(
      inPlaces({ field: 'location', operator: 'is', values: ['au-qld'] }, [
        unlisted
      ])
    ).toEqual([])
    expect(
      inPlaces(
        { field: 'location', operator: 'is', values: ['au-qld-brisbane'] },
        [unlisted]
      )
    ).toEqual(['Brisbane'])
  })

  it('resolves a filter on a place as a plain term, for any backend', () => {
    const filter: RecordFilter = {
      field: 'location',
      operator: 'is-not',
      values: ['au-qld']
    }
    expect(
      resolveRecordQuery(view([filter]).query, placeFields, options).filters
    ).toEqual([filter])
  })

  it.each<[RecordFilter, string]>([
    [
      { field: 'location', operator: 'is', values: ['au-qld'] },
      'location = "au-qld"'
    ],
    [
      { field: 'location', operator: 'is-not', values: ['au-vic', 'au-qld'] },
      'location NOT IN ["au-vic", "au-qld"]'
    ]
  ])('asks Meilisearch for %j as a term', (filter, expression) => {
    const request = toRecordsRequest(view([filter]).query, placeFields, options)
    expect(toMeilisearch(request, placeFields).filter).toEqual([expression])
  })

  it('keeps the place alone in the URL', () => {
    const written = view([
      { field: 'location', operator: 'is', values: ['au-qld-brisbane'] }
    ])
    expect(recordViewToSearchParams(written).get('f')).toBe(
      'location:is:au-qld-brisbane'
    )
    expect(
      recordViewFromSearchParams(recordViewToSearchParams(written), placeFields)
        .view.query.filters
    ).toEqual(written.query.filters)
  })

  it.each<[RecordFilter, string]>([
    [
      { field: 'location', operator: 'is', values: ['au-qld-brisbane'] },
      'Location is in Brisbane'
    ],
    [
      { field: 'location', operator: 'is-not', values: ['au-qld-brisbane'] },
      'Location is not in Brisbane'
    ],
    [
      {
        field: 'location',
        operator: 'is',
        values: ['au-qld-brisbane', 'au-vic']
      },
      'Location is in Brisbane or Victoria'
    ],
    [{ field: 'location', operator: 'is-set' }, 'Location is not empty']
  ])('reads %j as "%s"', (filter, label) => {
    expect(describeRecordFilter(filter, placeFields, options).label).toBe(label)
  })

  it('says where one place is, and leaves several to their labels', () => {
    const detail = (values: string[]) =>
      describeRecordFilter(
        { field: 'location', operator: 'is', values },
        placeFields,
        options
      ).detail
    expect(detail(['au-qld-brisbane'])).toBe('City in Queensland')
    expect(detail(['au-qld-brisbane', 'au-vic'])).toBeUndefined()
  })

  it('names "is in" and "is not in" for a location only', () => {
    expect(recordOperatorLabel('is', places)).toBe('is in')
    expect(recordOperatorLabel('is-not', places)).toBe('is not in')
    expect(recordOperatorLabel('is-set', places)).toBe('is not empty')
    expect(recordOperatorLabel('is')).toBe('is')
    expect(recordOperatorLabel('is-not', placeFields[0])).toBe('is not')
  })

  it.each([
    ['fortitude', 'Location is in Fortitude Valley', 'Suburb in Brisbane'],
    ['australia', 'Location is in Australia', 'Country'],
    ['victoria', 'Location is in Victoria', 'In Australia']
  ])('describes "%s" by where it is', (text, label, description) => {
    const [first] = parseRecordQuery(text, { fields: placeFields, ...options })
    expect(first).toMatchObject({ kind: 'filter', label, description })
  })

  it('reads a place by its label, or its whole id, never a word inside its id', () => {
    const labels = (text: string) =>
      parseRecordQuery(text, { fields: placeFields, ...options })
        .filter((suggestion) => suggestion.kind === 'filter')
        .map((suggestion) => suggestion.label)
    expect(labels('vic')).toEqual(['Location is in Victoria'])
    expect(labels('au-vic')).toEqual(['Location is in Victoria'])
  })

  it('reads a place whose label repeats its id, as one listed from records, from its start only', () => {
    const listed = field.location('location', {
      label: 'Location',
      options: ['au-vic-fitzroy', 'Brisbane', 'Queensland'].map((value) => ({
        value,
        label: value
      }))
    })
    const labels = (text: string) =>
      parseRecordQuery(text, { fields: [listed], ...options })
        .filter((suggestion) => suggestion.kind === 'filter')
        .map((suggestion) => suggestion.label)
    expect(labels('vic')).toEqual([])
    expect(labels('fitzroy')).toEqual([])
    expect(labels('au-vic')).toEqual(['Location is in au-vic-fitzroy'])
    expect(labels('AU-VIC-FITZROY')).toEqual(['Location is in au-vic-fitzroy'])
    expect(labels('bris')).toEqual(['Location is in Brisbane'])
    expect(labels('queens')).toEqual(['Location is in Queensland'])
  })

  it('describes a place without a kind or parent by nothing', () => {
    const [first] = parseRecordQuery('perth', { fields, ...options })
    expect(first).not.toHaveProperty('description')
  })
})

describe('near a place', () => {
  const near = field.location('location', {
    label: 'Location',
    coordinatesKey: 'point'
  })
  const brisbane = { lat: -27.4698, lng: 153.0251 }
  const filter = (meters: number): RecordFilter => ({
    field: 'location',
    operator: 'near',
    value: { ...brisbane, meters, label: 'Brisbane' }
  })
  const matches = (row: object, meters: number) =>
    matchesRecordQuery(
      row,
      resolveRecordQuery(view([filter(meters)]).query, [near], options),
      [near]
    )
  const at = (point: unknown) => ({ location: 'x', point })
  const ipswich = { lat: -27.6171, lng: 152.7603 }

  it('is offered only where the records have coordinates', () => {
    expect(recordFilterOperators(near)).toContain('near')
    expect(recordFilterOperators(location)).not.toContain('near')
    expect(validateRecordView(view([filter(10)]), [location]).ok).toBe(false)
  })

  it('keeps the records inside the circle', () => {
    // Ipswich is about 31 km from Brisbane.
    expect(matches(at(ipswich), 30_000)).toBe(false)
    expect(matches(at(ipswich), 32_000)).toBe(true)
    expect(matches(at(brisbane), 1)).toBe(true)
  })

  it('matches a record with any of its points inside', () => {
    expect(matches(at([ipswich, brisbane]), 1000)).toBe(true)
    expect(matches(at([ipswich]), 1000)).toBe(false)
  })

  it.each([
    [undefined],
    [null],
    [[]],
    ['-27.4698,153.0251'],
    [{ lat: '-27.4698', lng: '153.0251' }],
    [{ lat: NaN, lng: 153.0251 }],
    [{ lat: -27.4698 }],
    [{ lat: 100, lng: 200 }]
  ])('leaves out a record whose point is %j', (point) => {
    expect(matches(at(point), 20_100_000)).toBe(false)
  })

  it('sends the circle to a server without its name', () => {
    const request = toRecordsRequest(
      view([filter(10_000)]).query,
      [near],
      options
    )
    expect(request.query.filters).toEqual([
      {
        field: 'location',
        operator: 'near',
        value: { ...brisbane, meters: 10_000 }
      }
    ])
  })

  it('reads back from a link, at four decimal places', () => {
    const value = {
      lat: -27.469812,
      lng: 153.025149,
      meters: 2500,
      label: 'Fortitude Valley, 100% Brisbane'
    }
    const params = recordViewToSearchParams(
      view([{ field: 'location', operator: 'near', value }])
    )
    expect(params.get('f')).toBe(
      'location:near:-27.4698,153.0251,2500,Fortitude Valley%2C 100%25 Brisbane'
    )
    expect(
      recordViewFromSearchParams(params, [near]).view.query.filters
    ).toEqual([
      {
        field: 'location',
        operator: 'near',
        value: { ...value, lat: -27.4698, lng: 153.0251 }
      }
    ])
  })

  it.each([
    'location:near:-27.4698,153.0251,2500',
    'location:near:-27.4698,153.0251,2500,Brisbane,Australia',
    'location:near:-27.4698,190,2500,Brisbane',
    'location:near:-27.4698,153.0251,0,Brisbane',
    'location:near:-27.4698,153.0251,2.5,Brisbane',
    'location:near:-97.4698,153.0251,2500,Brisbane',
    'location:near:x,153.0251,2500,Brisbane',
    'location:near:-27.4698,153.0251,2500,'
  ])('falls back on the link %s', (f) => {
    const params = new URLSearchParams([
      ['v', '1'],
      ['f', f]
    ])
    expect(recordViewFromSearchParams(params, [near]).source).toBe('fallback')
  })

  it.each([
    [500, '500 m'],
    [1000, '1 km'],
    [2500, '2.5 km'],
    [1234, '1.234 km'],
    [100_000, '100 km'],
    [1_500_000, '1,500 km']
  ])('reads %i metres as %s', (meters, distance) => {
    expect(describeRecordFilter(filter(meters), [near], options)).toEqual({
      label: `Location is within ${distance} of Brisbane`,
      value: `${distance} of Brisbane`
    })
  })

  it('says where a listed place is, as places can share a name', () => {
    const richmond = (value: string, parent: string, lat: number) => ({
      value,
      label: 'Richmond',
      kind: 'suburb' as const,
      parent,
      lat,
      lng: 145
    })
    const listed = {
      ...near,
      options: [
        { value: 'melbourne', label: 'Melbourne' },
        { value: 'sydney', label: 'Sydney' },
        richmond('richmond-vic', 'melbourne', -37.82301),
        richmond('richmond-nsw', 'sydney', -33.59912)
      ]
    }
    const detail = (lat: number, lng = 145, label = 'Richmond') =>
      describeRecordFilter(
        {
          field: 'location',
          operator: 'near',
          value: { lat, lng, meters: 500, label }
        },
        [listed],
        options
      ).detail
    expect(detail(-37.82301)).toBe('Suburb in Melbourne')
    // As a link holds it, at four places.
    expect(detail(-33.5991)).toBe('Suburb in Sydney')
    expect(detail(-20)).toBeUndefined()
    expect(detail(-37.82301, 150)).toBeUndefined()
    expect(detail(-37.82301, 145, 'My house')).toBeUndefined()
  })

  it('saves a view with its point as a link would hold it', () => {
    const value = { lat: -27.469812, lng: 153.025149, meters: 1, label: 'x' }
    const saved = validateRecordView(
      view([{ field: 'location', operator: 'near', value }]),
      [near]
    )
    expect(saved.ok && saved.view.query.filters[0]).toMatchObject({
      value: { ...value, lat: -27.4698, lng: 153.0251 }
    })
  })

  it('never writes a point it can’t read as one on the map', () => {
    const lost: RecordFilter = {
      field: 'location',
      operator: 'near',
      value: { lat: NaN, lng: 153, meters: 500, label: 'Lost' }
    }
    const params = recordViewToSearchParams(view([lost]))
    expect(recordViewFromSearchParams(params, [near]).source).toBe('fallback')
  })

  it('is the same filter whatever the place is called', () => {
    const renamed: RecordFilter = {
      field: 'location',
      operator: 'near',
      value: { ...brisbane, meters: 500, label: 'Brissie' }
    }
    expect(recordFilterKey(renamed)).toBe(recordFilterKey(filter(500)))
    expect(recordFilterKey(renamed)).not.toBe(recordFilterKey(filter(501)))
  })
})

describe('distances as typed', () => {
  const places = field.location('location', {
    label: 'Location',
    coordinatesKey: 'point',
    options: [
      {
        value: 'au-qld-brisbane',
        label: 'Brisbane',
        lat: -27.4698,
        lng: 153.0251
      },
      {
        value: 'au-nsw-broken-hill',
        label: 'Broken Hill',
        lat: -31.9505,
        lng: 141.4532
      },
      { value: 'au-wa-perth', label: 'Perth' },
      {
        value: 'au-vic-st-kilda',
        label: 'St Kilda',
        lat: -37.8676,
        lng: 144.981
      }
    ]
  })
  const typed = [
    field.text('name', { label: 'Name' }),
    places,
    recordFields<{ starts: string }>().date('starts', { label: 'Starts' })
  ]
  const read = (text: string, among: RecordField[] = typed) =>
    parseRecordQuery(text, { ...options, fields: among, limit: 50 }).map(
      ({ label, remainder }) => (remainder ? `${label} | ${remainder}` : label)
    )

  it.each([
    ['near bris', '25 km of Brisbane'],
    ['Near Brisbane', '25 km of Brisbane'],
    ['close to brisbane', '25 km of Brisbane'],
    ['near bris 10km', '10 km of Brisbane'],
    ['near broken hill 5 km', '5 km of Broken Hill'],
    ['within 10 km of bris', '10 km of Brisbane'],
    ['within 1.5km of broken hill', '1.5 km of Broken Hill'],
    ['500 m from brisbane', '500 m of Brisbane'],
    ['12 kilometres from bris', '12 km of Brisbane'],
    ['location near bris', '25 km of Brisbane'],
    ['near hill', '25 km of Broken Hill'],
    ['1,500 km from bris', '1,500 km of Brisbane'],
    ['location is within 10 km of bris', '10 km of Brisbane'],
    ['location: near bris', '25 km of Brisbane']
  ])('reads "%s"', (text, circle) => {
    expect(read(text)[0]).toBe(`Location is within ${circle}`)
  })

  it('leaves the rest of the text to other filters', () => {
    expect(read('near bris this weekend')).toEqual(
      expect.arrayContaining([
        'Location is within 25 km of Brisbane | this weekend',
        'Starts is this weekend | near bris'
      ])
    )
  })

  it.each([
    ['near perth'],
    ['near nowhere'],
    ['within 0 km of brisbane'],
    ['not near brisbane'],
    ['not within 10 km of brisbane']
  ])('reads no distance in "%s"', (text) => {
    expect(
      read(text).filter((l) => l.startsWith('Location is within'))
    ).toEqual([])
  })

  it.each([
    ['not near brisbane'],
    ['not within 10 km of brisbane'],
    ['not near st kilda'],
    ['not within 10 km of st kilda'],
    ['10 km not near st kil']
  ])('never offers the place itself for "%s"', (text) => {
    expect(read(text).filter((l) => l.startsWith('Location is in'))).toEqual([])
  })

  it('still offers a place after one that is ruled out', () => {
    expect(read('not near st kilda perth')).toContain(
      'Location is in Perth | not near st kilda'
    )
  })

  it('skips a place whose point isn’t on the map', () => {
    const option = (lat: unknown) =>
      ({ value: 'x', label: 'Lost', lat, lng: 153 }) as RecordOption
    for (const lat of [null, NaN, 153])
      expect(
        read('near lost', [{ ...places, options: [option(lat)] }])
      ).not.toContain('Location is within 25 km of Lost')
  })

  it('needs coordinates on the records', () => {
    const plain = { ...places, coordinatesKey: undefined }
    expect(read('near brisbane', [plain])).toEqual([
      'Location is in Brisbane | near'
    ])
  })
})
