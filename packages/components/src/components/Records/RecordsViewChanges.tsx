'use client'

import { type RefObject, useRef, useState } from 'react'

import { cn } from '@oztix/roadie-core/utils'

import { Button } from '../Button'
import { RecordsViewName, useRun } from './RecordsViewDialogs'
import { useRecordsData, useRecordsStable } from './context'
import { firstSurvivor, useKeepFocusOnLeave } from './useBulkActions'
import { type RecordsViewHandlers, asNewView } from './viewHandlers'

export type RecordsViewChangesProps = Pick<
  RecordsViewHandlers,
  'onSave' | 'onSaveAs'
> & {
  className?: string
}

const VIEW_FIRST = ['view', 'selection', 'rows'] as const

/**
 * A strip that shows only while the view differs from its `baseline`: Save,
 * Save as new and Reset. The app keeps the views, so each save calls its
 * handler, and Reset goes back to the `baseline`.
 */
export function RecordsViewChanges(props: RecordsViewChangesProps) {
  const { modified, view } = useRecordsData()
  const { scope } = useRecordsStable()
  const saveAsRef = useRef<HTMLButtonElement>(null)
  const [naming, setNaming] = useState(false)
  const { onSaveAs } = props
  return (
    <>
      {modified && (
        <Strip
          {...props}
          saveAsRef={saveAsRef}
          onName={() => setNaming(true)}
        />
      )}
      {/* Out here, as the strip goes once the app opens the new view. */}
      {naming && onSaveAs && (
        <RecordsViewName
          kind='save-as'
          initialName=''
          finalFocus={() =>
            saveAsRef.current ?? firstSurvivor(scope, VIEW_FIRST) ?? null
          }
          onClose={() => setNaming(false)}
          onSubmit={(name) => onSaveAs(asNewView(view, name))}
        />
      )}
    </>
  )
}
RecordsViewChanges.displayName = 'Records.ViewChanges'

function Strip({
  onSave,
  onSaveAs,
  className,
  saveAsRef,
  onName
}: RecordsViewChangesProps & {
  saveAsRef: RefObject<HTMLButtonElement | null>
  /** Save as new was pressed, so ask for a name. */
  onName: () => void
}) {
  const { baseline, view, resetView } = useRecordsData()
  const ref = useRef<HTMLDivElement>(null)
  const { pending, error, setError, run } = useRun(
    'The view wasn’t saved. Try again.'
  )
  // Saving or resetting takes the strip away, and the focus in it.
  useKeepFocusOnLeave(ref, VIEW_FIRST)
  if (!baseline) return null

  return (
    <div
      ref={ref}
      role='group'
      aria-label='Unsaved changes'
      data-slot='records-view-changes'
      className={cn(
        'flex basis-full flex-wrap items-center gap-2 rounded-lg py-1.5 ps-3 pe-1.5 emphasis-subtler',
        className
      )}
    >
      {error ? (
        <p
          role='alert'
          className='min-w-0 grow text-sm text-subtle intent-danger'
        >
          {error}
        </p>
      ) : (
        <p className='min-w-0 grow text-sm text-subtle'>Unsaved changes</p>
      )}
      <div className='ms-auto flex flex-wrap gap-1'>
        <Button
          size='sm'
          emphasis='subtler'
          disabled={pending}
          onClick={resetView}
        >
          Reset
        </Button>
        {onSaveAs && (
          <Button
            ref={saveAsRef}
            size='sm'
            emphasis='subtler'
            disabled={pending}
            onClick={() => {
              setError(null)
              onName()
            }}
          >
            Save as new
          </Button>
        )}
        {onSave && (
          <Button
            size='sm'
            emphasis='normal'
            pending={pending}
            onClick={() =>
              void run(() =>
                onSave({ ...view, id: baseline.id, name: baseline.name })
              )
            }
          >
            Save
          </Button>
        )}
      </div>
    </div>
  )
}
