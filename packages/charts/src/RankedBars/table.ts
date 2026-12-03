import type { TableRow } from '@oztix/roadie-core/dashboard'

import type { ChartTable } from '../Chart'
import { unusedKey } from '../StackedBars/table'
import { fieldLabel, valueColumn, xColumn } from '../plot/table'
import { shareStyle } from '../plot/values'
import { rankRows } from './rank'
import type { RankedBarsProps } from './types'

export function rankedBarsTable(props: RankedBarsProps): ChartTable {
  const rows = rankRows(props)
  const total = rows.reduce((sum, row) => sum + (row.value ?? 0), 0) || 1
  const reference = props.reference
  // A field the data names `share` keeps its own column.
  const share = unusedKey('share', [
    props.x,
    props.y,
    ...(reference ? [reference.field] : [])
  ])
  const columns = [
    xColumn(props.x),
    valueColumn(props.y, fieldLabel(props.y), props),
    ...(props.share ? [valueColumn(share, 'Share', shareStyle(props))] : []),
    ...(reference ? [valueColumn(reference.field, reference.label, props)] : [])
  ]
  return {
    columns,
    rows: rows.map(({ name, value, reference: ref }): TableRow => ({
      [props.x]: name,
      [props.y]: value,
      ...(props.share && { [share]: value === null ? null : value / total }),
      ...(reference && { [reference.field]: ref })
    }))
  }
}
