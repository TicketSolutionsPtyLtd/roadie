'use client'

import { type RefObject, useId, useRef, useState } from 'react'

import {
  CopyIcon,
  FloppyDiskIcon,
  HouseIcon,
  PencilSimpleIcon,
  TrashIcon
} from '@phosphor-icons/react'

import type { RecordView } from '@oztix/roadie-core/records'

import { Button } from '../Button'
import {
  RecordsViewDelete,
  RecordsViewName,
  type ViewDialog,
  useRun
} from './RecordsViewDialogs'
import { useRecordsData } from './context'
import { type RecordsViewHandlers, asNewView, viewName } from './viewHandlers'

export type RecordsViewManageProps = Omit<RecordsViewHandlers, 'onSave'>

/** Whether the open view has anything to manage. */
export function useManages({
  onSaveAs,
  onRename,
  onDuplicate,
  onSetDefault,
  onDelete
}: RecordsViewManageProps) {
  const { baseline } = useRecordsData()
  return Boolean(
    baseline ? onRename || onDuplicate || onSetDefault || onDelete : onSaveAs
  )
}

/** The View drawer's last section: what people can do with the saved view that's open. */
export function RecordsViewManage({
  onSaveAs,
  onRename,
  onDuplicate,
  onSetDefault,
  onDelete,
  leaveRef,
  onLeave
}: RecordsViewManageProps & {
  /** Where focus goes when another view opens, and the drawer closes. */
  leaveRef: RefObject<HTMLElement | null>
  /** Another view is opening in this one's place. */
  onLeave: () => void
}) {
  const { baseline, view } = useRecordsData()
  const headingId = useId()
  // With the view it opened for, as the app can open another meanwhile.
  const [dialog, setDialog] = useState<{
    kind: ViewDialog
    of: RecordView | undefined
  } | null>(null)
  const kind = dialog?.kind
  const of = dialog?.of
  const [left, setLeft] = useState(false)
  const openedBy = useRef<HTMLElement>(null)
  const { pending, error, setError, run } = useRun(
    'The view wasn’t set as the default. Try again.'
  )
  const opens = (next: ViewDialog) => ({
    onClick: (event: { currentTarget: HTMLElement }) => {
      openedBy.current = event.currentTarget
      setError(null)
      setDialog({ kind: next, of: baseline })
    }
  })
  const leaving = async (work: void | Promise<unknown>) => {
    await work
    setLeft(true)
    onLeave()
  }
  const shared = {
    finalFocus: left ? leaveRef : openedBy,
    onClose: () => setDialog(null)
  }

  return (
    <section
      aria-labelledby={headingId}
      data-slot='records-view-manage'
      className='grid gap-2'
    >
      <h3 id={headingId} className='text-display-ui-6 text-strong'>
        {baseline ? `Manage ${viewName(baseline)}` : 'Manage view'}
      </h3>
      <div className='flex flex-wrap gap-2'>
        {!baseline && onSaveAs && (
          <Button size='sm' {...opens('save-as')}>
            <FloppyDiskIcon weight='bold' className='size-4' aria-hidden />
            Save as new
          </Button>
        )}
        {baseline && onRename && (
          <Button size='sm' disabled={pending} {...opens('rename')}>
            <PencilSimpleIcon weight='bold' className='size-4' aria-hidden />
            Rename
          </Button>
        )}
        {baseline && onDuplicate && (
          <Button size='sm' disabled={pending} {...opens('duplicate')}>
            <CopyIcon weight='bold' className='size-4' aria-hidden />
            Duplicate
          </Button>
        )}
        {baseline && onSetDefault && (
          <Button
            size='sm'
            pending={pending}
            onClick={() => void run(() => onSetDefault(baseline))}
          >
            <HouseIcon weight='bold' className='size-4' aria-hidden />
            Set as default
          </Button>
        )}
        {baseline && onDelete && (
          <Button
            size='sm'
            intent='danger'
            disabled={pending}
            {...opens('delete')}
          >
            <TrashIcon weight='bold' className='size-4' aria-hidden />
            Delete
          </Button>
        )}
      </div>
      {error && (
        <p role='alert' className='text-sm text-subtle intent-danger'>
          {error}
        </p>
      )}
      {kind === 'save-as' && onSaveAs && (
        <RecordsViewName
          {...shared}
          kind='save-as'
          initialName=''
          onSubmit={(name) => leaving(onSaveAs(asNewView(view, name)))}
        />
      )}
      {kind === 'rename' && onRename && of && (
        <RecordsViewName
          {...shared}
          kind='rename'
          initialName={of.name ?? ''}
          onSubmit={(name) => onRename({ ...of, name })}
        />
      )}
      {kind === 'duplicate' && onDuplicate && of && (
        <RecordsViewName
          {...shared}
          kind='duplicate'
          initialName={`${viewName(of)} copy`}
          onSubmit={(name) => leaving(onDuplicate(asNewView(of, name)))}
        />
      )}
      {kind === 'delete' && onDelete && of && (
        <RecordsViewDelete
          {...shared}
          name={viewName(of)}
          onConfirm={() => leaving(onDelete(of))}
        />
      )}
    </section>
  )
}
RecordsViewManage.displayName = 'RecordsViewManage'
