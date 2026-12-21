'use client'

import { type ReactNode, useEffect, useRef, useState } from 'react'

import { CaretLeftIcon } from '@phosphor-icons/react'
import { NodeSelection } from '@tiptap/pm/state'
import { type Editor as TiptapEditor, useEditorState } from '@tiptap/react'

import { Button, IconButton } from '@oztix/roadie-components/button'
import { Drawer } from '@oztix/roadie-components/drawer'

import type { EditorSetting } from '../extensions'
import { SettingField, type UploadSettingImage } from './EditorSettingFields'
import { itemElement } from './blockClick'
import { focusEditor } from './focusEditor'
import { makeRoomBeside, useRoomBeside } from './roomBeside'
import { type SettingsView, SettingsViewContext } from './settingsView'
import { useOnPhone } from './toolbarMode'
import { type LiveEdit, setSelectedAttrs, useLiveEdit } from './useLiveEdit'

type Attrs = Record<string, unknown>

/** A setting the editor draws itself, such as an email section's rule. */
export type EditorOwnSetting = {
  name: string
  type: 'own'
  render: (attrs: Attrs, set: (attrs: Attrs) => void) => ReactNode
}

/** What a block's Settings drawer edits, and its name for the heading. */
export type BlockSettings = {
  label: string
  settings: readonly (EditorSetting | EditorOwnSetting)[]
}

const shownWith =
  (attrs: Attrs) => (setting: EditorSetting | EditorOwnSetting) =>
    setting.type === 'own' || (setting.available?.(attrs) ?? true)

type SettingsFormProps = BlockSettings & {
  /** The block's attrs, which Undo can change while it's open. */
  attrs: Attrs
  live: LiveEdit
  onDone: () => void
  focusPath?: string
  onEditItem?: (path: string, editing: boolean) => void
  uploadImage?: UploadSettingImage
}

function SettingsForm({
  settings,
  attrs,
  live,
  onDone,
  focusPath,
  onEditItem,
  uploadImage
}: SettingsFormProps) {
  const set = (change: Attrs, ownStep = false) => {
    if (ownStep) live.step(setSelectedAttrs(change))
    else live.apply(setSelectedAttrs(change))
  }
  return (
    <div className='grid content-start gap-4'>
      {settings.filter(shownWith(attrs)).map((setting) =>
        setting.type === 'own' ? (
          <div key={setting.name} className='grid'>
            {setting.render(attrs, set)}
          </div>
        ) : (
          <SettingField
            key={setting.name}
            setting={setting}
            value={attrs[setting.name]}
            onValueChange={(value, ownStep) =>
              set({ [setting.name]: value }, ownStep)
            }
            onDone={onDone}
            path={setting.name}
            focusPath={focusPath}
            onEditItem={onEditItem}
            uploadImage={uploadImage}
          />
        )
      )}
    </div>
  )
}

const EDGE = 16

/** Whether an element shows whole between the top of the screen and the sheet. */
function aboveSheet(element: Element, sheet: Element) {
  const { top, bottom } = element.getBoundingClientRect()
  return top >= EDGE && bottom <= sheet.getBoundingClientRect().top
}

function scrollToTop(scroller: Element, element: Element) {
  scroller.scrollTop +=
    element.getBoundingClientRect().top - scroller.getBoundingClientRect().top
}

/**
 * Brings an element a fifth of the screen down, clear of a sticky bar above
 * it and of the sheet below, moving only if it isn't there already. Each
 * scroller from it out takes what it can of the move, as one may be at its
 * end.
 */
