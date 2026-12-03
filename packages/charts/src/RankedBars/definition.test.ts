import { createChartScene } from '@tanstack/charts'
import { renderChartSvg as renderSceneSvg } from '@tanstack/charts/svg'
import { describe, expect, it } from 'vitest'

import { textRoom } from '../plot/endLabels'
import { plotFrame } from '../plot/frame'
import { hexPaint } from '../plot/paint'
import { rankedBars } from './definition'
import { attendanceExample, channelExample, suburbExample } from './examples'
import { rankedBarsTable } from './table'
import type { RankedBarsProps } from './types'

const paint = hexPaint('light')
const sceneOf = (props: RankedBarsProps) =>
  createChartScene(rankedBars.build(props, paint, plotFrame(260, 'default')), {
    width: 560,
    height: 260
  })
const svgOf = (props: RankedBarsProps) =>
  renderSceneSvg(sceneOf(props), { ariaLabel: rankedBars.summary(props) })

const fillsOf = (svg: string) =>
  [...svg.matchAll(/<rect[^>]*fill="([^"]+)"/g)].map((m) => m[1])

describe('rankedBars', () => {
  it('paints the highlighted bar and leaves the rest as context', () => {
    const svg = svgOf(channelExample)
    expect(svg).toContain(`fill="${paint.highlight}"`)
    expect(svg).toContain(`fill="${paint.context}"`)
    expect(svg).toContain(`fill="${paint.other}"`)
  })

  it('paints every bar in the first palette colour with no highlight', () => {
    const fills = fillsOf(svgOf({ ...channelExample, highlight: undefined }))
    expect(fills).toContain(paint.categorical[0])
    expect(fills).not.toContain(paint.highlight)
    expect(fills).not.toContain(paint.context)
  })

  it('writes shares at the bar ends', () => {
    expect(svgOf(suburbExample)).toMatch(
      /data-ts-key="label-values[^"]*"[^>]*>\d+%</
    )
  })

  it('compacts bar labels past 10,000', () => {
    const svg = svgOf({
      data: [
        { c: 'A', v: 24_000 },
        { c: 'B', v: 9_500 }
      ],
      x: 'c',
      y: 'v'
    })
    expect(svg).toContain('>24k<')
    expect(svg).toContain('>9,500<')
    expect(svg).not.toContain('>24,000<')
  })

  it('draws a reference tick per bar', () => {
    expect(
      svgOf(attendanceExample).match(/data-ts-key="reference:[^"]*"/g)
    ).toHaveLength(3)
  })

  it('draws the reference as a share of the same total in share mode', () => {
    const props: RankedBarsProps = {
      data: [
        { c: 'A', v: 3, r: 3 },
        { c: 'B', v: 1, r: 1 }
      ],
      x: 'c',
      y: 'v',
      share: true,
      reference: { field: 'r', label: 'Last year' }
    }
    const bar = sceneOf(props).points.find((p) => p.markId === 'series-1')!
    const svg = svgOf(props)
    expect(svg).toMatch(/data-ts-key="reference:[^"]*"/)
    expect(bar.xValue).toBe(0.75)
  })

  it('focuses only the bars, in rank order', () => {
    const points = sceneOf(attendanceExample).points
    expect(new Set(points.map((p) => p.markId))).toEqual(new Set(['series-1']))
    expect(points.map((p) => p.yValue)).toEqual([
      'Friday',
      'Saturday',
      'Sunday matinee'
    ])
  })

  it('gives highlighted, context and Other bars their own marks', () => {
    const points = sceneOf(channelExample).points
    const markOf = (name: string) =>
      points.filter((p) => p.yValue === name).map((p) => p.markId)
    expect(points).toHaveLength(8)
    expect(markOf('Email')).toEqual(['series-1'])
    expect(markOf('Instagram')).toEqual(['series-2'])
    expect(markOf('Facebook')).toEqual(['series-2'])
    expect(markOf('Other')).toEqual(['series-other'])
  })

  it('keeps every named bar in one mark with no highlight', () => {
    const points = sceneOf({ ...channelExample, highlight: undefined }).points
    expect(new Set(points.map((p) => p.markId))).toEqual(
      new Set(['series-1', 'series-other'])
    )
  })

  it('runs its categories down the y axis', () => {
    expect(rankedBars.categoryAxis?.(channelExample)).toBe('y')
  })

  it('lets the longest bar reach the value label margin', () => {
    const props: RankedBarsProps = {
      data: [
        { c: 'A', v: 612 },
        { c: 'B', v: 100 }
      ],
      x: 'c',
      y: 'v'
    }
    const [, x, width] =
      /<rect data-ts-key="series-1:[^"]*:A"[^>]*x="([\d.]+)"[^>]*width="([\d.]+)"/.exec(
        svgOf(props)
      )!
    const labelRoom = textRoom(['612'], plotFrame(260, 'default'), 12)
    expect(Number(x) + Number(width)).toBeCloseTo(560 - labelRoom, 0)
  })

  it('plots all-zero data with no NaN', () => {
    expect(
      svgOf({
        data: [
          { c: 'A', v: 0 },
          { c: 'B', v: 0 }
        ],
        x: 'c',
        y: 'v',
        share: true
      })
    ).not.toMatch(/NaN|Infinity/)
  })

  it('keys the reference in the legend', () => {
    expect(
      rankedBars.legend(attendanceExample, paint, plotFrame(220, 'default'))
    ).toEqual([
      expect.objectContaining({ label: 'Similar shows', shape: 'line' })
    ])
    expect(
      rankedBars.legend(channelExample, paint, plotFrame(220, 'default'))
    ).toEqual([])
  })

  it('names the plot by its leader when there is no takeaway', () => {
    expect(rankedBars.summary({ ...channelExample, takeaway: undefined })).toBe(
      'Email leads with 612 orders, ahead of Instagram with 388'
    )
  })

  it('names the largest bar as the leader when sort is off', () => {
    expect(
      rankedBars.summary({
        data: [
          { band: '18 to 24', buyers: 412 },
          { band: '25 to 34', buyers: 958 },
          { band: '35 to 44', buyers: 503 }
        ],
        x: 'band',
        y: 'buyers',
        sort: false
      })
    ).toBe('25 to 34 leads with 958 buyers, ahead of 35 to 44 with 503')
  })

  it('never compares the leader against Other', () => {
    expect(
      rankedBars.summary({ ...channelExample, takeaway: undefined, limit: 2 })
    ).toBe('Email leads with 612 orders, ahead of Instagram with 388')
  })

  it('names an empty plot by its fields', () => {
    expect(rankedBars.summary({ data: [], x: 'channel', y: 'orders' })).toBe(
      'Orders by channel'
    )
  })

  it('asks for the empty state with nothing to rank', () => {
    expect(rankedBars.emptyMessage({ data: [], x: 'c', y: 'v' })).toBe(
      'Nothing to rank yet'
    )
    expect(rankedBars.emptyMessage(channelExample)).toBeUndefined()
  })

  it('speaks a bar with its share', () => {
    expect(
      rankedBars.describe(
        { x: 'West End', y: 161, series: 'Buyers', index: 1 },
        suburbExample
      )
    ).toMatch(/^West End, 161 buyers, \d+% of the total$/)
  })

  it('speaks a bar with its reference', () => {
    expect(
      rankedBars.describe(
        { x: 'Friday', y: 0.94, series: 'Attended', index: 0 },
        attendanceExample
      )
    ).toBe('Friday, 94% attended, similar shows 90%')
  })

  it('speaks the rolled up Other bar', () => {
    expect(
      rankedBars.describe(
        { x: 'Other', y: 63, series: 'Orders', index: -1 },
        channelExample
      )
    ).toBe('Other, 63 orders')
  })

  it('lists value, share and reference in the tooltip', () => {
    const tip = rankedBars.tooltip(
      [{ x: 'Friday', y: 0.94, series: 'Attended', index: 0 }],
      attendanceExample,
      paint
    )
    expect(tip.title).toBe('Friday')
    expect(tip.rows.map((r) => [r.label, r.value])).toEqual([
      ['Attended', '94%'],
      ['Similar shows', '90%']
    ])
    expect(
      rankedBars
        .tooltip(
          [{ x: 'West End', y: 161, series: 'Buyers', index: 1 }],
          suburbExample,
          paint
        )
        .rows.map((r) => r.label)
    ).toEqual(['Buyers', 'Share'])
  })
})

