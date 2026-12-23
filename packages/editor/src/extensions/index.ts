'use client'

import {
  type ComponentType,
  type ReactNode,
  createElement,
  use,
  useCallback,
  useEffect,
  useSyncExternalStore
} from 'react'

import type { Icon } from '@phosphor-icons/react'
import { type Editor, Node } from '@tiptap/core'
import { type ReactNodeViewProps, ReactNodeViewRenderer } from '@tiptap/react'

import type { ListLayoutConfig } from '@oztix/roadie-components/record-list'
import type { RecordName, RecordsField } from '@oztix/roadie-components/records'

import { EditorContext } from '../Editor/EditorContext'

// Roadie's own Tiptap, so an app's blocks never install or drift from it.
/**
 * @experimental Tiptap's own, so it may change in a minor release. Prefer
 * `EditorSection`.
 */
export { mergeAttributes } from '@tiptap/core'
/**
 * @experimental Tiptap's own, so it may change in a minor release. Prefer
 * `EditorSection`.
 */
export { Node }
/**
 * @experimental Tiptap's own, so it may change in a minor release. Prefer
 * `EditorSection`.
 */
export { NodeViewWrapper } from '@tiptap/react'

/**
 * What an app block's React view gets: its node, `updateAttributes`,
 * `selected`, and `editable`.
 * @experimental It exposes Tiptap's types, so it may change in a minor
 * release. Prefer `EditorSection`.
 */
export type EditorNodeViewProps = ReactNodeViewProps & {
  /** False in a read-only or disabled editor, which ignores the view's edits. */
  editable: boolean
}

const MAC =
  typeof navigator !== 'undefined' &&
  /Mac|iP(hone|[oa]d)/.test(navigator.platform)

function historyKey(event: KeyboardEvent): 'undo' | 'redo' | null {
  const inField =
    event.target instanceof Element &&
    event.target.closest('input, textarea') !== null
  const mod = MAC ? event.metaKey : event.ctrlKey
  if (!inField || !mod || event.altKey) return null
  const key = event.key.toLowerCase()
  if (key === 'z') return event.shiftKey ? 'redo' : 'undo'
  return key === 'y' && !MAC ? 'redo' : null
}

// One listener on the editor, as a view's own element isn't in place yet
// while a newly inserted block first renders.
const listening = new WeakSet<Editor>()

function listenForHistoryKeys(editor: Editor) {
  if (listening.has(editor)) return
  listening.add(editor)
  // A controlled field loses the browser's own undo as it re-renders, so
  // its keys step the editor's history, which holds each change.
  const toHistory = (event: KeyboardEvent) => {
    const inView =
      event.target instanceof Element &&
      event.target.closest('[data-node-view-wrapper]') !== null
    const step = historyKey(event)
    if (!inView || !step || !editor.isEditable) return
    event.preventDefault()
    if (step === 'undo') editor.commands.undo()
    else editor.commands.redo()
  }
  const dom = editor.view.dom
  dom.addEventListener('keydown', toHistory)
  editor.on('destroy', () => {
    dom.removeEventListener('keydown', toHistory)
    listening.delete(editor)
  })
}

// Not Tiptap's useEditorState, which adds 2 KB to this subpath.
function useEditable(editor: Editor) {
  const subscribe = useCallback(
    (onChange: () => void) => {
      // The editor dispatches a transaction as its editable state changes.
      editor.on('transaction', onChange)
      return () => {
        editor.off('transaction', onChange)
      }
    },
    [editor]
  )
  const read = () => editor.isEditable
  return useSyncExternalStore(subscribe, read, read)
}

/**
 * Renders a node with a React component in the editor. Return it from the
 * node's `addNodeView`, and wrap the component's output in `NodeViewWrapper`.
 * A read-only or disabled editor ignores its `updateAttributes` and
 * `deleteNode`, and passes it `editable` as false, to make its inputs read-only.
 * @experimental It exposes Tiptap's types, so it may change in a minor
 * release. Prefer `EditorSection`.
 */
export function reactNodeView(component: ComponentType<EditorNodeViewProps>) {
  // Tiptap runs a view's commands even when the editor isn't editable.
  function EditableOnly(props: ReactNodeViewProps) {
    const { editor, updateAttributes, deleteNode } = props
    useEffect(() => listenForHistoryKeys(editor), [editor])
    const editable = useEditable(editor)
    const frameBlock = use(EditorContext)?.frameBlock
    const viewProps = { ...props, editable }
    const view = createElement(component, {
      ...viewProps,
      updateAttributes: (attributes) => {
        if (editor.isEditable) updateAttributes(attributes)
      },
      deleteNode: () => {
        if (editor.isEditable) deleteNode()
      }
    })
    return frameBlock ? frameBlock(viewProps, view) : view
  }
  // Positioned, for the label the editor draws above an app block.
  return ReactNodeViewRenderer(EditableOnly, { className: 'relative' })
}

/** One choice in a `choice` setting. */
export type EditorSettingOption = {
  value: string
  label: string
  /**
   * A bold Phosphor icon shown with its label, in the buttons or the rows.
   * A select shows the label alone.
   */
  icon?: Icon
  /**
   * A line under its label. Once any option has one, the choice shows as a
   * list of rows rather than buttons or a select.
   */
  description?: string
}

/** A record a `records` setting picks from, which it saves by `id`. */
export type EditorRecord = { readonly id: string }

/**
 * What an app block shows in the editor in place of its view, from its
 * attrs. Editor-only: it's never saved or sent.
 */