function scrollNearTop(element: Element) {
  const document = element.ownerDocument
  const view = document.defaultView ?? window
  const target = view.innerHeight * 0.2
  let left = element.getBoundingClientRect().top - target
  // Below the sheet's top is out of sight; above the target is fine, short of
  // the edge, where the block sheet's scroll leaves it.
  if (left < 0 && element.getBoundingClientRect().top >= EDGE) return
  const scrollers: Element[] = []
  for (let at = element.parentElement; at; at = at.parentElement) {
    const { overflowY } = view.getComputedStyle(at)
    if (overflowY === 'auto' || overflowY === 'scroll') scrollers.push(at)
  }
  if (document.scrollingElement) scrollers.push(document.scrollingElement)
  for (const scroller of scrollers) {
    if (Math.abs(left) < 1) return
    const before = scroller.scrollTop
    // Instant, as a page's smooth scrolling would leave scrollTop mid-move.
    scroller.scrollTo({ top: before + left, behavior: 'instant' })
    left -= scroller.scrollTop - before
  }
}

// Clear of the drawer, so a block's ring never touches its edge.
const DRAWER_GAP = 16

const editorRoot = (editor: TiptapEditor) =>
  editor.view.dom.closest<HTMLElement>('[data-slot=editor]')

/** Pads the editor's end by the sheet's height, so its last block can rise above it. */
function makeRoomBelow(editor: TiptapEditor, sheet: HTMLElement | null) {
  const root = editorRoot(editor)
  if (root && sheet) root.style.paddingBottom = `${sheet.offsetHeight}px`
}

const selectedNode = ({ editor }: { editor: TiptapEditor | null }) => {
  const selection = editor?.state.selection
  return selection instanceof NodeSelection ? selection : null
}

type EditorBlockSettingsProps = {
  editor: TiptapEditor | null
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Each block's settings, by node name. */
  blocks: Readonly<Record<string, BlockSettings>>
  /** The setting to open the way to and focus, such as the text clicked. */
  focusSetting?: string
  /** What was clicked or tapped, to keep in view. */
  focusElement?: Element | null
  /**
   * Opened from the keyboard on the selected block, so closing leaves it
   * selected; otherwise the caret goes back where it was.
   */
  keepSelected?: boolean
  /** The list item being edited, by its path, such as `cards.2`. */
  editingItem?: string | null
  onEditingItemChange?: (path: string | null) => void
  uploadImage?: UploadSettingImage
}

/**
 * The selected block's settings, from the side on a desktop and the bottom on
 * a phone. Each change shows as it's made, every close keeps them, and Undo
 * takes the visit back in one step.
 */
