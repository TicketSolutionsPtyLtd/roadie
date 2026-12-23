'use client'

import {
  type ComponentType,
  type ReactNode,
  useEffect,
  useId,
  useRef,
  useState
} from 'react'

import {
  Extension,
  type Extensions,
  InputRule,
  type JSONContent,
  type Node,
  getSchema
} from '@tiptap/core'
import { Typography } from '@tiptap/extension-typography'
import type { UniqueID } from '@tiptap/extension-unique-id'
import { Placeholder } from '@tiptap/extensions'
import type { Node as ProseMirrorNode } from '@tiptap/pm/model'
import { NodeSelection, Selection } from '@tiptap/pm/state'
import {
  type ReactNodeViewProps,
  ReactNodeViewRenderer,
  EditorContent as TiptapContent,
  type Editor as TiptapEditor,
  useEditor,
  useEditorState
} from '@tiptap/react'

import {
  useFieldContext,
  useFieldControlError,
  useFieldInputProps
} from '@oztix/roadie-components/field'
import { cn } from '@oztix/roadie-core/utils'

import type { EditorBlock } from '../extensions'
import {
  CURRENT_VERSION,
  type EditorValue,
  type Preset,
  createEmptyValue,
  defaultEmbedProviders,
  migrate,
  presets
} from '../schema'
import { EMAIL_BLOCK } from '../schema/emailPreset'
import { preheaderOf } from '../schema/preheader'
import {
  BLOCK_ID,
  BLOCK_ID_TYPES,
  type PresetShape,
  presetShapes
} from '../schema/presetShapes'
import { textVariables } from '../schema/variables'
import { EditorBlockFrame } from './EditorBlockFrame'
import { EditorBlockHandle } from './EditorBlockHandle'
import { type BlockSettings, EditorBlockSettings } from './EditorBlockSettings'
import { EditorBlocksDrawer } from './EditorBlocksDrawer'
import { EditorBubbleMenuEngine } from './EditorBubbleMenuEngine'
import { EditorButtonPopover } from './EditorButtonPopover'
import { EditorContent } from './EditorContent'
import { EditorContext } from './EditorContext'
import { EditorEmailStart } from './EditorEmailStart'
import { EditorEmbedPopover } from './EditorEmbedPopover'
import { EditorEmbedView } from './EditorEmbedView'
import { EditorImagePopover } from './EditorImagePopover'
import { EditorImageView } from './EditorImageView'
import { EditorImportDialog, type ImportRequest } from './EditorImportDialog'
import { EditorInsertMenu } from './EditorInsertMenu'
import { EditorLinkPopover } from './EditorLinkPopover'
import { EditorNodeToolbar, selectedNodeType } from './EditorNodeToolbar'
import { EditorPreheader, withPreheader } from './EditorPreheader'
import { EditorPreview } from './EditorPreview'
import type { EditorRootProps } from './EditorRoot'
import { EditorTableToolbar } from './EditorTableToolbar'
import { EditorToolbarEngine } from './EditorToolbarEngine'
import { EditorVariablePopover } from './EditorVariablePopover'
import { EditorVariableView } from './EditorVariableView'
import { blocksFor, presetTakes, sectionsFor, takesBlocks } from './appBlocks'
import { type BlockContainers, TOP_LEVEL } from './blockActions'
import { BlockClick } from './blockClick'
import { BlockDrag } from './blockDrag'
import { BlockKeys } from './blockSelection'
import type { EditorControlUi } from './controls'
import { emailCanvasStyle } from './emailCanvas'
import { withEmailEditing } from './emailEditing'
import { LOAD_VALUE, frozenAt } from './emailLocks'
import { emailSectionSettings } from './emailSectionSettings'
import { EmbedPaste } from './embedPaste'
import { EmptyLineHint } from './emptyLineHint'
import { focusEditor } from './focusEditor'
import { FocusedBlock, MenuBlock } from './focusedBlock'
import {
  ImageUpload,
  type UploadImage,
  imageFiles,
  replaceImage,
  uploadImages
} from './imageUpload'
import { customInsertItem, presetInsertItems } from './insertItems'
import { InsertMenu, type InsertMenuState } from './insertMenu'
import { isDev } from './isDev'
import {
  MERGE_TAG_OPEN,
  MergeTagEnter,
  mergeTagItem,
  variableInsertItems
} from './mergeTags'
import { sectionBlock, sectionInsertItems } from './sectionNodes'
import { SectionToolbars } from './sectionToolbars'
import { emailSections } from './sections'
import { SettingsClick } from './settingsClick'
import { SourcePaste } from './sourcePaste'
import { presetHint, presetLook, resolvedPreset } from './startingValue'
import { selectedTable, withTableEditing } from './table'
import { useToolbarMode } from './toolbarMode'
import {
  EDITOR_FRAME,
  EDITOR_MIN_HEIGHT,
  EDITOR_TOOLBAR_HEIGHT,
  editorContentClass
} from './variants'

type LinkShortcutOptions = { onEditLink: () => void }

const LinkShortcut = Extension.create<LinkShortcutOptions>({
  name: 'linkShortcut',
  addKeyboardShortcuts() {
    return {
      'Mod-k': ({ editor }) => {
        if (!editor.schema.marks.link || !editor.isEditable) return false
        this.options.onEditLink()
        return true
      }
    }
  }
})

type BlockMenuShortcutOptions = { open: () => boolean }