describe('rankedBars decimal places', () => {
  const payments: RankedBarsProps = {
    data: [
      { method: 'Card', value: 3116 },
      { method: 'Cash', value: 634 }
    ],
    x: 'method',
    y: 'value',
    format: 'currency'
  }
  const card = { x: 'Card', y: 3116, series: 'Value', index: 0 }
  const tip = (props: RankedBarsProps) =>
    rankedBars.tooltip([card], props, paint).rows[0]?.value

  it('reads money with cents in the labels, tooltip and aloud', () => {
    expect(svgOf(payments)).toMatch(/>\$634\.00</)
    expect(tip(payments)).toBe('$3,116.00')
    expect(rankedBars.describe(card, payments)).toContain('$3,116.00')
  })

  it('trims zeros from whole money when asked', () => {
    const trimmed = {
      ...payments,
      trailingZeroDisplay: 'stripIfInteger' as const
    }
    expect(tip(trimmed)).toBe('$3,116')
    expect(svgOf(trimmed)).toMatch(/>\$634</)
    expect(rankedBars.describe(card, trimmed)).toBe('Card, $3,116 value')
    expect(rankedBars.summary(trimmed)).toBe(
      'Card leads with $3,116 value, ahead of Cash with $634'
    )
  })

  it('passes the decimal places to the table', () => {
    const columns = rankedBarsTable({
      ...payments,
      reference: { field: 'value', label: 'Last tour' },
      decimals: 0,
      trailingZeroDisplay: 'stripIfInteger'
    }).columns
    expect(columns[1]).toMatchObject({
      format: 'currency',
      decimals: 0,
      trailingZeroDisplay: 'stripIfInteger'
    })
    expect(columns.at(-1)).toMatchObject({ header: 'Last tour', decimals: 0 })
  })
})

