'use client'

import { useEffect, useRef, useState } from 'react'

import {
  ArrowCounterClockwiseIcon,
  CaretDownIcon,
  CopyIcon,
  FloppyDiskIcon,
  PencilSimpleIcon,
  TrashIcon
} from '@phosphor-icons/react'

import { cn } from '@oztix/roadie-core/utils'

import { isDev } from '../../utils/isDev'
import { Button } from '../Button'
import { Menu } from '../Menu'
import { Tooltip } from '../Tooltip'
import { attempt } from './RecordsConfirm'
import {
  RecordsViewDelete,
  RecordsViewName,
  type ViewDialog
} from './RecordsViewDialogs'
import { useRecordsData } from './context'
import { type RecordsViewHandlers, asNewView, viewName } from './viewHandlers'

export type RecordsViewActionsProps = Pick<
  RecordsViewHandlers,
  'onSave' | 'onSaveAs' | 'onRename' | 'onDelete'
> & {
  className?: string
}

let warned = false

/**
 * The open view's name, marked when it has changed, with a menu to save,
 * save as, rename, reset or delete it. The app keeps the views: each action
 * calls its handler, and Reset goes back to the records' `baseline`. Renders
 * nothing with no baseline and no `onSaveAs`.
 * @deprecated Use `Records.ViewChanges` to save or reset, and `Records.View` to manage the view.
 */
export function RecordsViewActions({
  onSave,
  onSaveAs,
  onRename,
  onDelete,
  className
}: RecordsViewActionsProps) {
  useEffect(() => {
    if (warned || !isDev()) return
    warned = true
    console.warn(
      'Records.ViewActions is deprecated and will be removed in a major release. Use Records.ViewChanges to save or reset a view, and the handlers on Records.View to manage it.'
    )
  }, [])
  const records = useRecordsData()
  const triggerRef = useRef<HTMLButtonElement>(null)
  const [dialog, setDialog] = useState<ViewDialog | null>(null)
  const [saving, setSaving] = useState(false)
  const { baseline, modified, view } = records

  const save = onSave && baseline && modified
  const reset = baseline && modified
  const rename = onRename && baseline
  const remove = onDelete && baseline
  if (!baseline && !onSaveAs) return null
  // Kept while there's nothing to offer, so Reset or a save doesn't drop focus.
  const offers = Boolean(save || reset || onSaveAs || rename || remove)

  const name = baseline ? viewName(baseline) : 'Unsaved view'
  const runSave = async () => {
    if (!onSave || !baseline) return
    setSaving(true)
    await attempt(
      () => onSave({ ...view, id: baseline.id, name: baseline.name }),
      { done: () => setSaving(false) }
    )
  }

  return (
    <>
      <Menu>
        <Tooltip>
          <Tooltip.Trigger
            render={
              <Menu.Trigger
                render={
                  <Button
                    ref={triggerRef}
                    emphasis='normal'
                    aria-label={`View: ${name}${modified ? ', unsaved changes' : ''}`}
                    aria-busy={saving || undefined}
                    disabled={saving || !offers}
                    focusableWhenDisabled
                    data-slot='records-view-actions'
                    className={cn('max-w-64 shrink-0', className)}
                  >
                    <span className='truncate'>{name}</span>
                    {modified && (
                      <span
                        data-slot='records-view-modified'
                        aria-hidden
                        className='size-2 shrink-0 rounded-full bg-strong forced-color-adjust-none intent-accent forced-colors:bg-[Highlight]'
                      />
                    )}
                    <CaretDownIcon
                      weight='bold'
                      className='size-4'
                      aria-hidden
                    />
                  </Button>
                }
              />
            }
          />
          <Tooltip.Content>
            {modified ? `${name}, unsaved changes` : name}
          </Tooltip.Content>
        </Tooltip>
        {offers && (
          <Menu.Content>
            {reset && (
              <>
                <Menu.Group>
                  <Menu.GroupLabel>Unsaved changes</Menu.GroupLabel>
                  {save && (
                    <Menu.Item
                      icon={<FloppyDiskIcon weight='bold' />}
                      onClick={() => void runSave()}
                    >
                      Save view
                    </Menu.Item>
                  )}
                  <Menu.Item
                    icon={<ArrowCounterClockwiseIcon weight='bold' />}
                    onClick={records.resetView}
                  >
                    Reset view
                  </Menu.Item>
                </Menu.Group>
                {(onSaveAs || rename || remove) && <Menu.Separator />}
              </>
            )}
            {onSaveAs && (
              <Menu.Item
                icon={<CopyIcon weight='bold' />}
                onClick={() => setDialog('save-as')}
              >
                Save as new view
              </Menu.Item>
            )}
            {rename && (
              <Menu.Item
                icon={<PencilSimpleIcon weight='bold' />}
                onClick={() => setDialog('rename')}
              >
                Rename view
              </Menu.Item>
            )}
            {remove && (
              <Menu.Item
                icon={<TrashIcon weight='bold' />}
                intent='danger'
                onClick={() => setDialog('delete')}
              >
                Delete view
              </Menu.Item>
            )}
          </Menu.Content>
        )}
      </Menu>
      {dialog === 'save-as' && onSaveAs && (
        <RecordsViewName
          kind='save-as'
          initialName=''
          finalFocus={triggerRef}
          onClose={() => setDialog(null)}
          onSubmit={(name) => onSaveAs(asNewView(view, name))}
        />
      )}
      {dialog === 'rename' && onRename && baseline && (
        <RecordsViewName
          kind='rename'
          initialName={baseline.name ?? ''}
          finalFocus={triggerRef}
          onClose={() => setDialog(null)}
          onSubmit={(name) => onRename({ ...baseline, name })}
        />
      )}
      {dialog === 'delete' && onDelete && baseline && (
        <RecordsViewDelete
          name={name}
          finalFocus={triggerRef}
          onClose={() => setDialog(null)}
          onConfirm={() => onDelete(baseline)}
        />
      )}
    </>
  )
}
RecordsViewActions.displayName = 'Records.ViewActions'
