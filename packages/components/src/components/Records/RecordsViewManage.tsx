'use client'

import { type RefObject, useId, useRef, useState } from 'react'

import {
  CopyIcon,
  FloppyDiskIcon,
  HouseIcon,
  PencilSimpleIcon,
  TrashIcon
} from '@phosphor-icons/react'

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
  const [dialog, setDialog] = useState<ViewDialog | null>(null)
  const [left, setLeft] = useState(false)
  const openedBy = useRef<HTMLElement>(null)
  const { pending, error, setError, run } = useRun(
    'The view wasn’t set as the default. Try again.'
  )
  const open = (kind: ViewDialog) => ({
    onClick: (event: { currentTarget: HTMLElement }) => {
      openedBy.current = event.currentTarget
      setError(null)
      setDialog(kind)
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
          <Button size='sm' {...open('save-as')}>
            <FloppyDiskIcon weight='bold' className='size-4' aria-hidden />
            Save as new
          </Button>
        )}
        {baseline && onRename && (
          <Button size='sm' disabled={pending} {...open('rename')}>
            <PencilSimpleIcon weight='bold' className='size-4' aria-hidden />
            Rename
          </Button>
        )}
        {baseline && onDuplicate && (
          <Button size='sm' disabled={pending} {...open('duplicate')}>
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
            {...open('delete')}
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
      {dialog === 'save-as' && onSaveAs && (
        <RecordsViewName
          {...shared}
          kind='save-as'
          initialName=''
          onSubmit={(name) => leaving(onSaveAs(asNewView(view, name)))}
        />
      )}
      {dialog === 'rename' && onRename && baseline && (
        <RecordsViewName
          {...shared}
          kind='rename'
          initialName={baseline.name ?? ''}
          onSubmit={(name) => onRename({ ...baseline, name })}
        />
      )}
      {dialog === 'duplicate' && onDuplicate && baseline && (
        <RecordsViewName
          {...shared}
          kind='duplicate'
          initialName={`${viewName(baseline)} copy`}
          onSubmit={(name) => leaving(onDuplicate(asNewView(baseline, name)))}
        />
      )}
      {dialog === 'delete' && onDelete && baseline && (
        <RecordsViewDelete
          {...shared}
          name={viewName(baseline)}
          onConfirm={() => leaving(onDelete(baseline))}
        />
      )}
    </section>
  )
}
RecordsViewManage.displayName = 'RecordsViewManage'