describe('rankedBarsTable', () => {
  it('lists every original row, not the rollup, largest first', () => {
    const table = rankedBarsTable(channelExample)
    expect(table.rows).toHaveLength(channelExample.data.length)
    expect(table.columns.map((c) => c.header)).toEqual(['Channel', 'Orders'])
    expect(table.rows.map((r) => r.channel)).toEqual(
      channelExample.data.map((r) => r.channel)
    )
  })

  it('adds share and reference columns', () => {
    expect(rankedBarsTable(suburbExample).columns.map((c) => c.header)).toEqual(
      ['Suburb', 'Buyers', 'Share']
    )
    expect(
      rankedBarsTable(attendanceExample).columns.map((c) => c.header)
    ).toEqual(['Show', 'Attended', 'Similar shows'])
  })

  it('fills the share column from the full total', () => {
    const rows = rankedBarsTable(suburbExample).rows
    expect(rows[0]!.share).toBeCloseTo(161 / 612, 6)
  })

  it('keeps a share field in the data apart from the share column', () => {
    const table = rankedBarsTable({
      data: [
        { venue: 'Kazoo Hollow Room', share: 3, last: 1 },
        { venue: 'Opal Harpoon Room', share: 1, last: 2 }
      ],
      x: 'venue',
      y: 'share',
      share: true,
      reference: { field: 'last', label: 'Last tour' }
    })
    // The value column is the data's share field; the computed one comes next.
    const shareKey = table.columns[2]!.key
    expect(table.columns.map((c) => c.key)).toEqual([
      'venue',
      'share',
      shareKey,
      'last'
    ])
    expect(shareKey).not.toBe('share')
    expect(table.rows[0]).toMatchObject({ share: 3, [shareKey]: 0.75 })
  })

  it('keeps a reference field named share apart from the share column', () => {
    const table = rankedBarsTable({
      data: [
        { venue: 'Kazoo Hollow Room', tickets: 3, share: 9 },
        { venue: 'Opal Harpoon Room', tickets: 1, share: 8 }
      ],
      x: 'venue',
      y: 'tickets',
      share: true,
      reference: { field: 'share', label: 'Last tour' }
    })
    const shareKey = table.columns.find((c) => c.header === 'Share')!.key
    expect(shareKey).not.toBe('share')
    expect(table.rows[0]).toMatchObject({ share: 9, [shareKey]: 0.75 })
  })

  it('keeps a category field named share apart from the share column', () => {
    const table = rankedBarsTable({
      data: [
        { share: 'Kazoo Hollow Room', tickets: 3 },
        { share: 'Opal Harpoon Room', tickets: 1 }
      ],
      x: 'share',
      y: 'tickets',
      share: true
    })
    // The category column comes first; the computed share is third.
    const shareKey = table.columns[2]!.key
    expect(table.columns.map((c) => c.key)).toEqual([
      'share',
      'tickets',
      shareKey
    ])
    expect(shareKey).not.toBe('share')
    expect(table.rows[0]).toMatchObject({
      share: 'Kazoo Hollow Room',
      [shareKey]: 0.75
    })
  })

  it('keeps rows with no number at the end', () => {
    const rows = rankedBarsTable({
      data: [
        { c: 'A', v: null },
        { c: 'B', v: 2 }
      ],
      x: 'c',
      y: 'v',
      share: true
    }).rows
    expect(rows).toEqual([
      { c: 'B', v: 2, share: 1 },
      { c: 'A', v: null, share: null }
    ])
  })
})

