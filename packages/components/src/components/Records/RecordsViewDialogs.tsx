'use client'

import {
  type FormEvent,
  type ReactNode,
  type RefObject,
  useId,
  useRef,
  useState
} from 'react'

import { XIcon } from '@phosphor-icons/react'

import { usePickerSurface } from '../../pickers/PickerShell'
import { Button, IconButton } from '../Button'
import { Dialog } from '../Dialog'
import { Drawer } from '../Drawer'
import { Field } from '../Field'
import { attempt } from './RecordsConfirm'

/** Where focus goes as a dialog closes: a ref, or a function read then. */
type FinalFocus = RefObject<HTMLElement | null> | (() => HTMLElement | null)

export type ViewDialog = 'save-as' | 'rename' | 'duplicate' | 'delete'

const COPY = {
  'save-as': {
    title: 'Save as new view',
    submit: 'Save',
    failed: 'The view wasn’t saved. Try again.'
  },
  rename: {
    title: 'Rename view',
    submit: 'Rename',
    failed: 'The view wasn’t renamed. Try again.'
  },
  duplicate: {
    title: 'Duplicate view',
    submit: 'Duplicate',
    failed: 'The view wasn’t duplicated. Try again.'
  },
  delete: {
    title: '',
    submit: 'Delete view',
    failed: 'The view wasn’t deleted. Try again.'
  }
} satisfies Record<
  ViewDialog,
  { title: string; submit: string; failed: string }
>

// An app rejects with a message people can read, such as a name already taken.
const messageOf = (error: unknown, fallback: string) =>
  error instanceof Error && error.message ? error.message : fallback

/** Runs a handler one at a time, holding its message if it fails. */
export function useRun(failed: string, onDone?: () => void) {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const running = useRef(false)
  const run = async (action: () => void | Promise<unknown>) => {
    if (running.current) return
    running.current = true
    setPending(true)
    setError(null)
    await attempt(action, {
      next: onDone,
      // Shown in the dialog, which is where the person is looking.
      failed: (caught) => setError(messageOf(caught, failed)),
      done: () => {
        running.current = false
        setPending(false)
      }
    })
  }
  return { pending, error, setError, run }
}

type SurfaceProps = {
  /** A handler is running, so the surface can't close under it. */
  pending: boolean
  /** Below 48rem, a bottom drawer. A confirmation stays a dialog, as the bulk actions' does. */
  drawer?: boolean
  role?: 'alertdialog'
  intent?: 'danger'
  title: string
  description?: ReactNode
  body?: ReactNode
  actions: ReactNode
  initialFocus?: () => HTMLElement | null
  finalFocus: FinalFocus
  onClose: () => void
}

/** A dialog, or a bottom drawer on a phone where the keyboard takes the lower half. */
function ViewSurface({
  pending,
  drawer = true,
  role,
  intent,
  title,
  description,
  body,
  actions,
  initialFocus,
  finalFocus,
  onClose
}: SurfaceProps) {
  const surface = usePickerSurface(true)
  const onOpenChange = (open: boolean) => {
    if (!open && !pending) onClose()
  }
  const focus = initialFocus && (() => initialFocus() ?? true)
  if (drawer && surface === 'drawer')
    return (
      <Drawer open onOpenChange={onOpenChange}>
        <Drawer.Content
          // An undefined role would replace the popup's own 'dialog'.
          {...(role && { role })}
          intent={intent}
          initialFocus={focus}
          finalFocus={finalFocus}
        >
          <Drawer.Header>
            <Drawer.Close
              render={
                <IconButton
                  aria-label='Close'
                  emphasis='normal'
                  disabled={pending}
                >
                  <XIcon weight='bold' className='size-5' />
                </IconButton>
              }
            />
            <Drawer.Title>{title}</Drawer.Title>
            {description && (
              <Drawer.Description>{description}</Drawer.Description>
            )}
          </Drawer.Header>
          {body && <Drawer.Body>{body}</Drawer.Body>}
          <Drawer.Footer className='grid grid-cols-2 *:w-full'>
            {actions}
          </Drawer.Footer>
        </Drawer.Content>
      </Drawer>
    )
  return (
    <Dialog role={role} open onOpenChange={onOpenChange}>
      <Dialog.Content
        intent={intent}
        size='sm'
        initialFocus={focus}
        finalFocus={finalFocus}
      >
        <Dialog.Header>
          <Dialog.Title>{title}</Dialog.Title>
          {description && (
            <Dialog.Description>{description}</Dialog.Description>
          )}
        </Dialog.Header>
        {body}
        <Dialog.Footer>{actions}</Dialog.Footer>
      </Dialog.Content>
    </Dialog>
  )
}

export type RecordsViewNameProps = {
  kind: Exclude<ViewDialog, 'delete'>
  initialName: string
  finalFocus: FinalFocus
  onClose: () => void
  onSubmit: (name: string) => void | Promise<unknown>
}

/** Asks for a view's name, to save, rename or duplicate it. */
export function RecordsViewName({
  kind,
  initialName,
  finalFocus,
  onClose,
  onSubmit
}: RecordsViewNameProps) {
  const copy = COPY[kind]
  const formId = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const [name, setName] = useState(initialName)
  const [empty, setEmpty] = useState(false)
  const { pending, error, setError, run } = useRun(copy.failed, onClose)

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const trimmed = name.trim()
    setEmpty(trimmed === '')
    if (trimmed === '') return
    void run(() => onSubmit(trimmed))
  }
  const message = empty ? 'Enter a name' : error

  return (
    <ViewSurface
      pending={pending}
      title={copy.title}
      finalFocus={finalFocus}
      onClose={onClose}
      initialFocus={() => {
        // A rename starts from the whole name selected, ready to retype.
        inputRef.current?.select()
        return inputRef.current
      }}
      body={
        <form id={formId} noValidate onSubmit={submit}>
          <Field invalid={message !== null} required>
            <Field.Label showIndicator>Name</Field.Label>
            <Field.Input
              ref={inputRef}
              value={name}
              autoComplete='off'
              onChange={(event) => {
                setName(event.target.value)
                setEmpty(false)
                setError(null)
              }}
            />
            <Field.ErrorText>{message}</Field.ErrorText>
          </Field>
        </form>
      }
      actions={
        <>
          <Button disabled={pending} onClick={onClose}>
            Cancel
          </Button>
          <Button
            type='submit'
            form={formId}
            emphasis='strong'
            pending={pending}
          >
            {copy.submit}
          </Button>
        </>
      }
    />
  )
}

export type RecordsViewDeleteProps = {
  name: string
  finalFocus: FinalFocus
  onClose: () => void
  onConfirm: () => void | Promise<unknown>
}

export function RecordsViewDelete({
  name,
  finalFocus,
  onClose,
  onConfirm
}: RecordsViewDeleteProps) {
  const copy = COPY.delete
  const { pending, error, run } = useRun(copy.failed, onClose)
  return (
    <ViewSurface
      pending={pending}
      drawer={false}
      role='alertdialog'
      intent='danger'
      title={`Delete ${name}?`}
      description='The records stay. Only the saved view goes.'
      finalFocus={finalFocus}
      onClose={onClose}
      body={
        error && (
          <p role='alert' className='text-sm text-subtle intent-danger'>
            {error}
          </p>
        )
      }
      actions={
        <>
          <Button disabled={pending} onClick={onClose}>
            Cancel
          </Button>
          <Button
            intent='danger'
            emphasis='strong'
            pending={pending}
            onClick={() => void run(onConfirm)}
          >
            {copy.submit}
          </Button>
        </>
      }
    />
  )
}