// Notion's shortcut for a block's actions.
const BlockMenuShortcut = Extension.create<BlockMenuShortcutOptions>({
  name: 'blockMenuShortcut',
  addKeyboardShortcuts() {
    return { 'Mod-/': () => this.options.open() }
  }
})

const BLOCK_HANDLES: Partial<
  Record<Preset, { containers: BlockContainers; canAdd: boolean }>
> = {
  blocks: { containers: TOP_LEVEL, canAdd: true },
  email: { containers: new Set(['doc', 'section', 'column']), canAdd: true }
}

// As Notion does.
const HeadingBackspace = Extension.create({
  name: 'headingBackspace',
  addKeyboardShortcuts() {
    return {
      Backspace: ({ editor }) => {
        const { empty, $from } = editor.state.selection
        if (!empty || $from.parentOffset > 0) return false
        if ($from.parent.type.name !== 'heading') return false
        return editor.commands.first(({ commands }) => [
          () => commands.undoInputRule(),
          () => commands.setParagraph()
        ])
      }
    }
  }
})

// Quotes, the ellipsis and dashes only: the rest turn text an author meant.
const SmartPunctuation = Typography.configure({
  emDash: false,
  leftArrow: false,
  rightArrow: false,
  copyright: false,
  trademark: false,
  servicemark: false,
  registeredTrademark: false,
  oneHalf: false,
  plusMinus: false,
  notEqual: false,
  laquo: false,
  raquo: false,
  multiplication: false,
  superscriptTwo: false,
  superscriptThree: false,
  oneQuarter: false,
  threeQuarters: false
})

// Not in a `/` query, where `--` names a block, such as `/---` for Divider.
const EmDash = Extension.create({
  name: 'emDash',
  addInputRules: () => [
    new InputRule({
      find: /--$/,
      handler: ({ state, range }) => {
        const $from = state.doc.resolve(range.from)
        const before = $from.parent.textBetween(0, $from.parentOffset)
        if (/(^|\s)\/\S*$/.test(before)) return null
        state.tr.insertText('—', range.from, range.to)
      }
    })
  ]
})

// The nodes whose settings a click or their block menu opens.
const SETTINGS_TYPES: readonly string[] = ['image', 'embed']

// Those with settings of their own beside them, rather than a block's drawer.
const NODE_SETTINGS: readonly string[] = [...SETTINGS_TYPES, 'button']

const hasNodeSettings = (name: string) => NODE_SETTINGS.includes(name)

type SettingsShortcutOptions = {
  has: (name: string) => boolean
  onEdit: (name: string) => void
}

// Enter on any selected block with settings opens them.
const SettingsShortcut = Extension.create<SettingsShortcutOptions>({
  name: 'settingsShortcut',
  addKeyboardShortcuts() {
    return {
      Enter: ({ editor }) => {
        const { selection } = editor.state
        const onBlock =
          selection instanceof NodeSelection &&
          this.options.has(selection.node.type.name)
        if (!onBlock || !editor.isEditable) return false
        this.options.onEdit(selection.node.type.name)
        return true
      }
    }
  }
})

const NODE_VIEWS: Record<string, ComponentType<ReactNodeViewProps>> = {
  image: EditorImageView,
  embed: EditorEmbedView,
  variable: EditorVariableView
}

function forEditor(extension: Extensions[number]) {
  const view = NODE_VIEWS[extension.name]
  if (!view) return extension
  return (extension as Node).extend({
    addNodeView: () => ReactNodeViewRenderer(view)
  })
}

// The saved schema stays React-free; the editor adds its views here.
const editorExtensions = Object.fromEntries(
  Object.entries(presets).map(([preset, extensions]) => [
    preset,
    withEmailEditing(withTableEditing(extensions)).map(forEditor)
  ])
) as Record<Preset, typeof presets.basic>

const UNREADABLE =
  'This content couldn’t be loaded, so it can’t be edited here.'

type Schema = ReturnType<typeof getSchema>

const schemas = new Map<Preset, Schema>()

function presetSchema(preset: Preset) {
  let schema = schemas.get(preset)
  if (!schema) {
    schema = getSchema(presets[preset])
    schemas.set(preset, schema)
  }
  return schema
}

// In an email, an app's block sits where the email's own blocks can, so never
// in a list item or a quote.
const asEmailBlock = (block: EditorBlock): EditorBlock => ({
  ...block,
  node: block.node.extend({ group: EMAIL_BLOCK })
})

// Each app block is an id-carrying block too, so UniqueID needs its name.
function withBlocks(extensions: Extensions, blocks: readonly EditorBlock[]) {
  if (blocks.length === 0) return extensions
  const names = blocks.map(({ node }) => node.name)
  return [
    ...extensions.map((extension) =>
      extension.name === 'uniqueID'
        ? (extension as typeof UniqueID).configure({
            attributeName: BLOCK_ID,
            types: [...BLOCK_ID_TYPES, ...names]
          })
        : extension
    ),
    ...blocks.map(({ node }) => node)
  ]
}

// Tiptap swaps content its schema can't read for an empty document, which the
// next save would store, so the editor checks first.
function readsDoc(schema: Schema, doc: JSONContent) {
  try {
    schema.nodeFromJSON(doc)
    return true
  } catch {
    return false
  }
}

