import Ajv from 'ajv'
import { describe, expect, it } from 'vitest'

import { toRecordsRequest } from '../request'
import type { RecordsResponse } from '../response'
import { eventFields } from '../testFields'
import {
  recordViewJsonSchema,
  recordsRequestJsonSchema,
  recordsResponseJsonSchema
} from './index'

// A draft-07 validator, as a server would run, so the tests check what the
// schema itself accepts.
const ajv = new Ajv({ allErrors: true, strict: true })
const accepts = (schema: object, value: unknown) => ajv.validate(schema, value)

const view = {
  name: 'Melbourne this weekend',
  query: {
    search: 'lampshade',
    filters: [
      { field: 'city', operator: 'is', values: ['melbourne'] },
      { field: 'starts', operator: 'within', value: 'this-weekend' },
      { field: 'capacity', operator: 'between', value: [100, 500] }
    ],
    sort: [{ field: 'starts', direction: 'ascending' }]
  },
  layout: { type: 'table', columns: { hidden: ['created'] } }
}

const request = toRecordsRequest(
  view.query as Parameters<typeof toRecordsRequest>[0],
  eventFields,
  { now: new Date('2026-10-02T13:30:00Z'), timeZone: 'Australia/Melbourne' },
  { page: 0, pageSize: 50 }
)

describe('recordViewJsonSchema', () => {
  it('accepts a stored view, with or without its version', () => {
    expect(accepts(recordViewJsonSchema(), view)).toBe(true)
    expect(accepts(recordViewJsonSchema(), { ...view, version: 1 })).toBe(true)
  })

  it.each([
    ['another version', { ...view, version: 2 }],
    [
      'an unknown operator',
      {
        ...view,
        query: {
          ...view.query,
          filters: [{ field: 'name', operator: 'like', value: 'x' }]
        }
      }
    ],
    ['an unknown key', { ...view, page: 2 }]
  ])('rejects a view with %s', (_, value) => {
    expect(accepts(recordViewJsonSchema(), value)).toBe(false)
  })
})

describe('recordsRequestJsonSchema', () => {
  it('takes an entity as text, or none', () => {
    const schema = recordsRequestJsonSchema()
    expect(accepts(schema, { ...request, entity: 'events' })).toBe(true)
    expect(accepts(schema, { ...request, entity: 7 })).toBe(false)
  })

  it('accepts the request toRecordsRequest builds', () => {
    expect(accepts(recordsRequestJsonSchema(), request)).toBe(true)
    const unpaged = { version: request.version, query: request.query }
    expect(accepts(recordsRequestJsonSchema(), unpaged)).toBe(true)
    expect(
      accepts(recordsRequestJsonSchema(), { ...unpaged, start: 0, end: 50 })
    ).toBe(true)
    expect(
      accepts(recordsRequestJsonSchema(), { ...unpaged, ids: ['ev-1'] })
    ).toBe(true)
    expect(
      accepts(recordsRequestJsonSchema(), { ...unpaged, facets: ['city'] })
    ).toBe(true)
  })

  it('accepts version 1, except with a filter only version 2 has', () => {
    const schema = recordsRequestJsonSchema()
    const withFilter = (version: number, operator: string) => ({
      ...request,
      version,
      query: {
        ...request.query,
        filters: [{ field: 'capacity', operator, value: 40 }]
      }
    })
    expect(accepts(schema, withFilter(1, 'gt'))).toBe(true)
    for (const operator of ['gte', 'lte']) {
      expect(accepts(schema, withFilter(1, operator))).toBe(false)
      expect(accepts(schema, withFilter(2, operator))).toBe(true)
    }
  })

  it('accepts keys a later release adds, at the top and in the query', () => {
    expect(
      accepts(recordsRequestJsonSchema(), {
        ...request,
        highlight: ['city'],
        query: { ...request.query, scopeCount: 1 }
      })
    ).toBe(true)
  })

  it.each([
    ['no version', { ...request, version: undefined }],
    ['a version it cannot read', { ...request, version: 3 }],
    ['its version as text', { ...request, version: '1' }],
    [
      'an unknown operator',
      {
        ...request,
        query: {
          ...request.query,
          filters: [{ field: 'name', operator: 'like', value: 'x' }]
        }
      }
    ],
    [
      'an unknown filter key',
      {
        ...request,
        query: {
          ...request.query,
          filters: [
            { field: 'city', operator: 'is', values: ['perth'], scope: true }
          ]
        }
      }
    ],
    [
      'an unresolved date filter',
      {
        ...request,
        query: {
          ...request.query,
          filters: [{ field: 'starts', operator: 'within', value: 'today' }]
        }
      }
    ],
    ['no zone', { ...request, query: { ...request.query, timeZone: '' } }],
    ['a negative page', { ...request, page: -1 }],
    ['an id that is not a string', { ...request, ids: [1] }],
    ['a facet that is not a string', { ...request, facets: [1] }],
    ['a page without its size', { ...request, pageSize: undefined }],
    ['an end without its start', { version: 2, query: request.query, end: 50 }]
  ])('rejects a request with %s', (_, value) => {
    expect(
      accepts(recordsRequestJsonSchema(), JSON.parse(JSON.stringify(value)))
    ).toBe(false)
  })
})

describe('recordsResponseJsonSchema', () => {
  const response: RecordsResponse<{ id: string }> = {
    rows: [{ id: 'ev-1' }],
    rowCount: 10_000,
    rowCountExact: false,
    totals: { label: 'Totals', values: { sold: 412, gross: null } },
    facets: { city: [{ value: 'perth', label: 'Perth', count: 2 }] }
  }

  it.each([
    ['every key', response],
    ['rows alone', { rows: [] }],
    ['a key a later release adds', { ...response, highlight: {} }]
  ])('accepts %s', (_, value) => {
    expect(accepts(recordsResponseJsonSchema(), value)).toBe(true)
  })

  it.each([
    ['no rows', { rowCount: 3 }],
    ['a row that is not an object', { rows: ['ev-1'] }],
    ['null for a count it does not know', { rows: [], rowCount: null }],
    ['null for an exact count', { rows: [], rowCountExact: null }],
    ['null for no totals', { rows: [], totals: null }],
    ['a count below 0', { rows: [], rowCount: -1 }],
    ['part of a record as its count', { rows: [], rowCount: 1.5 }],
    ['totals to add up in the browser', { rows: [], totals: 'sum' }],
    ['null for no facets', { rows: [], facets: null }],
    ['a facet with no value', { rows: [], facets: { city: [{ count: 2 }] } }],
    [
      'null for a facet it does not count',
      { rows: [], facets: { city: [{ value: 'perth', count: null }] } }
    ]
  ])('rejects %s', (_, value) => {
    expect(accepts(recordsResponseJsonSchema(), value)).toBe(false)
  })
})
