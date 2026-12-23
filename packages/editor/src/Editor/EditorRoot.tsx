'use client'

import { type ReactNode, useEffect, useSyncExternalStore } from 'react'

import { useFieldContext } from '@oztix/roadie-components/field'
import { Skeleton } from '@oztix/roadie-components/skeleton'
import { cn } from '@oztix/roadie-core/utils'

import type { EmailTheme } from '../email/theme'
import type { EditorBlock, EditorSection } from '../extensions'
import type {
  EditorValue,
  EditorVariable,
  EmbedProvider,
  Preset
} from '../schema'
import { EditorEmailStart, isBlankDoc } from './EditorEmailStart'
import type {
  EditorPreviewRecipient,
  EditorRenderPreview,
  EditorSendTest
} from './EditorPreview'
import { loadedEngine, preloadEditor, subscribeToEngine } from './load'
import { presetLook, resolvedPreset, startingValue } from './startingValue'
import {
  EDITOR_MIN_HEIGHT,
  EDITOR_TOOLBAR_HEIGHT,
  type EditorEmphasis,
  type EditorSize,
  type EditorToolbarMode,
  editorContentClass
} from './variants'

export type EditorRootProps = {
  /**
   * The nodes and marks the document may hold. A value in another preset is
   * read into this one, keeping the text of what it can't hold.
   * @default the value's preset, or 'basic'
   */
  preset?: Preset
  /** The document, for a controlled editor. */
  value?: EditorValue
  /** The starting document, for an uncontrolled editor. */
  defaultValue?: EditorValue
  /** Called with the whole document on each change. */
  onValueChange?: (value: EditorValue) => void
  /** Shown while the document is empty. */
  placeholder?: string
  readOnly?: boolean
  /** Takes no input and dims, as does a disabled `Field` around it. */
  disabled?: boolean
  /** Submits the value as JSON with a native form, under this name. */
  name?: string
  /**
   * Body size, matching `Prose`'s sizes.
   * @default 'md'
   */
  size?: EditorSize
  /**
   * The frame. `normal` and `subtle` match `Textarea`'s look; `raised` lifts
   * it off the page like a card; `subtler` has none, for content edited in
   * place on the page. Focus shows on the caret's block, not the frame.
   * @default 'normal', or 'subtler' for the blocks preset
   */
  emphasis?: EditorEmphasis
  className?: string
  /**
   * Where the formatting controls go. `docked` is a bar across the editor's
   * top edge that sticks while the text scrolls. `floating` is a toolbar over
   * the selected text, ending with a … menu for the rest. On a phone or touch
   * screen a floating editor docks.
   */
  toolbar?: EditorToolbarMode
  /**
   * The starting toolbar, for an editor that pins and unpins on its own.
   * @default 'docked', or 'floating' for the blocks and email presets
   */
  defaultToolbar?: EditorToolbarMode
  /** Called with the toolbar someone pins (`docked`) or unpins (`floating`). */
  onToolbarChange?: (toolbar: EditorToolbarMode) => void
  /**
   * Adds Pin toolbar to top to the floating toolbar's … menu, and Unpin
   * toolbar to the docked bar.
   */
  pinnable?: boolean
  /**
   * Uploads an image the person picks, pastes, or drops, and resolves to
   * where it's served: https, or a path on this site. Without it the editor
   * has no image control and ignores image files. A rejection's message shows
   * in `Field.ErrorText`.
   */
  onUploadImage?: (file: File) => Promise<{ src: string; alt?: string }>
  /**
   * The providers the editor embeds from, matching what renders the value.
   * @default defaultEmbedProviders
   */
  embedProviders?: readonly EmbedProvider[]
  /**
   * Resolves a link no provider reads, such as a short link, to one it can.
   * Called when one is entered in the Embed control; run it on your server.
   */
  resolveUrl?: (url: string) => Promise<string>
  /**
   * An app's own blocks, from `@oztix/roadie-editor/extensions`, for the
   * `blocks` and `email` presets. Each saves its attrs, shows in the insert
   * menu, and renders with `/render`'s matching `nodeMapping` entry, or in an
   * email with `renderEmail`'s matching `blocks` resolver. In an email, one
   * sits where the email's own blocks can: never in a list. Read once, when
   * the editor is created.
   * @experimental It exposes Tiptap's types, so it may change in a minor
   * release. Prefer `sections`.
   */
  extensions?: readonly EditorBlock[]
  /**
   * Designed sections, such as `@oztix/roadie-blocks`' `catalogueSections()`,
   * for the `blocks` preset. Each is drawn as the page draws it, listed under
   * Sections in `/` and the Blocks drawer with a tile for each template, and
   * edited in its Settings drawer. Render them with `/render`'s
   * `nodeMapping`, an entry per section from its `render`. Read once, when
   * the editor is created.
   */
  sections?: readonly EditorSection[]
  /**
   * The merge tags the sending system fills, for the `email` preset. Each
   * `variable` node shows as a chip with its label, and one whose key isn't
   * listed shows as invalid. Without it, a chip shows its key.
   */
  variables?: readonly EditorVariable[]
  /**
   * The email's colours and font, for the `email` preset, as `renderEmail`
   * takes them. The canvas shows the email in them, light or dark as it
   * sends, whatever the app's theme. A colour left out takes
   * `defaultEmailTheme`'s, but the accent, link and button colours take a
   * `ThemeProvider`'s accent, so pass the theme `renderEmail` gets for an
   * exact match. Throws, as it does, on a
   * colour that isn't hex.
   */
  theme?: Partial<EmailTheme>
  /**
   * Renders the email for Preview, for the `email` preset, and resolves to
   * its HTML. Run `renderEmail` with these `values` and the editor's
   * `variables` and `theme`, on your server, as MJML needs Node. Adds
   * Preview to the toolbar, which shows the email in place of the canvas.
   */
  onRenderPreview?: EditorRenderPreview
  /**
   * Sample recipients for Preview as, each with the values its merge tags
   * and conditions take. Preview shows the first. Without them, merge tags
   * show their fallbacks.
   */
  previewRecipients?: readonly EditorPreviewRecipient[]
  /**
   * Sends the email, as previewed, to an address. Adds Send test to
   * Preview. A rejection's message shows under the address.
   */
  onSendTest?: EditorSendTest
  /** Who the email is from, for the inbox row above Preview's frame. */
  sender?: string
  /** The email's subject, for the inbox row above Preview's frame. */
  subject?: string
  'aria-label'?: string
  'aria-labelledby'?: string
  /**
   * Replaces the default parts: `<Editor.Toolbar />`, `<Editor.Content />`,
   * then `<Editor.BubbleMenu />`. Each toolbar part renders only in its own
   * `toolbar` mode.
   */
  children?: ReactNode
}

