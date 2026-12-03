'use client'

import { useEffect } from 'react'

import { isDev } from '../../utils/isDev'
import { RecordsSelectionDock } from './RecordsBulkActions'
import { ShowingSelected } from './RecordsSelectionCount'
import { activeLayout, useRecordsData, useRecordsLayoutValue } from './context'
import type { RecordsContentProps } from './layouts'

let warnedNoLayout = false

/** Shows the records in the layout the view names, or the first one given. */
export function RecordsContent(props: RecordsContentProps) {
  const records = useRecordsData()
  const { layouts, bulkMounted } = useRecordsLayoutValue()
  const layout = activeLayout(layouts, records.view)
  useEffect(() => {
    if (layout || warnedNoLayout || !isDev()) return
    warnedNoLayout = true
    console.warn(
      '[Roadie] Records.Content has no layout to show. Pass layouts to Records.Root, such as [tableLayout(columns)].'
    )
  }, [layout])
  if (!layout) return null
  // Each definition pairs its Content with its own config.
  const content = <layout.Content {...props} config={layout.config as never} />
  // Always selecting, the selection bar is the count, so it shows without Records.BulkActions.
  const dock = records.alwaysSelecting && !bulkMounted && (
    <RecordsSelectionDock />
  )
  if (!records.showSelected)
    return dock ? (
      <>
        {content}
        {dock}
      </>
    ) : (
      content
    )
  return (
    <>
      <ShowingSelected />
      {content}
      {dock}
    </>
  )
}
RecordsContent.displayName = 'Records.Content'