export function EditorBlockSettings({
  editor,
  open,
  onOpenChange,
  blocks,
  focusSetting,
  focusElement,
  keepSelected = false,
  editingItem = null,
  onEditingItemChange,
  uploadImage
}: EditorBlockSettingsProps) {
  const phone = useOnPhone()
  const live = useLiveEdit(editor, open, onOpenChange, {
    keepSelected: keepSelected && !phone
  })
  const bodyRef = useRef<HTMLDivElement>(null)
  const selection = useEditorState({ editor, selector: selectedNode })
  const block = selection && blocks[selection.node.type.name]
  const from = open && block ? selection.from : null
  // In view beside the drawer, so its changes show as they're made.
  useEffect(() => {
    if (from === null || !editor) return
    const dom = editor.view.nodeDOM(from)
    if (!(dom instanceof HTMLElement)) return
    if (!phone) {
      // A frame on, once the room made beside the drawer has reflowed the
      // page, and only if it's out of view.
      const frame = requestAnimationFrame(() =>
        dom.scrollIntoView({ block: 'nearest' })
      )
      return () => cancelAnimationFrame(frame)
    }
    // Never through the block's own style: ProseMirror reads a change there
    // as an edit and drops the selection, closing the drawer.
    scrollNearTop(
      focusElement && dom.contains(focusElement) ? focusElement : dom
    )
  }, [editor, from, phone, focusElement])
  const beside = useRoomBeside() && !phone
  // The block the room below the sheet was last made for.
  const roomRef = useRef<number | null>(null)
  const unmakeRoomRef = useRef<(() => void) | null>(null)
  // Narrowed while open, it covers the page as it would have opened there.
  // Widened again, the popup's next ref makes the room anew.
  useEffect(() => {
    if (beside) return
    unmakeRoomRef.current?.()
    unmakeRoomRef.current = null
  }, [beside])
  useEffect(() => {
    if (!open || !editor) return
    return () => {
      roomRef.current = null
      unmakeRoomRef.current?.()
      unmakeRoomRef.current = null
      const root = editorRoot(editor)
      if (root) root.style.paddingBottom = ''
    }
  }, [editor, open])
  // A phone's sheet starts at the item tapped, scrolled to rather than
  // focused, so the keyboard stays down.
  useEffect(() => {
    if (!phone || from === null || !focusSetting) return
    const frame = requestAnimationFrame(() => {
      const body = bodyRef.current
      const field = body?.querySelector(
        `[data-setting="${CSS.escape(focusSetting)}"]`
      )
      if (body && field)
        scrollToTop(body, field.closest('[data-item]') ?? field)
    })
    return () => cancelAnimationFrame(frame)
  }, [phone, from, focusSetting])
  const attrs = selection?.node.attrs
  // The item being edited stays above the sheet as it opens, is added, or
  // grows as it's typed in, moving the page only once it's out of sight.
  useEffect(() => {
    if (!phone || from === null || !editingItem || !editor || !block) return
    const [name = '', index] = editingItem.split('.')
    const setting = block.settings.find((each) => each.name === name)
    const items = attrs?.[name]
    if (setting?.type !== 'list' || !Array.isArray(items)) return
    const frame = requestAnimationFrame(() => {
      const dom = editor.view.nodeDOM(from)
      const sheet = bodyRef.current?.closest('[role=dialog]')
      const element =
        dom instanceof Element
          ? itemElement(dom, items, Number(index), setting.itemLabel)
          : null
      if (element && sheet && !aboveSheet(element, sheet)) {
        scrollNearTop(element)
      }
    })
    return () => cancelAnimationFrame(frame)
  }, [phone, from, editingItem, editor, block, attrs])
  // A step a setting opened, such as a list to pick from, for the block it
  // opened on.
  const [step, setStep] = useState<{ from: number; view: SettingsView } | null>(
    null
  )
  // Dropped as it opens again, or moves to another block, so the settings
  // open as themselves rather than on a step left with stale picks. It stays
  // while the drawer closes: dropping it then takes away its focused Back,
  // and the drawer pulls focus back in from the block just clicked.
  const [wasOpen, setWasOpen] = useState(open)
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open && step) setStep(null)
  }
  if (step && open && step.from !== from) setStep(null)
  const view = step && (!open || step.from === from) ? step.view : null
  // A step hides what held focus, so its Back takes it.
  const backRef = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (view) backRef.current?.focus()
  }, [view])
  const showView = (next: SettingsView | null) =>
    setStep(next && from !== null ? { from, view: next } : null)
  const lost = open && !block
  // Its block went, such as with a new value, so it mustn't reopen on the next.
  useEffect(() => {
    if (lost) onOpenChange(false)
  }, [lost, onOpenChange])
  if (!editor || !selection || !block) return null
  const finalFocus = () => {
    focusEditor(editor)
    return false
  }
  const onEditItem = (path: string, editing: boolean) => {
    if (editing) onEditingItemChange?.(path)
    else if (editingItem === path) onEditingItemChange?.(null)
  }
  const content = (
    <>
      <Drawer.Header className='flex items-center justify-between gap-2'>
        {view ? (
          <IconButton
            ref={backRef}
            size='sm'
            emphasis='subtler'
            aria-label='Back'
            onClick={view.onBack}
          >
            <CaretLeftIcon weight='bold' className='size-4' aria-hidden />
          </IconButton>
        ) : null}
        <div className='grid flex-1 gap-0.5'>
          {/* One title, so the drawer keeps its name through a step. */}
          <Drawer.Title>
            {view ? view.title : `${block.label} settings`}
          </Drawer.Title>
          {/* Nothing waits on a save, so it says how to take changes back. */}
          {view ? null : (
            <Drawer.Description className='text-sm text-subtle'>
              Changes apply as you go. Undo puts them back.
            </Drawer.Description>
          )}
        </div>
        <Button
          size='sm'
          emphasis='strong'
          intent='accent'
          onClick={view ? view.onDone : live.done}
        >
          Done
        </Button>
      </Drawer.Header>
      {/* Kept while a step shows, so the settings come back as they were.
          The body's own class lands inside its scroll area, so a wrapper
          hides it, at its width, so what's measured there, such as a
          segmented control's pill, holds. */}
      <div
        className={
          view ? 'invisible absolute inset-x-0 h-0 overflow-hidden' : 'contents'
        }
      >
        <Drawer.Body ref={bodyRef} className='pb-6'>
          <SettingsViewContext value={showView}>
            <SettingsForm
              key={selection.from}
              {...block}
              attrs={selection.node.attrs}
              live={live}
              onDone={live.done}
              focusPath={focusSetting}
              onEditItem={onEditItem}
              uploadImage={uploadImage}
            />
          </SettingsViewContext>
        </Drawer.Body>
      </div>
      {view ? <Drawer.Body className='pb-6'>{view.body}</Drawer.Body> : null}
    </>
  )
  return (
    <Drawer
      open={open}
      onOpenChange={(next, details) => {
        // Escape in a step goes back to the settings, dropping its changes.
        if (!next && view && details.reason === 'escape-key') {
          details.cancel()
          view.onBack()
          return
        }
        live.onOpenChange(next, details)
      }}
      side={phone ? 'bottom' : 'right'}
      // The block shows its changes as they're made, so nothing covers it,
      // and the page stays usable, but Tab stays in the drawer.
      emphasis='subtler'
      modal='trap-focus'
    >
      {phone ? (
        // Under half a phone's height, so the block shows above it.
        <Drawer.Content
          data-editor-popup=''
          // Once it's there to measure, which can be after the effect that
          // scrolls, so the block scrolls up again into the room it makes.
          ref={(sheet: HTMLDivElement | null) => {
            // A new ref each render; the room is made once per block opened,
            // so typing never scrolls the page back.
            if (!sheet || roomRef.current === selection.from) return
            roomRef.current = selection.from
            makeRoomBelow(editor, sheet)
            const block = editor.view.nodeDOM(selection.from)
            const target =
              focusElement &&
              block instanceof Element &&
              block.contains(focusElement)
                ? focusElement
                : block
            if (target instanceof Element) scrollNearTop(target)
          }}
          size='fit'
          className='max-h-[50dvh]'
          onKeyDown={live.onKeyDown}
          // The sheet itself, so the keyboard doesn't cover the block.
          initialFocus={() =>
            bodyRef.current?.closest<HTMLElement>('[role=dialog]')
          }
          finalFocus={finalFocus}
        >
          {content}
        </Drawer.Content>
      ) : (
        // No backdrop, so a click on the page lands there, keeping the edits.
        <Drawer.Portal>
          <Drawer.Viewport className='pointer-events-none'>
            <Drawer.Popup
              data-editor-popup=''
              // Once it's there to measure, before its block scrolls in. The
              // room doesn't depend on the block, so it's made once per visit.
              ref={(popup) => {
                const root = editorRoot(editor)
                if (!popup || !root || !beside || unmakeRoomRef.current) return
                unmakeRoomRef.current = makeRoomBeside(root, popup, {
                  gap: DRAWER_GAP,
                  kept:
                    focusElement ??
                    (editor.view.nodeDOM(selection.from) as Element | null)
                })
              }}
              size='sm'
              className='pointer-events-auto'
              onKeyDown={live.onKeyDown}
              // The first setting, as its title takes none.
              initialFocus={() =>
                bodyRef.current?.querySelector<HTMLElement>(
                  focusSetting
                    ? `[data-setting="${CSS.escape(focusSetting)}"]`
                    : 'input:not([type=hidden]), textarea, button'
                )
              }
              finalFocus={finalFocus}
            >
              {content}
            </Drawer.Popup>
          </Drawer.Viewport>
        </Drawer.Portal>
      )}
    </Drawer>
  )
}