const notLoadedOnServer = () => undefined

/**
 * A rich-text editor that saves an `EditorValue`. It shows a skeleton on the
 * server and until the editor's code loads in the browser.
 */
export function EditorRoot(props: EditorRootProps) {
  const engine = useSyncExternalStore(
    subscribeToEngine,
    loadedEngine,
    notLoadedOnServer
  )
  const field = useFieldContext()
  useEffect(() => {
    void preloadEditor()
  }, [])

  if (!engine) {
    const size = props.size ?? 'md'
    const look = presetLook(resolvedPreset(props))
    const emphasis = props.emphasis ?? look.emphasis
    const preset = resolvedPreset(props)
    const email = preset === 'email'
    const floating =
      (props.toolbar ?? props.defaultToolbar ?? look.toolbar) === 'floating'
    const toolbarRoom = (
      <div
        className={cn(
          'h-(--editor-toolbar-height)',
          emphasis === 'subtler' && 'mb-3',
          // A floating editor docks on a phone, so only there it keeps room.
          floating && 'hidden max-sm:block pointer-coarse:block'
        )}
      />
    )
    const preheaderRoom = email ? (
      // Laid out as the field is, in the email's gutter, stacked on a phone,
      // its text unseen.
      <div className='px-(--email-gutter)'>
        <div className='@container invisible mx-auto w-full max-w-[600px] px-6 py-3'>
          <div className='grid items-center gap-x-3 gap-y-1 @min-[30rem]:grid-cols-[auto_minmax(0,1fr)]'>
            <span className='text-sm'>Preview text</span>
            <div className='h-8' />
            <span className='text-xs @min-[30rem]:col-start-2'>
              About 40 to 90 characters show.
            </span>
          </div>
        </div>
      </div>
    ) : null
    const blankEmail =
      resolvedPreset(props) === 'email' &&
      !props.readOnly &&
      !props.disabled &&
      !field.disabled &&
      isBlankDoc(startingValue(props))
    const emailStart = blankEmail ? (
      <div inert className='invisible'>
        <EditorEmailStart />
      </div>
    ) : null
    const frame = cn(
      'flex min-w-0 flex-col',
      EDITOR_MIN_HEIGHT[size],
      EDITOR_TOOLBAR_HEIGHT[size]
    )
    // Laid out as the loaded editor is, so loading doesn't move the page.
    return (
      <>
        {emphasis === 'subtler' ? (
          <div
            aria-hidden='true'
            data-slot='editor-skeleton'
            data-preset={preset}
            data-emphasis={emphasis}
            className={cn(frame, props.className)}
          >
            {toolbarRoom}
            {preheaderRoom}
            <div
              className={cn(
                editorContentClass(size, emphasis),
                // An email keeps its gutter and its 24px inset, as editor.css
                // gives the loaded canvas, and the frame's room under it.
                email && 'mb-3 px-(--email-gutter)'
              )}
            >
              {/* One block, so prose's flow spacing doesn't add to its height. */}
              <div
                className={cn(
                  'grid gap-2',
                  email && 'mx-auto w-full max-w-[600px] px-6'
                )}
              >
                <Skeleton />
                <Skeleton />
                <Skeleton className='w-2/3' />
              </div>
            </div>
            {emailStart}
          </div>
        ) : (
          <Skeleton
            shape='block'
            data-preset={preset}
            className={cn(frame, 'h-auto rounded-lg', props.className)}
          >
            {toolbarRoom}
            {preheaderRoom}
            <div
              className={cn(
                editorContentClass(size, emphasis),
                email && 'mb-3'
              )}
            />
            {emailStart}
          </Skeleton>
        )}
        {props.name ? (
          // A form sent before the editor loads still carries the value.
          <input
            type='hidden'
            data-slot='editor-value'
            name={props.name}
            disabled={props.disabled || field.disabled}
            value={JSON.stringify(startingValue(props))}
          />
        ) : null}
      </>
    )
  }
  // Tiptap fixes the schema when it creates the editor, so a new preset needs
  // a new editor.
  return <engine.EditorEngine key={resolvedPreset(props)} {...props} />
}

EditorRoot.displayName = 'Editor.Root'
