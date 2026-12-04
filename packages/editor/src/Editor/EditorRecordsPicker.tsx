'use client'

import { type RefObject, useState } from 'react'

import { RecordList } from '@oztix/roadie-components/record-list'
import type { RecordSelection } from '@oztix/roadie-core/records'

import type { EditorSetting } from '../extensions'

export type RecordsSetting = Extract<EditorSetting, { type: 'records' }>
type Row = Record<string, unknown>

type PickerProps = {
  setting: RecordsSetting
  title: string
  initial: readonly string[]
  /** Holds the picks, for the drawer's Done to read. */
  picksRef: RefObject<readonly string[]>
}

/** The records to pick from, searched, up to the setting's `max`. */
export function RecordsPicker({
  setting,
  title,
  initial,
  picksRef
}: PickerProps) {
  const [selection, setSelection] = useState<RecordSelection>({
    ids: [...initial]
  })
  return (
    <div className='grid'>
      <RecordList<Row>
        caption={title}
        data={setting.data as readonly Row[]}
        fields={setting.fields}
        getRowId={(row) => String(row.id)}
        recordName={setting.recordName}
        row={setting.row}
        selectable='always'
        selectionLimit={setting.max}
        selection={selection}
        onSelectionChange={(next) => {
          if (!('ids' in next)) return
          picksRef.current = next.ids
          setSelection(next)
        }}
        searchFocusShortcut={false}
      />
    </div>
  )
}
