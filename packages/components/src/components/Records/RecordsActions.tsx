'use client'

import { type RefObject, useRef, useState } from 'react'

import { CheckSquareIcon, DotsThreeIcon } from '@phosphor-icons/react'

import { cn } from '@oztix/roadie-core/utils'

import { Button, IconButton } from '../Button'
import { Menu } from '../Menu'
import { Tooltip } from '../Tooltip'
import { RecordsConfirm, attempt, needsConfirm } from './RecordsConfirm'
import { isSelecting, useRecordsData, useRecordsStable } from './context'
import { matchingRequest } from './query'
import type { RecordsAction } from './types'
import { useSurvivor } from './useBulkActions'

const MORE = 'More actions'
// Under 40rem of the nearest container, such as the toolbar, every action is in the menu.
const NARROW_HIDDEN = '@max-[40rem]:hidden'
// Shown only under 40rem, so with no container around it, it stays hidden.
const NARROW_ONLY = 'hidden @max-[40rem]:inline-flex'

/** An action started, and whether from the menu, which then shows it busy. */
type Started = { index: number; menu: boolean }

export type RecordsActionsProps<Row extends object = object> = {
  /** Act on everything the search and filters match. The first is a button and the rest a More actions menu; in a container under 40rem, such as `Records.Header`, all are in the menu. */
  actions: readonly RecordsAction<Row>[]
  className?: string
}

/** Actions on every matching record, with nothing selected, such as an export. */
export function RecordsActions<Row extends object>(
  props: RecordsActionsProps<Row>
) {
  return <RecordsActionsMenu {...props} />
}
RecordsActions.displayName = 'Records.Actions'

/** `Records.Actions`, with Select in its menu in the standard header. */
export function RecordsActionsMenu<Row extends object>({
  actions,
  select,
  className
}: RecordsActionsProps<Row> & {
  select?: {
    /** Select mode applies only under 40rem, so its item does too. */
    narrow: boolean
    /** Where focus goes once Select mode starts, in place of the menu's button. */
    focusRef: RefObject<HTMLElement | null>
  }
}) {
  const records = useRecordsData()
  const { latestRecords } = useRecordsStable()
  const inlineRef = useRef<HTMLButtonElement>(null)
  const survivor = useSurvivor('selection')
  // Whether the menu holds the first action too, read as it opens, since CSS hides the button.
  const [folded, setFolded] = useState(false)
  // Select was picked, so the closing menu hands focus on rather than back to its button.
  const [picked, setPicked] = useState(false)
  // Whether Select mode is on as the menu opens, read then so a tick renders nothing here.
  const [selecting, setSelecting] = useState(false)
  // An index, as a new actions array each render holds new objects.
  const [running, setRunning] = useState<Started | null>(null)
  const [confirming, setConfirming] = useState<Started | null>(null)

  // Its count has gone, and it must not come back asking about another search's.
  if (records.idle && confirming) setConfirming(null)

  const run = async (started: Started) => {
    const action = actions[started.index]
    if (!action || latestRecords.current.idle) return
    setRunning(started)
    // The latest records, so a confirm that rendered earlier acts on what shows now.
    const current = latestRecords.current
    await attempt(
      () =>
        // The consumer's Row narrows the shared instance, as Records.Root's does.
        action.onAction({
          query: current.scopedQuery,
          request: matchingRequest(current.request),
          timeZone: current.timeZone,
          now: current.now,
          records: current as unknown as Parameters<
            typeof action.onAction
          >[0]['records']
        }),
      { done: () => setRunning(null) }
    )
  }
  const start = (started: Started) =>
    needsConfirm(actions[started.index]!)
      ? setConfirming(started)
      : void run(started)

  const inline = actions[0]
  const first = folded ? 0 : 1
  const menu = actions.slice(first)
  // A lone action needs the menu only once its button folds, or for a Select that applies at any width.
  const menuFolds = actions.length <= 1 && (!select || select.narrow)
  // A narrow-only Select leaves with the fold, or with this menu's button.
  const offersSelect =
    select && !selecting && (!select.narrow || folded || !inline)
  const confirmed = confirming === null ? undefined : actions[confirming.index]
  // Focusable while busy, so focus stays on the control that started it.
  // They act on every match, and a list waiting for a search has none.
  const busy = {
    disabled: running !== null || records.idle,
    focusableWhenDisabled: true
  }

  return (
    (actions.length > 0 || select) && (
      <div
        data-slot='records-actions'
        className={cn('flex shrink-0 items-center gap-2', className)}
      >
        {inline && (
          <Button
            {...busy}
            ref={inlineRef}
            emphasis='normal'
            intent={inline.intent}
            aria-busy={(running?.index === 0 && !running.menu) || undefined}
            onClick={() => start({ index: 0, menu: false })}
            className={NARROW_HIDDEN}
          >
            {inline.icon}
            {inline.label}
          </Button>
        )}
        <Menu
          onOpenChange={(open) => {
            const button = inlineRef.current
            if (open) {
              setPicked(false)
              setSelecting(isSelecting(latestRecords.current, true))
            }
            if (open && button)
              setFolded(getComputedStyle(button).display === 'none')
          }}
        >
          <Tooltip>
            <Tooltip.Trigger
              render={
                <Menu.Trigger
                  render={
                    <IconButton
                      {...busy}
                      // A wide table's focus goes to its own Select page instead.
                      {...(select && !select.narrow && survivor)}
                      aria-label={MORE}
                      emphasis='subtler'
                      aria-busy={running?.menu || undefined}
                      data-slot='records-actions-menu'
                      className={menuFolds ? NARROW_ONLY : undefined}
                    >
                      <DotsThreeIcon
                        weight='bold'
                        className='size-4'
                        aria-hidden
                      />
                    </IconButton>
                  }
                />
              }
            />
            <Tooltip.Content>{MORE}</Tooltip.Content>
          </Tooltip>
          <Menu.Content finalFocus={picked ? select?.focusRef : undefined}>
            {offersSelect && (
              <>
                <Menu.Item
                  icon={<CheckSquareIcon weight='bold' />}
                  onClick={() => {
                    setPicked(true)
                    latestRecords.current.setSelecting(true)
                  }}
                >
                  Select
                </Menu.Item>
                {menu.length > 0 && <Menu.Separator />}
              </>
            )}
            {menu.map((action, offset) => (
              <Menu.Item
                key={`${action.label}-${first + offset}`}
                icon={action.icon}
                intent={action.intent}
                onClick={() => start({ index: first + offset, menu: true })}
              >
                {action.label}
              </Menu.Item>
            ))}
          </Menu.Content>
        </Menu>
        {confirming !== null && confirmed && (
          <RecordsConfirm
            action={confirmed}
            count={records.resultCount}
            exact={records.resultCountExact}
            recordName={records.recordName}
            onCancel={() => setConfirming(null)}
            onConfirm={() => {
              setConfirming(null)
              void run(confirming)
            }}
          />
        )}
      </div>
    )
  )
}
RecordsActionsMenu.displayName = 'RecordsActionsMenu'