/** As `isBlankDoc` reads a saved value, so the skeleton matches. */
function holdsOnlyAnEmptyLine(doc: ProseMirrorNode) {
  const line = doc.firstChild
  return (
    doc.childCount === 1 &&
    line?.type.name === 'paragraph' &&
    line.content.size === 0
  )
}

function presetHoldsImages(preset: Preset) {
  return presets[preset].some(({ name }) => name === 'image')
}

// At most an email's width, so an author sees the lines a reader will. Its
// columns query it as a container.
const EMAIL_CANVAS =
  '@container mx-auto w-full max-w-[600px] [--prose-measure:none]'

function holdsHttpsImagesOnly(preset: Preset) {
  const shape: PresetShape = presetShapes[preset]
  return shape.httpsImages === true
}

function presetKeepsBlockIds(preset: Preset) {
  return presets[preset].some(({ name }) => name === 'uniqueID')
}

function currentValue(editor: TiptapEditor, preset: Preset): EditorValue {
  return { version: CURRENT_VERSION, preset, doc: savedDoc(editor.getJSON()) }
}

function holdsDoc(
  editor: TiptapEditor,
  doc: JSONContent,
  holds = (held: ProseMirrorNode, given: ProseMirrorNode) => held.eq(given)
) {
  try {
    return holds(editor.state.doc, editor.schema.nodeFromJSON(doc))
  } catch {
    return false
  }
}

// A block's rule defaults to undefined, so a node with no other attrs saves
// none, as it did before rules.
function savedDoc(json: JSONContent): JSONContent {
  const saved = { ...json }
  // The field holds what's typed, spaces and all; the value holds the line.
  if (saved.attrs && Object.hasOwn(saved.attrs, 'preheader')) {
    saved.attrs = {
      ...saved.attrs,
      preheader: preheaderOf(saved.attrs.preheader)
    }
  }
  if (saved.attrs && Object.values(saved.attrs).every((v) => v === undefined)) {
    delete saved.attrs
  }
  if (saved.content) saved.content = saved.content.map(savedDoc)
  return saved
}

// A block the value gives no id holds the one the editor gave it, or a parent
// that keeps no ids would have the editor set its value, and new ids, forever.
function holdsBlocks(held: ProseMirrorNode, given: ProseMirrorNode): boolean {
  const filled = {
    ...given.attrs,
    ...(given.attrs[BLOCK_ID] === null && { [BLOCK_ID]: held.attrs[BLOCK_ID] }),
    // A preheader being typed saves trimmed, which mustn't reset the field.
    ...(Object.hasOwn(given.attrs, 'preheader') &&
      preheaderOf(held.attrs.preheader) ===
        preheaderOf(given.attrs.preheader) && {
        preheader: held.attrs.preheader
      })
  }
  if (
    !held.hasMarkup(given.type, filled, given.marks) ||
    held.text !== given.text ||
    held.childCount !== given.childCount
  ) {
    return false
  }
  for (let i = 0; i < held.childCount; i++) {
    if (!holdsBlocks(held.child(i), given.child(i))) return false
  }
  return true
}

type FormValueProps = {
  editor: TiptapEditor | null
  name: string
  preset: Preset
  disabled: boolean
  /** Submitted in place of the editor's document, which couldn't read it. */
  unreadDoc: JSONContent | null
}

function FormValue({
  editor,
  name,
  preset,
  disabled,
  unreadDoc
}: FormValueProps) {
  const editorDoc = useEditorState({
    editor,
    selector: ({ editor: current }) => current?.state.doc ?? null,
    equalityFn: Object.is
  })
  const doc: JSONContent | null =
    unreadDoc ?? (editorDoc ? savedDoc(editorDoc.toJSON()) : null)
  if (!doc) return null
  return (
    <input
      type='hidden'
      data-slot='editor-value'
      name={name}
      disabled={disabled}
      value={JSON.stringify({
        version: CURRENT_VERSION,
        preset,
        doc
      })}
    />
  )
}

/** The loaded editor, which `Editor` renders in place of its skeleton. */

