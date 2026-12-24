'use client'

import { useRef, useState } from 'react'

import { SlidersHorizontalIcon } from '@phosphor-icons/react'

import { PickerDrawerHeader } from '../../pickers/PickerShell'
import { IconButton } from '../Button'
import { Drawer } from '../Drawer'
import { Tooltip } from '../Tooltip'
import {
  RecordsViewManage,
  type RecordsViewManageProps,
  useManages
} from './RecordsViewManage'
import { useViewSettings } from './RecordsViewSettings'
import { useSurvivor } from './useBulkActions'

/** The handlers add a Manage section for the saved view that's open. `onSaveAs` shows there with no `baseline`. */
export type RecordsViewProps = RecordsViewManageProps & {
  /** Names the button, its tooltip and the drawer. @default 'View' */
  label?: string
  className?: string
}

/**
 * An icon button, named View, that opens the view's settings in a bottom
 * drawer at every size: the layout, the sort, and the shown layout's own
 * settings, such as the table's columns. Handlers add a section to manage
 * the saved view. Renders nothing when there is nothing to set or manage.
 */
export function RecordsView({
  label = 'View',
  className,
  ...handlers
}: RecordsViewProps) {
  const { preloadNow, settings } = useViewSettings()
  const manages = useManages(handlers)
  const [open, setOpen] = useState(false)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const survivor = useSurvivor('view')
  if (!settings && !manages) return null
  return (
    <Drawer open={open} onOpenChange={setOpen}>
      <Tooltip>
        <Tooltip.Trigger
          render={
            <Drawer.Trigger
              render={
                <IconButton
                  ref={triggerRef}
                  {...survivor}
                  data-slot='records-view'
                  aria-label={label}
                  emphasis='normal'
                  className={className}
                  onPointerEnter={preloadNow}
                  onFocus={preloadNow}
                >
                  <SlidersHorizontalIcon
                    weight='bold'
                    className='size-4'
                    aria-hidden
                  />
                </IconButton>
              }
            />
          }
        />
        <Tooltip.Content>{label}</Tooltip.Content>
      </Tooltip>
      <Drawer.Content>
        <PickerDrawerHeader labelSource={undefined} action={label} />
        {/* With no footer, the body clears the home indicator. */}
        <Drawer.Body className='pb-[max(--spacing(6),env(safe-area-inset-bottom))]'>
          <div className='grid gap-6'>
            {settings}
            {manages && (
              <RecordsViewManage
                {...handlers}
                leaveRef={triggerRef}
                onLeave={() => setOpen(false)}
              />
            )}
          </div>
        </Drawer.Body>
      </Drawer.Content>
    </Drawer>
  )
}
RecordsView.displayName = 'Records.View'
