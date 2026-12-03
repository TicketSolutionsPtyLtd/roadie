'use client'

import {
  type ComponentType,
  type ReactNode,
  type RefObject,
  createContext
} from 'react'

import type { EditorContent, Editor as TiptapEditor } from '@tiptap/react'

import type { EditorNodeViewProps } from '../extensions'
import type { EditorVariable, EmbedProvider, Preset } from '../schema'
import type { EditorBubbleMenuProps } from './EditorBubbleMenu'
import type { EditorToolbarProps } from './EditorToolbar'
import type { EditorEmphasis, EditorSize, EditorToolbarMode } from './variants'

// The engine's parts travel through context, so the shell never imports Tiptap.
export type EditorContextValue = {
  editor: TiptapEditor | null
  preset: Preset
  size: EditorSize
  emphasis: EditorEmphasis
  contentId: string
  /** The toolbar showing, which is docked on a phone whatever was chosen. */
  toolbar: EditorToolbarMode
  /** Whether the toolbar showing offers to pin or unpin itself. */
  pinnable: boolean
  setToolbar: (toolbar: EditorToolbarMode) => void
  /** `Editor.Toolbar`'s children, which a floating toolbar puts in its … menu. */
  toolbarExtras: ReactNode
  setToolbarExtras: (extras: ReactNode) => void
  /** Set while a floating toolbar is mounted, to show it at the caret and focus it. */
  openBubbleMenuRef: RefObject<(() => boolean) | null>
  toolbarRef: RefObject<HTMLDivElement | null>
  bubbleMenuRef: RefObject<HTMLDivElement | null>
  /** Opens the link editor on the selection. */
  editLink: () => void
  /** Whether the link editor is open. */
  editingLink: boolean
  /** Opens the alt text editor on the selected image. */
  editAlt: () => void
  /** Opens the embed editor at the selection, or on the selected embed. */
  editEmbed: () => void
  embedProviders: readonly EmbedProvider[]
  variables: readonly EditorVariable[] | undefined
  /** Opens the file picker for `onUploadImage`, or undefined without it. */
  pickImage: (() => void) | undefined
  /** Opens the file picker to replace the selected image, or undefined without `onUploadImage`. */
  replaceImage: (() => void) | undefined
  /** Opens the button link editor, on the button at the selection if there is one. */
  editButton: () => void
  editVariable: () => void
  /** Opens the Blocks drawer, or undefined in a preset without one. */
  openBlocks: (() => void) | undefined
  /** Whether a block, by node name, has a Settings drawer. */
  hasSettings: (name: string) => boolean
  /**
   * Wraps an app block's view with its label, or swaps it for its content
   * state; a node that isn't an app block keeps its view.
   */
  frameBlock: (props: EditorNodeViewProps, view: ReactNode) => ReactNode
  /** Selects the block at `pos` and opens its Settings drawer. */
  editSettingsAt: (pos: number) => void
  /** The list item open in the selected block's Settings drawer, by its path. */
  editingItem: string | null
  /** Opens the import of an email's HTML or MJML, or undefined outside the email preset. */
  importSource: ((source?: string) => void) | undefined
  /** Shows Preview in place of the canvas, or undefined without `onRenderPreview`. */
  openPreview: (() => void) | undefined
  /** Preview, while it shows, which `Editor.Content` puts in the canvas's place. */
  preview: ReactNode
  /** The email's Preview text field, which `Editor.Content` puts above the canvas. */
  preheader: ReactNode
  TiptapContent: typeof EditorContent
  ToolbarEngine: ComponentType<EditorToolbarProps>
  BubbleMenuEngine: ComponentType<EditorBubbleMenuProps>
}

export const EditorContext = createContext<EditorContextValue | null>(null)
