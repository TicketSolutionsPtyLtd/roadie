'use client'

import { useEffect } from 'react'

import { isDev } from '../../utils/isDev'
import {
  type GroupHeadingLevel,
  GroupHeadingLevelContext
} from './RecordGroupSection'
import { RecordsSelectionDock } from './RecordsBulkActions'
import { ShowingSelected } from './RecordsSelectionCount'
import { activeLayout, useRecordsData, useRecordsLayoutValue } from './context'
import type { RecordsContentProps } from './layouts'
import { SearchMarks } from './searchMarks'

let warnedNoLayout = false

type RecordsContentPartProps = RecordsContentProps & {
  /** Heading level of the outermost group titles, with one level down for each group inside, to h6. Set it to one below the heading over the records. @default 2 */
  groupHeadingLevel?: GroupHeadingLevel
}

/** Shows the records in the layout the view names, or the first one given. */
export function RecordsContent({
  groupHeadingLevel = 2,
  ...props
}: RecordsContentPartProps) {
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
  // A server matches words its own way, so only the browser's matches are marked.
  const content = (
    <SearchMarks
      search={records.mode === 'browser' ? records.scopedQuery.search : ''}
    >
      {/* Each definition pairs its Content with its own config. */}
      <GroupHeadingLevelContext value={groupHeadingLevel}>
        <layout.Content {...props} config={layout.config as never} />
      </GroupHeadingLevelContext>
    </SearchMarks>
  )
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
