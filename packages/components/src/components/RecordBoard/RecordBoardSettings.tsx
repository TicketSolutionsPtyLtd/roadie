'use client'

import type { RecordLayout } from '@oztix/roadie-core/records'

import { RecordsGroupSettings } from '../Records/RecordsGroupSettings'
import { useRecordsData } from '../Records/context'
import { boardGroupFields } from './RecordBoardContent'
import type { BoardLayoutConfig } from './types'

const levelNames = ['Columns', 'Lanes'] as const

/** The board's part of `Records.Options`: the option field its columns come from, and the one its lanes do, or none. */
export function RecordBoardSettings({ config }: { config: BoardLayoutConfig }) {
  const { fields, view, setLayout } = useRecordsData()
  // What the board draws: the view's levels, else the definition's, leaving out a field that can't group.
  const { column, lane } = boardGroupFields(fields, view.layout, config.groupBy)
  // Lanes follow columns, so with no columns there are none to show.
  const levels = column ? [column.key, ...(lane ? [lane.key] : [])] : []
  return (
    <RecordsGroupSettings
      levels={levels}
      names={levelNames}
      required
      onLevels={(groupBy) =>
        setLayout({ type: 'board', groupBy: keepThird(view.layout, groupBy) })
      }
    />
  )
}
RecordBoardSettings.displayName = 'RecordBoardSettings'

/** The board draws two levels, and a view's third stays for the other layouts while both are set, unless it moved up. */
function keepThird(layout: RecordLayout, groupBy: string[]) {
  const third = layout.type === 'board' ? layout.groupBy?.[2] : undefined
  return groupBy.length === 2 && third && !groupBy.includes(third)
    ? [...groupBy, third]
    : groupBy
}