export type EditorBlockContent =
  /** Its view, as the page will draw it. */
  | { type: 'filled' }
  /** A placeholder for content filled later, such as for each recipient. */
  | {
      type: 'dynamic'
      /** Says how it's filled, such as "Filled per recipient". */
      label: string
    }
  /** A prompt to open its settings, while it has nothing to show. */
  | {
      type: 'empty'
      label: string
      description?: string
    }

/**
 * One of a block's settings, which its Settings drawer edits as one field.
 * `name` is the attr it sets.
 */
export type EditorSetting = {
  name: string
  label: string
  helperText?: string
  /** Shows it only while the block's attrs hold this, such as for one layout. */
  available?: (attrs: Readonly<Record<string, unknown>>) => boolean
} & (
  | {
      /** A line of text, or a few with `multiline`. */
      type: 'text'
      multiline?: boolean
    }
  | {
      /**
       * One of its options, as buttons up to three, or a select past that, or
       * as a list once an option has a `description`. Numeric options, such
       * as how many to show, take the buttons too.
       */
      type: 'choice'
      options: readonly EditorSettingOption[]
      /** The option shown chosen while the attr is unset, as the block draws it. */
      defaultValue?: string
    }
  | {
      /**
       * An image, `{ src, alt }`: a link, or an upload with the editor's
       * `onUploadImage`, and its alt text.
       */
      type: 'image'
    }
  | {
      /** A link with its label, `{ label, href }`, such as a button. */
      type: 'action'
    }
  | {
      /**
       * A list the author adds to, removes from and reorders, each item edited
       * in its own fold: an object of `fields`, or an `item` that's an image
       * or an action.
       */
      type: 'list'
      /** What one is called, as in "Add card". */
      itemLabel: string
      fields?: readonly EditorSetting[]
      item?: 'image' | 'action'
      /** The most it takes. */
      max?: number
    }
  | {
      /**
       * Records picked from a list with search, saved as their ids in the
       * order chosen. The drawer shows the ones chosen, to remove or
       * reorder, and Choose opens the list to pick from.
       */
      type: 'records'
      /** Every record to pick from. */
      data: readonly EditorRecord[]
      /** What each record holds, as `RecordList` takes them. */
      fields: readonly RecordsField[]
      /**
       * Which field each part of a row shows, as `RecordList` takes it. A
       * chosen record shows its title and description.
       */
      row: ListLayoutConfig
      /** What one and many are called, as in "Choose events". */
      recordName: RecordName
      /** The most it takes. */
      max?: number
    }
)

/**
 * An app's own block, for the `blocks` or `email` editor's `extensions`.
 * Its node's name and stored attrs are its contract with `migrate`,
 * `/render`'s `nodeMapping` and `renderEmail`'s `blocks`, which won't change
 * in a minor release.
 * @experimental It exposes Tiptap's types, so it may change in a minor
 * release. Prefer `EditorSection`.
 */
export type EditorBlock = {
  /**
   * A block atom (`group: 'block'`, `atom: true`). Its attrs are what it
   * saves, so keep them to its inputs, never rendered content.
   */
  node: Node
  /** Its name in the insert menu. */
  label: string
  /** A bold Phosphor icon for the insert menu. */
  icon: Icon
  /** Other words the insert menu finds it by. */
  keywords?: readonly string[]
  /**
   * The insert menu heading it's listed under: one of the preset's, such as
   * Media, or its own.
   * @default 'More'
   */
  group?: string
  /**
   * What its Settings drawer edits, one field each, so its view can render
   * it as the page will rather than as a form. The block menu leads with
   * Settings, and Enter opens it on the selected block.
   */
  settings?: readonly EditorSetting[]
  /**
   * A short status for its label, which shows on the block while it's hovered
   * or selected, such as "Per recipient". Editor-only: it's never saved or
   * sent.
   */
  status?: (attrs: Readonly<Record<string, unknown>>) => string | undefined
  /**
   * What the editor shows for it, from its attrs: its view while `filled`
   * or undefined, a placeholder while `dynamic`, or a prompt to open its
   * settings while `empty`.
   */
  content?: (
    attrs: Readonly<Record<string, unknown>>
  ) => EditorBlockContent | undefined
}

/** One way a section can start, as a tile in the Blocks drawer and a choice in `/`. */
export type EditorSectionTemplate = {
  label: string
  /** An image for its tile, such as a wireframe of the layout. */
  thumbnail?: string
  /** Other words the insert menu finds it by. */
  keywords?: readonly string[]
  /** What it changes from the section's own `attrs`. */
  attrs?: Readonly<Record<string, unknown>>
}

/**
 * A designed section, such as a hero, for the `blocks` editor's `sections`.
 * It's plain data, so a package of sections needs no Tiptap: the editor makes
 * its block, shows it as `render` draws it, and edits it with `settings`.
 */
export type EditorSection = {
  /**
   * Its node's name, which the saved value stores, so it can't change once
   * pages hold it. It can't be one the preset's own nodes use.
   */
  name: string
  label: string
  /** Every attr it saves, with the value a new one starts from. */
  attrs: Readonly<Record<string, unknown>>
  /** What its Settings drawer edits, one field each. */
  settings?: readonly EditorSetting[]
  /**
   * Draws it from its attrs, as the page will, so it doubles as its
   * `nodeMapping` entry in `renderEditorValue`. Read each attr as untrusted.
   */
  render: (props: {
    attrs: Record<string, unknown>
    /** Set in the editor, so a blank part can show a hint the page won't. */
    editing?: boolean
    /**
     * The list item open in its Settings drawer, by its path, such as
     * `questions.2`, so it can show it, as an FAQ opens its answer.
     */
    editingItem?: string
  }) => ReactNode
  /**
   * The ways it's offered, each with its own tile.
   * @default one, named by its label
   */
  templates?: readonly EditorSectionTemplate[]
}