describe('rankedBars keys', () => {
  it('keys labels and ticks by bar name, so they follow their bar', () => {
    const svg = svgOf(attendanceExample)
    for (const id of ['label-values', 'reference'])
      expect(
        [...svg.matchAll(new RegExp(`data-ts-key="${id}:[^"]*"`, 'g'))].map(
          (m) => m[0].endsWith(':Sunday matinee"')
        )
      ).toContain(true)
  })
})

describe('rankedBars with repeated names', () => {
  const repeated: RankedBarsProps = {
    data: [
      { channel: 'Email', orders: 5, similar: 4 },
      { channel: 'Email', orders: 3, similar: 2 },
      { channel: 'Social', orders: 6, similar: null }
    ],
    x: 'channel',
    y: 'orders',
    reference: { field: 'similar', label: 'Similar shows' }
  }

  it('adds them up instead of throwing', () => {
    expect(() => sceneOf(repeated)).not.toThrow()
    expect(rankedBars.summary(repeated)).toBe(
      'Email leads with 8 orders, ahead of Social with 6'
    )
  })

  it('lists one table row per name with the summed values', () => {
    expect(rankedBarsTable(repeated).rows).toEqual([
      { channel: 'Email', orders: 8, similar: 6 },
      { channel: 'Social', orders: 6, similar: null }
    ])
  })
})

describe('rankedBars shares to decimal places', () => {
  const shares: RankedBarsProps = {
    data: [
      { method: 'Card', value: 3116 },
      { method: 'Cash', value: 634 }
    ],
    x: 'method',
    y: 'value',
    format: 'currency',
    decimals: 2,
    share: true
  }
  const card = { x: 'Card', y: 3116, series: 'Value', index: 0 }

  it('reads shares to the decimal places on the plot, in the tooltip, aloud and in the table', () => {
    expect(svgOf(shares)).toMatch(/>83\.09%</)
    expect(
      rankedBars.tooltip([card], shares, paint).rows.map((r) => r.value)
    ).toEqual(['$3,116.00', '83.09%'])
    expect(rankedBars.describe(card, shares)).toMatch(/, 83\.09% of the total$/)
    expect(rankedBarsTable(shares).columns.at(-1)).toMatchObject({
      header: 'Share',
      format: 'percent',
      decimals: 2
    })
  })
})
