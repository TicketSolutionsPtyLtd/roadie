'use client'

import { Button } from '../Button'
import { Dialog } from '../Dialog'
import { formatCount } from './count'
import type { RecordName, RecordsBulkAction } from './types'

type Confirmable = Pick<RecordsBulkAction, 'label' | 'intent' | 'confirm'>

export const needsConfirm = ({ intent, confirm }: Confirmable) =>
  (intent === 'danger' && confirm !== false) || typeof confirm === 'object'

// onClick discards an action's promise, so a rejection can't reach a caller's
// own catch. reportError surfaces it instead of swallowing it.
export const reportActionError = (error: unknown) =>
  // Older browsers and jsdom before 31 have no reportError.
  (window.reportError ?? console.error)(error)

// Out here, as the React Compiler skips a component or hook that holds a `finally`.
export async function attempt(
  work: () => unknown,
  {
    next,
    failed = reportActionError,
    done
  }: {
    next?: () => void
    failed?: (error: unknown) => void
    done: () => void
  }
) {
  try {
    await work()
    next?.()
  } catch (error) {
    failed(error)
  } finally {
    done()
  }
}

export type RecordsConfirmProps = {
  action: Confirmable
  /** The records the action acts on, for the default title. */
  count: number
  /** False for a count the server stopped at, which reads with a +. */
  exact?: boolean
  /** Selected records a search hides, which the action acts on too. */
  hidden?: number
  recordName: RecordName
  onCancel: () => void
  onConfirm: () => void
}

export function RecordsConfirm({
  action,
  count,
  exact,
  hidden = 0,
  recordName,
  onCancel,
  onConfirm
}: RecordsConfirmProps) {
  const overrides = action.confirm || {}
  const noun = count === 1 ? recordName.one : recordName.other
  return (
    <Dialog
      role='alertdialog'
      open
      onOpenChange={(open) => !open && onCancel()}
    >
      <Dialog.Content intent={action.intent} size='sm'>
        <Dialog.Header>
          <Dialog.Title>
            {overrides.title ??
              `${action.label} ${formatCount(count, exact)} ${noun}?`}
          </Dialog.Title>
          {(overrides.description || hidden > 0) && (
            <Dialog.Description>
              {[
                overrides.description,
                // Kept selected out of sight, so the count isn't a surprise.
                hidden > 0 &&
                  `Includes ${formatCount(hidden, true)} hidden by your search.`
              ]
                .filter(Boolean)
                .join(' ')}
            </Dialog.Description>
          )}
        </Dialog.Header>
        <Dialog.Footer>
          <Dialog.Close render={<Button>Cancel</Button>} />
          <Button intent={action.intent} emphasis='strong' onClick={onConfirm}>
            {overrides.confirmLabel ?? action.label}
          </Button>
        </Dialog.Footer>
      </Dialog.Content>
    </Dialog>
  )
}
RecordsConfirm.displayName = 'RecordsConfirm'