export function EditorEngine({
  preset: presetProp,
  value,
  defaultValue,
  onValueChange,
  placeholder,
  readOnly = false,
  disabled: disabledProp = false,
  name,
  size = 'md',
  emphasis: emphasisProp,
  className,
  children,
  onUploadImage,
  embedProviders = defaultEmbedProviders,
  resolveUrl,
  extensions: extensionsProp,
  sections: sectionsProp,
  variables,
  theme,
  onRenderPreview,
  previewRecipients,
  onSendTest,
  sender,
  subject,
  toolbar: toolbarProp,
  defaultToolbar,
  onToolbarChange,
  pinnable: pinnableProp = false,
  'aria-label': ariaLabel,
  'aria-labelledby': ariaLabelledBy
}: EditorRootProps) {
  const placeholderRef = useRef(placeholder)
  const toolbarRef = useRef<HTMLDivElement>(null)
  const bubbleMenuRef = useRef<HTMLDivElement>(null)
  const nodeToolbarRef = useRef<HTMLDivElement>(null)
  const tableToolbarRef = useRef<HTMLDivElement>(null)
  const openBubbleMenuRef = useRef<(() => boolean) | null>(null)
  const look = presetLook(
    resolvedPreset({ preset: presetProp, value, defaultValue })
  )
  const emphasis = emphasisProp ?? look.emphasis
  const { toolbar, pinnable, setToolbar } = useToolbarMode({
    toolbar: toolbarProp,
    defaultToolbar: defaultToolbar ?? look.toolbar,
    onToolbarChange,
    pinnable: pinnableProp
  })
  const toolbarModeRef = useRef(toolbar)
  const [toolbarExtras, setToolbarExtras] = useState<ReactNode>(null)
  const openBlockMenuRef = useRef<(() => void) | null>(null)
  const [editingLink, setEditingLink] = useState(false)
  const [editingImage, setEditingImage] = useState(false)
  const [addingImage, setAddingImage] = useState(false)
  const [editingEmbed, setEditingEmbed] = useState(false)
  const [editingButton, setEditingButton] = useState(false)
  const [editingVariable, setEditingVariable] = useState(false)
  const [editingSettings, setEditingSettings] = useState(false)
  const [focusSetting, setFocusSetting] = useState<string | undefined>()
  const [focusElement, setFocusElement] = useState<Element | null>(null)
  const [keepSelected, setKeepSelected] = useState(false)
  const [editingItem, setEditingItem] = useState<string | null>(null)
  const editSettings = (
    path?: string,
    element: Element | null = null,
    fromKeyboard = false
  ) => {
    setEditingItem(null)
    setFocusSetting(path)
    setFocusElement(element)
    setKeepSelected(fromKeyboard)
    setEditingSettings(true)
  }
  // Read by the editor's plugins and toolbars, made before the editor.
  const editorRef = useRef<TiptapEditor | null>(null)
  const editSettingsAt = (pos: number) => {
    const current = editorRef.current
    if (!current?.isEditable || frozenAt(current.state.doc, pos)) return
    current.view.dispatch(
      current.state.tr.setSelection(
        NodeSelection.create(current.state.doc, pos)
      )
    )
    const name = current.state.doc.nodeAt(pos)!.type.name
    if (hasNodeSettings(name)) editNodeSettingsRef.current?.(name)
    else editSettings()
  }
  const [importing, setImporting] = useState<ImportRequest>({
    open: false,
    source: '',
    count: 0
  })
  const providersRef = useRef(embedProviders)
  const [uploadError, setUploadError] = useState<string | null>(null)
  const [insertMenu, setInsertMenu] = useState<InsertMenuState | null>(null)
  const [addingBlocks, setAddingBlocks] = useState(false)
  const [drawerStart, setDrawerStart] = useState<string>()
  const [previewing, setPreviewing] = useState<EditorValue | null>(null)
  const [mergeTagMenu, setMergeTagMenu] = useState<InsertMenuState | null>(null)
  const variablesRef = useRef(variables)
  const uiRef = useRef<EditorControlUi | null>(null)
  const editNodeSettingsRef = useRef<
    ((name: string, fromKeyboard?: boolean) => void) | null
  >(null)
  const [keepNodeSelected, setKeepNodeSelected] = useState(false)
  const uploadRef = useRef<UploadImage | undefined>(onUploadImage)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const replaceInputRef = useRef<HTMLInputElement>(null)
  // Its settings close as the file picker opens, taking the selection with them.
  const replacingRef = useRef<number | null>(null)
  const pickReplacement = () => {
    const current = editorRef.current
    replacingRef.current =
      current && selectedNodeType(current.state) === 'image'
        ? current.state.selection.from
        : null
    replaceInputRef.current?.click()
  }
  const field = useFieldContext()
  const fieldInput = useFieldInputProps()
  const generatedId = useId()
  const contentId = fieldInput.id ?? generatedId
  const disabled = disabledProp || Boolean(field.disabled)
  const labelledBy =
    ariaLabelledBy ?? (ariaLabel ? undefined : field.labelId || undefined)
  const describedBy = fieldInput['aria-describedby']
  const preset = resolvedPreset({ preset: presetProp, value, defaultValue })
  const storedPreset = (value ?? defaultValue)?.preset
  // Tiptap fixes its schema when it creates the editor, so these are read once.
  const [appBlocks] = useState(() =>
    blocksFor(preset, extensionsProp).map((block) =>
      preset === 'email' ? asEmailBlock(block) : block
    )
  )
  const [sections] = useState(() =>
    sectionsFor(preset, sectionsProp, appBlocks)
  )
  const [appBlockByName] = useState(() =>
    Object.fromEntries(appBlocks.map((block) => [block.node.name, block]))
  )
  const [blocks] = useState(() => [...appBlocks, ...sections.map(sectionBlock)])
  const [blockLabels] = useState(() =>
    Object.fromEntries(blocks.map(({ node, label }) => [node.name, label]))
  )
  const [blockSettings] = useState(() => ({
    ...Object.fromEntries(
      blocks.flatMap(({ node, label, settings }): [string, BlockSettings][] =>
        settings?.length ? [[node.name, { label, settings }]] : []
      )
    ),
    ...(preset === 'email' && {
      section: emailSectionSettings(() => variablesRef.current)
    })
  }))
  const hasSettings = (name: string) => Object.hasOwn(blockSettings, name)
  const hasAnySettings = (name: string) =>
    hasSettings(name) || hasNodeSettings(name)
  const [schema] = useState(() =>
    blocks.length > 0
      ? getSchema(withBlocks(presets[preset], blocks))
      : presetSchema(preset)
  )
  const customBlocks = blocks.map(({ node }) => node.name)
  const valueDoc = value && migrate(value, preset, { customBlocks }).doc
  const [defaultDoc] = useState(
    () =>
      migrate(defaultValue ?? createEmptyValue(preset), preset, {
        customBlocks
      }).doc
  )
  const shownDoc = valueDoc ?? defaultDoc
  const unreadable = !readsDoc(schema, shownDoc)
  // Tiptap would warn of content it can't read and show an empty doc anyway.
  const readableDoc = unreadable ? createEmptyValue(preset).doc : shownDoc
  const editable = !readOnly && !disabled && !unreadable
  useFieldControlError(uploadError ?? (unreadable ? UNREADABLE : null))
  const holdsImages = presetHoldsImages(preset)
  const blockHandle = BLOCK_HANDLES[preset]
  const holdsMergeTags = Boolean(schema.nodes.variable)
  const presetItems = [
    ...(presetInsertItems[preset] ?? []),
    ...appBlocks.map(customInsertItem),
    ...sections.flatMap(sectionInsertItems)
  ]
  // Read as each menu opens, as `variables` can arrive after the editor is made.
  const insertItems = () => [
    ...presetItems,
    ...(holdsMergeTags && textVariables(variablesRef.current).length
      ? [mergeTagItem]
      : []),
    ...(preset === 'email' ? emailSections(variablesRef.current) : [])
  ]
  const uploads = {
    upload: () => (holdsImages ? uploadRef.current : undefined),
    onError: setUploadError,
    httpsOnly: holdsHttpsImagesOnly(preset)
  }

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      ...withBlocks(editorExtensions[preset], blocks),
      Placeholder.configure({
        // Tiptap counts an empty section as empty too, which would draw the
        // hint on it as well as on its line.
        placeholder: ({ editor: current }) =>
          placeholderRef.current ??
          (holdsOnlyAnEmptyLine(current.state.doc) ? presetHint(preset) : '') ??
          ''
      }),
      EmptyLineHint.configure({
        hint: () =>
          placeholderRef.current === undefined ? presetHint(preset) : undefined
      }),
      LinkShortcut.configure({ onEditLink: () => setEditingLink(true) }),
      HeadingBackspace,
      SmartPunctuation,
      EmDash,
      SettingsShortcut.configure({
        has: hasAnySettings,
        onEdit: (name) =>
          hasNodeSettings(name)
            ? editNodeSettingsRef.current?.(name, true)
            : editSettings(undefined, null, true)
      }),
      BlockClick.configure({ hasSettings, onEdit: editSettings }),
      ImageUpload.configure(uploads),
      // Where a block menu holds what a node toolbar would.
      ...(blockHandle
        ? [
            SettingsClick.configure({
              types: SETTINGS_TYPES,
              onEdit: (name) => editNodeSettingsRef.current?.(name)
            })
          ]
        : []),
      EmbedPaste.configure({ providers: () => providersRef.current }),
      ...(preset === 'email'
        ? [
            SectionToolbars.configure({
              variables: () => variablesRef.current,
              onSettings: (pos) => editSettingsAt(pos)
            }),
            SourcePaste.configure({
              onSource: (source) => uiRef.current?.importSource?.(source)
            })
          ]
        : []),
      InsertMenu.configure({
        items: insertItems,
        ui: () => uiRef.current!,
        onChange: setInsertMenu,
        noMatches: 'No blocks match'
      }),
      BlockMenuShortcut.configure({
        open: () => {
          openBlockMenuRef.current?.()
          return Boolean(openBlockMenuRef.current)
        }
      }),
      ...(blockHandle
        ? [
            BlockDrag,
            MenuBlock,
            BlockKeys.configure({ containers: blockHandle.containers })
          ]
        : []),
      FocusedBlock.configure({
        containers: blockHandle?.containers ?? TOP_LEVEL
      }),
      ...(holdsMergeTags
        ? [
            MergeTagEnter.configure({ onEdit: () => setEditingVariable(true) }),
            InsertMenu.extend({ name: 'mergeTagMenu' }).configure({
              char: MERGE_TAG_OPEN,
              items: () =>
                variableInsertItems(textVariables(variablesRef.current)),
              allowIn: () => true,
              ui: () => uiRef.current!,
              onChange: setMergeTagMenu
            })
          ]
        : [])
    ],
    content: readableDoc,
    editable,
    editorProps: {
      attributes: {
        id: contentId,
        role: 'textbox',
        'aria-multiline': 'true',
        ...(ariaLabel && { 'aria-label': ariaLabel }),
        ...(labelledBy && { 'aria-labelledby': labelledBy }),
        ...(describedBy && { 'aria-describedby': describedBy }),
        ...(field.invalid && { 'aria-invalid': 'true' }),
        ...(field.required && { 'aria-required': 'true' }),
        ...((readOnly || unreadable) && { 'aria-readonly': 'true' }),
        ...(disabled && { 'aria-disabled': 'true' }),
        ...(preset === 'email' && { 'data-email': '' }),
        // A grid item, which would otherwise grow to fit a wide table.
        class: cn(
          editorContentClass(size, emphasis),
          'min-w-0 outline-none',
          preset === 'email' && EMAIL_CANVAS,
          // Room for the block handle at each block's start. An email's sits
          // in the gutter beside it, which editor.css keeps.
          blockHandle &&
            preset !== 'email' &&
            cn(
              // A page's grip hangs in the editor's own padding, so neither
              // a host's overflow nor a docs frame clips it.
              (preset === 'blocks' || emphasis !== 'subtler') &&
                (blockHandle.canAdd
                  ? '[--editor-grip-room:--spacing(15)]'
                  : '[--editor-grip-room:--spacing(10)]'),
              // On a phone, only the grip's room at the start, in a subtler
              // editor too, as the page may clip it; its target may overlap.
              'max-sm:[--editor-grip-room:--spacing(8)] pointer-coarse:[--editor-grip-room:--spacing(8)]',
              'ps-(--editor-grip-room)'
            )
        )
      },
      handleDOMEvents: {
        // ProseMirror draws its selection only while focused, so a press that
        // also focuses the page gets the browser's caret, and a click on the
        // node already selected, such as a leading image, would change nothing.
        mousedown: (view) => {
          const { selection } = view.state
          if (
            view.editable &&
            !view.hasFocus() &&
            selection instanceof NodeSelection
          ) {
            view.focus()
          }
          return false
        }
      },
      handleKeyDown: (view, event) => {
        if (!event.altKey || event.key !== 'F10') return false
        // The selection menu is in the document only while it shows.
        const target = bubbleMenuRef.current?.isConnected
          ? bubbleMenuRef.current
          : selectedNodeType(view.state)
            ? nodeToolbarRef.current
            : selectedTable(view.state)
              ? tableToolbarRef.current
              : toolbarRef.current
        if (!target && toolbarModeRef.current === 'floating') {
          return openBubbleMenuRef.current?.() ?? false
        }
        const firstEnabled = target?.querySelector<HTMLElement>(
          'button:not([aria-disabled="true"])'
        )
        firstEnabled?.focus()
        return Boolean(firstEnabled)
      }
    },
    // ProseMirror starts at the doc's first selectable place, which selects a
    // leading image or embed, ring and all, before anyone touches it.
    onCreate: ({ editor: created }) => {
      const { state } = created
      const firstText = Selection.findFrom(state.doc.resolve(0), 1, true)
      if (!firstText || state.selection.eq(firstText)) return
      created.view.dispatch(
        state.tr.setSelection(firstText).setMeta('addToHistory', false)
      )
    },
    onUpdate: ({ editor: updated }) =>
      onValueChange?.(currentValue(updated, preset))
  })

  const blankEmail = useEditorState({
    editor,
    selector: ({ editor: current }) =>
      Boolean(current?.isEditable && holdsOnlyAnEmptyLine(current.state.doc))
  })

  const leftOut = !takesBlocks(preset) && Boolean(extensionsProp?.length)
  const taken = (takesBlocks(preset) ? (extensionsProp ?? []) : [])
    .filter(({ node }) => presetTakes(preset, node.name))
    .map(({ node }) => node.name)
    .join(', ')
  const holding = blocks
    .map(({ node }) => node.name)
    .filter((name) => {
      const type = schema.nodes[name]
      return !type?.isBlock || !type.isLeaf
    })
    .join(', ')
  const blockNames = (list: readonly EditorBlock[]) =>
    list.map(({ node }) => node.name).join()
  const changed =
    blockNames(blocksFor(preset, extensionsProp)) !== blockNames(appBlocks)
  useEffect(() => {
    if (!isDev()) return
    if (holding) {
      console.warn(
        `Editor: ${holding} must be a block holding no content, as an app's block saves only its attrs.`
      )
    }
    if (changed) {
      console.warn(
        "Editor: the editor reads extensions once, when it's created, so it keeps the blocks it started with. Give it a new key to change them."
      )
    }
    if (leftOut) {
      console.warn(
        `Editor: extensions are for the blocks and email presets, so the "${preset}" editor leaves them out.`
      )
    }
    if (taken) {
      console.warn(
        `Editor: the ${preset} preset already has ${taken}, so the editor leaves out the extensions of that name.`
      )
    }
  }, [leftOut, preset, taken, holding, changed])

  useEffect(() => {
    if (presetProp && storedPreset && presetProp !== storedPreset && isDev()) {
      console.warn(
        `Editor: the value's preset "${storedPreset}" isn't the preset prop "${presetProp}", so it's read as "${presetProp}", dropping what that preset can't hold.`
      )
    }
  }, [presetProp, storedPreset])

  useEffect(() => {
    if (!editor) return
    editor.setEditable(editable, false)
    // useEditorState hears only of transactions, so its isEditable reads
    // would keep the old value.
    editor.view.dispatch(editor.state.tr.setMeta('addToHistory', false))
  }, [editor, editable])

  useEffect(() => {
    toolbarModeRef.current = toolbar
  }, [toolbar])

  // Loaded ahead, so a template's tile isn't blank the first time `/` opens.
  const thumbnails = sections
    .flatMap(sectionInsertItems)
    .flatMap(({ thumbnail }) => (thumbnail ? [thumbnail] : []))
    .join('\n')
  useEffect(() => {
    for (const thumbnail of thumbnails.split('\n')) {
      if (thumbnail) new Image().src = thumbnail
    }
  }, [thumbnails])

  useEffect(() => {
    editorRef.current = editor
  }, [editor])

  useEffect(() => {
    uploadRef.current = onUploadImage
    providersRef.current = embedProviders
    variablesRef.current = variables
  }, [onUploadImage, embedProviders, variables])

  useEffect(() => {
    placeholderRef.current = placeholder
    // An empty transaction redraws the placeholder decoration.
    editor?.view.dispatch(editor.state.tr)
  }, [editor, placeholder])

  useEffect(() => {
    if (!editor || !valueDoc || holdsDoc(editor, readableDoc, holdsBlocks)) {
      return
    }
    editor
      .chain()
      .setMeta(LOAD_VALUE, true)
      .setContent(readableDoc, { emitUpdate: false })
      .run()
    if (preset === 'email') {
      const { state, view } = editor
      view.dispatch(
        withPreheader(state.tr, readableDoc.attrs?.preheader)
          .setMeta('preventUpdate', true)
          .setMeta('addToHistory', false)
      )
    }
    // The blocks preset gives each block without an id one as it's set.
    if (presetKeepsBlockIds(preset) && !holdsDoc(editor, readableDoc)) {
      onValueChange?.(currentValue(editor, preset))
    }
  }, [editor, valueDoc, readableDoc, preset, onValueChange])

  function importSource(source = '') {
    if (!editor?.isEditable) return
    setImporting(({ count }) => ({ open: true, source, count: count + 1 }))
  }
  const previewClosed = useRef(false)
  // The canvas shows again only on the render after Preview closes.
  useEffect(() => {
    if (previewing || !previewClosed.current || !editor) return
    previewClosed.current = false
    focusEditor(editor)
  }, [previewing, editor])
  const openPreview =
    preset === 'email' && onRenderPreview
      ? () => {
          if (!editor) return
          setPreviewing(currentValue(editor, preset))
        }
      : undefined
  const preview =
    previewing && onRenderPreview ? (
      <EditorPreview
        value={previewing}
        inbox={{
          sender,
          subject,
          preheader: preheaderOf(previewing.doc.attrs?.preheader)
        }}
        recipients={previewRecipients}
        onRenderPreview={onRenderPreview}
        onSendTest={onSendTest}
        onClose={() => {
          previewClosed.current = true
          setPreviewing(null)
        }}
      />
    ) : null
  const canUpload = Boolean(onUploadImage) && holdsImages
  // From the keyboard, the node stays selected as they close, as a block does.
  const editNodeSettings = (name: string, fromKeyboard = false) => {
    if (!editor?.isEditable || !editor.schema.nodes[name]) return
    // A frozen node has nothing to set, however its settings are reached.
    const { doc, selection } = editor.state
    if (frozenAt(doc, selection.from)) return
    setKeepNodeSelected(fromKeyboard)
    if (name === 'image') {
      setAddingImage(false)
      setEditingImage(true)
    }
    if (name === 'embed') setEditingEmbed(true)
    if (name === 'button') setEditingButton(true)
  }
  const ui = {
    editLink: () => {
      if (editor?.isEditable && editor.schema.marks.link) {
        setEditingLink(true)
      }
    },
    editAlt: () => editNodeSettings('image'),
    editEmbed: () => editNodeSettings('embed'),
    editButton: () => editNodeSettings('button'),
    editVariable: () => {
      if (editor?.isEditable) setEditingVariable(true)
    },
    // From a link, or an upload with onUploadImage.
    pickImage: holdsImages
      ? () => {
          if (!editor?.isEditable) return
          // Adds one, even with an image selected.
          setKeepNodeSelected(false)
          setAddingImage(true)
          setEditingImage(true)
        }
      : undefined,
    replaceImage: canUpload ? pickReplacement : undefined,
    importSource: preset === 'email' ? importSource : undefined,
    preview: openPreview
  }
  useEffect(() => {
    uiRef.current = ui
    editNodeSettingsRef.current = editNodeSettings
  })
  const openDrawer = (group?: string) => {
    setDrawerStart(group)
    setAddingBlocks(true)
  }
  // Sections lead, as the quickest way to a whole email.
  const drawerItems =
    blockHandle?.canAdd || sections.length > 0
      ? [
          ...(preset === 'email' ? emailSections(variables) : []),
          ...presetItems.filter((item) => item.available?.(ui) ?? true)
        ]
      : []

  return (
    <EditorContext
      value={{
        editor,
        preset,
        size,
        emphasis,
        contentId,
        toolbar,
        pinnable,
        setToolbar: (next) => {
          setToolbar(next)
          // The toolbar that held focus goes, so the text takes it.
          if (editor) focusEditor(editor)
        },
        toolbarExtras,
        setToolbarExtras,
        openBubbleMenuRef,
        toolbarRef,
        bubbleMenuRef,
        ...ui,
        openBlocks: drawerItems.length > 0 ? () => openDrawer() : undefined,
        openPreview,
        preview,
        preheader:
          preset === 'email' && editor ? (
            // Inset as the canvas's text is, so the two start together, and
            // as far above the canvas as the canvas is from the frame's foot.
            <EditorPreheader editor={editor} className='px-6 py-3' />
          ) : null,
        hasSettings: hasAnySettings,
        frameBlock: (props, view) => {
          const block = appBlockByName[props.node.type.name]
          return block ? (
            <EditorBlockFrame block={block} view={props}>
              {view}
            </EditorBlockFrame>
          ) : (
            view
          )
        },
        editSettingsAt,
        editingItem: editingSettings ? editingItem : null,
        editingLink,
        embedProviders,
        variables,
        TiptapContent,
        ToolbarEngine: EditorToolbarEngine,
        BubbleMenuEngine: EditorBubbleMenuEngine
      }}
    >
      <div
        data-slot='editor'
        data-preset={preset}
        data-previewing={preview ? '' : undefined}
        data-emphasis={emphasis}
        style={preset === 'email' ? emailCanvasStyle(theme) : undefined}
        aria-invalid={field.invalid || undefined}
        data-disabled={disabled ? '' : undefined}
        className={cn(
          // A grid or flex parent would otherwise grow to the toolbar's full row on a phone.
          'flex w-full min-w-0 flex-col rounded-lg',
          EDITOR_FRAME[emphasis],
          EDITOR_MIN_HEIGHT[size],
          EDITOR_TOOLBAR_HEIGHT[size],
          className
        )}
      >
        {children ?? (
          <>
            <EditorToolbarEngine />
            <EditorContent />
            <EditorBubbleMenuEngine />
          </>
        )}
        {editor ? (
          <EditorNodeToolbar
            editor={editor}
            size={size}
            ui={ui}
            toolbarRef={nodeToolbarRef}
          />
        ) : null}
        {editor && blockHandle ? (
          <EditorBlockHandle
            editor={editor}
            openMenuRef={openBlockMenuRef}
            containers={blockHandle.containers}
            canAdd={blockHandle.canAdd}
            appLabels={blockLabels}
            hasSettings={hasAnySettings}
            onSettings={editSettingsAt}
          />
        ) : null}
        {editor && blockHandle && drawerItems.length > 0 ? (
          <EditorBlocksDrawer
            editor={editor}
            open={addingBlocks}
            onOpenChange={setAddingBlocks}
            items={drawerItems}
            ui={ui}
            containers={blockHandle.containers}
            startAt={drawerStart}
          />
        ) : null}
        {preset === 'email' && blankEmail ? (
          <EditorEmailStart
            onSections={() => openDrawer('Sections')}
            onBlocks={() => openDrawer('Text')}
            onImport={() => importSource()}
          />
        ) : null}
        {editor ? (
          <EditorInsertMenu
            editor={editor}
            state={insertMenu}
            id={`${contentId}-insert`}
            label='Insert'
          />
        ) : null}
        {editor ? (
          <EditorInsertMenu
            editor={editor}
            state={mergeTagMenu}
            id={`${contentId}-merge-tags`}
            label='Merge tags'
          />
        ) : null}
        {editor?.schema.nodes.table ? (
          <EditorTableToolbar
            editor={editor}
            size={size}
            ui={ui}
            toolbarRef={tableToolbarRef}
          />
        ) : null}
        <EditorLinkPopover
          editor={editor}
          open={editingLink}
          onOpenChange={setEditingLink}
        />
        <EditorImagePopover
          editor={editor}
          open={editingImage}
          onOpenChange={setEditingImage}
          adding={addingImage}
          pickFile={canUpload ? () => fileInputRef.current?.click() : undefined}
          replaceFile={canUpload ? pickReplacement : undefined}
          keepSelected={keepNodeSelected}
        />
        <EditorButtonPopover
          editor={editor}
          open={editingButton}
          onOpenChange={setEditingButton}
          keepSelected={keepNodeSelected}
        />
        <EditorBlockSettings
          editor={editor}
          open={editingSettings}
          onOpenChange={setEditingSettings}
          blocks={blockSettings}
          focusSetting={focusSetting}
          focusElement={focusElement}
          keepSelected={keepSelected}
          editingItem={editingItem}
          onEditingItemChange={setEditingItem}
          uploadImage={canUpload ? onUploadImage : undefined}
        />
        <EditorVariablePopover
          editor={editor}
          open={editingVariable}
          onOpenChange={setEditingVariable}
        />
        <EditorEmbedPopover
          editor={editor}
          providers={embedProviders}
          resolveUrl={resolveUrl}
          open={editingEmbed}
          onOpenChange={setEditingEmbed}
          keepSelected={keepNodeSelected}
        />
        {preset === 'email' ? (
          <EditorImportDialog
            editor={editor}
            request={importing}
            onClose={() =>
              setImporting((request) => ({ ...request, open: false }))
            }
            variables={variables}
            embedProviders={embedProviders}
          />
        ) : null}
        {(uploadError || unreadable) && !field.fieldId ? (
          // In a Field, Field.ErrorText shows it instead.
          <p
            role='alert'
            className='px-2 pb-2 text-sm text-subtle intent-danger'
          >
            {uploadError ?? UNREADABLE}
          </p>
        ) : null}
        {canUpload ? (
          <>
            <input
              ref={fileInputRef}
              type='file'
              accept='image/*'
              multiple
              hidden
              aria-label='Image file'
              onChange={(event) => {
                const files = imageFiles(event.currentTarget.files)
                if (editor && files.length > 0) {
                  uploadImages(
                    editor.view,
                    files,
                    editor.state.selection.from,
                    uploads
                  )
                }
                event.currentTarget.value = ''
              }}
            />
            <input
              ref={replaceInputRef}
              type='file'
              accept='image/*'
              hidden
              aria-label='Replacement image file'
              onChange={(event) => {
                const [file] = imageFiles(event.currentTarget.files)
                const at = replacingRef.current
                const onImage =
                  at !== null &&
                  editor?.state.doc.nodeAt(at)?.type.name === 'image'
                if (file && onImage)
                  replaceImage(editor.view, file, at, uploads)
                event.currentTarget.value = ''
              }}
            />
          </>
        ) : null}
        {name ? (
          <FormValue
            editor={editor}
            name={name}
            preset={preset}
            disabled={disabled}
            unreadDoc={unreadable ? shownDoc : null}
          />
        ) : null}
      </div>
    </EditorContext>
  )
}
