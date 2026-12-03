'use client'

import { useEffect } from 'react'

import { isDev } from '../../utils/isDev'
import { Button } from '../Button'
import { RecordsSelectionDock } from './RecordsBulkActions'
import { activeLayout, useRecordsData, useRecordsLayoutValue } from './context'
import { formatCount } from './count'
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
  const count = records.resultCount
  const noun = count === 1 ? records.recordName.one : records.recordName.other
  return (
    <>
      <div
        data-slot='records-showing-selected'
        className='flex items-center gap-2 rounded-xl emphasis-subtle py-2 ps-3 pe-2 text-sm'
      >
        <div className='grid min-w-0 flex-1'>
          <p className='font-semibold text-strong'>
            Showing {formatCount(count, true)} selected {noun}
          </p>
          <p className='text-xs text-subtle'>Your search is set aside</p>
        </div>
        <Button
          size='sm'
          emphasis='subtler'
          className='shrink-0'
          onClick={() => records.setShowSelected(false)}
        >
          Show all
        </Button>
      </div>
      {content}
      {dock}
    </>
  )
}
RecordsContent.displayName = 'Records.Content'
