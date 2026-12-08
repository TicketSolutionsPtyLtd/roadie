import type { Icon } from '@phosphor-icons/react'
import {
  ArrowClockwiseIcon,
  ArrowCounterClockwiseIcon,
  ColumnsPlusLeftIcon,
  ColumnsPlusRightIcon,
  EyeIcon,
  FileCodeIcon,
  FilmStripIcon,
  ImageIcon,
  LinkIcon,
  ListBulletsIcon,
  ListNumbersIcon,
  MinusIcon,
  PencilSimpleIcon,
  RowsPlusBottomIcon,
  RowsPlusTopIcon,
  SlidersHorizontalIcon,
  SquareSplitVerticalIcon,
  SwapIcon,
  TableIcon,
  TextAlignCenterIcon,
  TextBIcon,
  TextItalicIcon,
  TextUnderlineIcon,
  TrashIcon
} from '@phosphor-icons/react'
import type { Editor } from '@tiptap/react'

import type { Preset } from '../schema'
import {
  COLUMN_COUNTS,
  type ColumnsLook,
  columnsLook
} from '../schema/emailAttrs'
import { HEADING_LEVELS } from '../schema/headings'
import { selectedColumns, setColumnCount } from './emailEditing'
import { hasHeaderRow, leavesAColumn, leavesARow, selectedTable } from './table'

/** What a control can open in the editor's own UI. */
export type EditorControlUi = {
  editLink: () => void
  /** Opens the embed editor, on the selected embed if there is one. */
  editEmbed: () => void
  pickImage: (() => void) | undefined
  /** Opens the selected image's settings: its link, alt text and look. */
  editAlt: () => void
  /** Opens the file picker to replace the selected image, or undefined without `onUploadImage`. */
  replaceImage: (() => void) | undefined
  /** Opens the button's settings at the selection, or adds a button from its link. */
  editButton: () => void
  /** Opens the editor of the selected merge tag. */
  editVariable: () => void
  /** Opens the import of an email's HTML or MJML, in the email preset. */
  importSource?: (source?: string) => void
  /** Opens the selected block's settings, while it has any. */
  editSettings?: () => void
  /** Shows the email as it sends, in the email preset with `onRenderPreview`. */
  preview?: () => void
}

export type EditorControl = {
  label: string
  icon: Icon
  /** Kbd keys, such as `['mod', 'b']`. */
  shortcut?: readonly string[]
  run: (editor: Editor, ui: EditorControlUi) => void
  /** Makes the control a toggle, pressed while this holds. */
  pressed?: (editor: Editor) => boolean
  enabled?: (editor: Editor) => boolean
  /** Shows the control only while this holds, such as with an upload handler. */
  available?: (ui: EditorControlUi) => boolean
}

export const SEPARATOR = 'separator'

/** One choice in the block type menu. */
export type EditorBlockType = {
  label: string
  shortcut?: readonly string[]
  /** Whether the caret's block is this type. */
  active: (editor: Editor) => boolean
  run: (editor: Editor) => void
}

export type EditorBlockMenu = {
  kind: 'blockMenu'
  label: string
  types: readonly EditorBlockType[]
  /** The trigger's text when no type is active. */
  fallback?: (editor: Editor) => string
}

/** Toggles of which one at most is pressed, sharing one sliding fill. */
export type EditorChoiceGroup = {
  kind: 'choice'
  label: string
  controls: readonly EditorControl[]
}

export type EditorToolbarItem =
  | EditorControl
  | EditorBlockMenu
  | EditorChoiceGroup
  | typeof SEPARATOR

const bold: EditorControl = {
  label: 'Bold',
  icon: TextBIcon,
  shortcut: ['mod', 'b'],
  run: (editor) => editor.chain().focus().toggleBold().run(),
  pressed: (editor) => editor.isActive('bold')
}

const italic: EditorControl = {
  label: 'Italic',
  icon: TextItalicIcon,
  shortcut: ['mod', 'i'],
  run: (editor) => editor.chain().focus().toggleItalic().run(),
  pressed: (editor) => editor.isActive('italic')
}

const underline: EditorControl = {
  label: 'Underline',
  icon: TextUnderlineIcon,
  shortcut: ['mod', 'u'],
  run: (editor) => editor.chain().focus().toggleUnderline().run(),
  pressed: (editor) => editor.isActive('underline')
}

export const link: EditorControl = {
  label: 'Link',
  icon: LinkIcon,
  shortcut: ['mod', 'k'],
  run: (_editor, { editLink }) => editLink(),
  pressed: (editor) => editor.isActive('link')
}

const bulletList: EditorControl = {
  label: 'Bulleted list',
  icon: ListBulletsIcon,
  shortcut: ['mod', 'shift', '8'],
  run: (editor) => editor.chain().focus().toggleBulletList().run(),
  pressed: (editor) => editor.isActive('bulletList')
}

const orderedList: EditorControl = {
  label: 'Numbered list',
  icon: ListNumbersIcon,
  shortcut: ['mod', 'shift', '7'],
  run: (editor) => editor.chain().focus().toggleOrderedList().run(),
  pressed: (editor) => editor.isActive('orderedList')
}

const lists: EditorChoiceGroup = {
  kind: 'choice',
  label: 'List',
  controls: [bulletList, orderedList]
}

export const undo: EditorControl = {
  label: 'Undo',
  icon: ArrowCounterClockwiseIcon,
  shortcut: ['mod', 'z'],
  run: (editor) => editor.chain().focus().undo().run(),
  enabled: (editor) => editor.can().undo()
}

export const redo: EditorControl = {
  label: 'Redo',
  icon: ArrowClockwiseIcon,
  shortcut: ['mod', 'shift', 'z'],
  run: (editor) => editor.chain().focus().redo().run(),
  enabled: (editor) => editor.can().redo()
}

const divider: EditorControl = {
  label: 'Divider',
  icon: MinusIcon,
  run: (editor) => editor.chain().focus().setHorizontalRule().run(),
  enabled: (editor) => editor.can().setHorizontalRule()
}

const image: EditorControl = {
  label: 'Image',
  icon: ImageIcon,
  run: (_editor, { pickImage }) => pickImage?.(),
  available: ({ pickImage }) => Boolean(pickImage)
}

const embed: EditorControl = {
  label: 'Embed',
  icon: FilmStripIcon,
  run: (_editor, { editEmbed }) => editEmbed(),
  enabled: (editor) => editor.can().setEmbed({ provider: '', id: '' })
}

const NEW_TABLE = { rows: 3, cols: 3, withHeaderRow: true }

const table: EditorControl = {
  label: 'Table',
  icon: TableIcon,
  run: (editor) => editor.chain().focus().insertTable(NEW_TABLE).run(),
  // A cell holds only paragraphs, so a table never goes in one.
  enabled: (editor) =>
    !selectedTable(editor.state) && editor.can().insertTable(NEW_TABLE)
}

const headings: EditorBlockType[] = HEADING_LEVELS.map((level) => ({
  label: `Heading ${level}`,
  shortcut: ['mod', 'alt', String(level)],
  active: (editor) => editor.isActive('heading', { level }),
  run: (editor) => editor.chain().focus().setHeading({ level }).run()
}))

const quote: EditorBlockType = {
  label: 'Quote',
  shortcut: ['mod', 'shift', 'b'],
  active: (editor) => editor.isActive('blockquote'),
  run: (editor) => {
    const chain = editor.chain().focus().setParagraph()
    if (!editor.isActive('blockquote')) chain.wrapIn('blockquote')
    chain.run()
  }
}

const paragraph: EditorBlockType = {
  label: 'Paragraph',
  shortcut: ['mod', 'alt', '0'],
  active: (editor) =>
    editor.isActive('paragraph') && !editor.isActive('blockquote'),
  run: (editor) => {
    const chain = editor.chain().focus().setParagraph()
    if (editor.isActive('blockquote')) chain.lift('blockquote')
    chain.run()
  }
}

const blockType: EditorBlockMenu = {
  kind: 'blockMenu',
  label: 'Block type',
  types: [paragraph, ...headings, quote]
}

const basicControls = [bold, italic, underline, link, SEPARATOR, lists] as const

const history = [undo, redo] as const

const inserts = [divider, image, embed, table] as const

export const importSource: EditorControl = {
  label: 'Import HTML or MJML',
  icon: FileCodeIcon,
  run: (_editor, ui) => ui.importSource?.(),
  available: (ui) => Boolean(ui.importSource)
}

export const preview: EditorControl = {
  label: 'Preview',
  icon: EyeIcon,
  run: (_editor, ui) => ui.preview?.(),
  available: (ui) => Boolean(ui.preview)
}

// Sets each paragraph the selection touches to body size or small, and
// turns a heading or a list's line into one first, as `setParagraph` lifts
// a line out of its list. A list's lines that stay, beside a heading the
// selection turns, keep the list's size, as they keep its alignment.
const textSizeType = (
  label: string,
  size: 'small' | undefined
): EditorBlockType => ({
  label,
  active: (editor) =>
    editor.isActive('paragraph') &&
    !editor.isActive('blockquote') &&
    (size
      ? editor.isActive('paragraph', { size })
      : !editor.isActive('paragraph', { size: 'small' })),
  run: (editor) =>
    editor
      .chain()
      .focus()
      .setParagraph()
      .command(({ tr }) => {
        const { from, to } = tr.selection
        tr.doc.nodesBetween(from, to, (node, pos, parent) => {
          if (
            node.type.name === 'paragraph' &&
            parent?.type.name !== 'listItem'
          ) {
            tr.setNodeAttribute(pos, 'size', size)
          }
        })
        return true
      })
      .run()
})

const emailBlockType = {
  ...blockType,
  types: [
    { ...textSizeType('Paragraph', undefined), shortcut: paragraph.shortcut },
    textSizeType('Small text', 'small'),
    ...headings
  ]
}

const centredBlock = (editor: Editor) =>
  editor.isActive('paragraph', { align: 'center' }) ||
  editor.isActive('heading', { align: 'center' })

// A heading or paragraph, as a list's lines take its alignment from the list.
const centre: EditorControl = {
  label: 'Centre',
  icon: TextAlignCenterIcon,
  run: (editor) => {
    const align = centredBlock(editor) ? undefined : 'center'
    editor
      .chain()
      .focus()
      .command(({ tr }) => {
        const { from, to } = tr.selection
        tr.doc.nodesBetween(from, to, (node, pos, parent) => {
          const text =
            node.type.name === 'paragraph' || node.type.name === 'heading'
          if (text && parent?.type.name !== 'listItem') {
            tr.setNodeAttribute(pos, 'align', align)
          }
        })
        return true
      })
      .run()
  },
  pressed: centredBlock,
  enabled: (editor) =>
    !editor.isActive('listItem') &&
    (editor.isActive('paragraph') || editor.isActive('heading'))
}

/** The text controls, which the floating toolbar shows over a selection. */
export const floatingControls: Record<Preset, readonly EditorToolbarItem[]> = {
  basic: basicControls,
  rich: [blockType, SEPARATOR, ...basicControls],
  blocks: [blockType, SEPARATOR, ...basicControls],
  email: [emailBlockType, SEPARATOR, ...basicControls, SEPARATOR, centre]
}

/**
 * The docked bar's controls the floating toolbar puts in its … menu. Undo
 * shows on the toolbar itself, whenever there's something to undo.
 */
export const overflowControls: Record<Preset, readonly EditorControl[]> = {
  basic: [redo],
  rich: [...inserts, redo],
  blocks: [...inserts, redo],
  email: [preview, importSource, redo]
}

// Each preset lists only controls for extensions it holds.
export const presetControls: Record<Preset, readonly EditorToolbarItem[]> = {
  basic: [...floatingControls.basic, SEPARATOR, ...history],
  rich: [
    ...floatingControls.rich,
    SEPARATOR,
    ...inserts,
    SEPARATOR,
    ...history
  ],
  blocks: [
    ...floatingControls.blocks,
    SEPARATOR,
    ...inserts,
    SEPARATOR,
    ...history
  ],
  // Preview has its own labelled button at the bar's end, and Import sits
  // in More, so the bar holds only editing controls.
  email: [...floatingControls.email, SEPARATOR, ...history]
}

/** The docked bar's controls that only ever show in its More menu. */
export const moreControls: Record<Preset, readonly EditorControl[]> = {
  basic: [],
  rich: [],
  blocks: [],
  email: [importSource]
}

const imageSettings: EditorControl = {
  label: 'Image settings',
  icon: SlidersHorizontalIcon,
  run: (_editor, { editAlt }) => editAlt()
}

const replaceImage: EditorControl = {
  label: 'Replace image',
  icon: SwapIcon,
  run: (_editor, { replaceImage: replace }) => replace?.(),
  available: ({ replaceImage: replace }) => Boolean(replace)
}

const embedSettings: EditorControl = {
  label: 'Embed settings',
  icon: SlidersHorizontalIcon,
  run: (_editor, { editEmbed }) => editEmbed()
}

function remove(label: string): EditorControl {
  return {
    label,
    icon: TrashIcon,
    run: (editor) => editor.chain().focus().deleteSelection().run()
  }
}

/** A phone's bar's way to a selected block's settings. */
export const blockSettings: EditorControl = {
  label: 'Settings',
  icon: SlidersHorizontalIcon,
  run: (_editor, { editSettings }) => editSettings?.(),
  available: ({ editSettings }) => Boolean(editSettings)
}

const editButton: EditorControl = {
  label: 'Button settings',
  icon: SlidersHorizontalIcon,
  run: (_editor, { editButton }) => editButton()
}

const editMergeTag: EditorControl = {
  label: 'Edit merge tag',
  icon: PencilSimpleIcon,
  run: (_editor, { editVariable }) => editVariable()
}

const removeButton: EditorControl = {
  label: 'Remove button',
  icon: TrashIcon,
  run: (editor) => editor.chain().focus().deleteNode('button').run()
}

/** Named spacer heights, in pixels within the spacer's 8 to 160. */
const SPACER_HEIGHTS = [
  ['Small', 16],
  ['Medium', 32],
  ['Large', 64],
  ['Extra large', 96]
] as const

const spacerHeightOf = (editor: Editor): unknown =>
  editor.getAttributes('spacer').height

const spacerHeight: EditorBlockMenu = {
  kind: 'blockMenu',
  label: 'Height',
  types: SPACER_HEIGHTS.map(([name, height]) => ({
    label: `${name} (${height}px)`,
    active: (editor) => spacerHeightOf(editor) === height,
    run: (editor) =>
      editor.chain().focus().updateAttributes('spacer', { height }).run()
  })),
  fallback: (editor) => `${String(spacerHeightOf(editor))}px`
}

const columnCount: EditorBlockMenu = {
  kind: 'blockMenu',
  label: 'Columns',
  types: COLUMN_COUNTS.map((count) => ({
    label: `${count} columns`,
    active: (editor) =>
      selectedColumns(editor.state)?.node.childCount === count,
    run: (editor) => editor.chain().focus().command(setColumnCount(count)).run()
  }))
}

const selectedLook = (editor: Editor) =>
  columnsLook(selectedColumns(editor.state)?.node.attrs)

function setColumnsLook(look: ColumnsLook) {
  return (editor: Editor) =>
    editor
      .chain()
      .focus()
      .command(({ tr }) => {
        const found = selectedColumns(tr)
        if (!found) return false
        for (const [name, value] of Object.entries(look)) {
          tr.setNodeAttribute(found.pos, name, value)
        }
        return true
      })
      .run()
}

const COLUMN_LAYOUTS = [
  ['Equal', undefined],
  ['Wide left (2:1)', 'wide-left'],
  ['Wide right (1:2)', 'wide-right']
] as const

const columnLayout: EditorBlockMenu = {
  kind: 'blockMenu',
  label: 'Layout',
  types: COLUMN_LAYOUTS.map(([label, layout]) => ({
    label,
    active: (editor) => selectedLook(editor).layout === layout,
    run: setColumnsLook({ layout })
  }))
}

const STACKS = [
  ['Left first', undefined],
  ['Right first', 'reverse']
] as const

const columnStack: EditorBlockMenu = {
  kind: 'blockMenu',
  label: 'Stack on phone',
  types: STACKS.map(([label, stack]) => ({
    label,
    active: (editor) => selectedLook(editor).stack === stack,
    run: setColumnsLook({ stack })
  }))
}

export type EditorNodeType =
  | 'image'
  | 'embed'
  | 'spacer'
  | 'button'
  | 'columns'
  | 'variable'

export type EditorNodeItem = EditorControl | EditorBlockMenu

/** The actions in the toolbar of the node the selection is on or in. */
export const nodeControls: Record<EditorNodeType, readonly EditorNodeItem[]> = {
  image: [imageSettings, replaceImage, remove('Remove image')],
  embed: [embedSettings, remove('Remove embed')],
  spacer: [spacerHeight, remove('Remove spacer')],
  button: [editButton, removeButton],
  columns: [columnCount, columnLayout, columnStack],
  variable: [editMergeTag, remove('Remove merge tag')]
}

type TableCommand =
  | 'addRowBefore'
  | 'addRowAfter'
  | 'addColumnBefore'
  | 'addColumnAfter'
  | 'deleteRow'
  | 'deleteColumn'
  | 'deleteTable'

function tableAction(
  label: string,
  icon: Icon,
  command: TableCommand,
  enabled: EditorControl['enabled'] = (editor) => editor.can()[command]()
): EditorControl {
  return {
    label,
    icon,
    run: (editor) => editor.chain().focus()[command]().run(),
    enabled
  }
}

const headerRow: EditorControl = {
  label: 'Header row',
  icon: SquareSplitVerticalIcon,
  run: (editor) => editor.chain().focus().toggleHeaderRow().run(),
  pressed: (editor) => hasHeaderRow(editor.state)
}

/** A menu item, in the danger intent when it deletes. */
export type EditorTableAction = EditorControl & { intent?: 'danger' }

/** A toolbar button that opens a menu of a row's or a column's actions. */
export type EditorTableMenu = {
  kind: 'tableMenu'
  label: string
  items: readonly (EditorTableAction | typeof SEPARATOR)[]
}

export type EditorTableItem = EditorControl | EditorTableMenu | typeof SEPARATOR

// Phosphor has no remove-row or remove-column icon, so these delete from a
// labelled menu rather than an icon button.
const rowMenu: EditorTableMenu = {
  kind: 'tableMenu',
  label: 'Row',
  items: [
    tableAction('Insert above', RowsPlusTopIcon, 'addRowBefore'),
    tableAction('Insert below', RowsPlusBottomIcon, 'addRowAfter'),
    SEPARATOR,
    {
      ...tableAction('Delete row', TrashIcon, 'deleteRow', ({ state }) =>
        leavesARow(state)
      ),
      intent: 'danger'
    }
  ]
}

const columnMenu: EditorTableMenu = {
  kind: 'tableMenu',
  label: 'Column',
  items: [
    tableAction('Insert before', ColumnsPlusLeftIcon, 'addColumnBefore'),
    tableAction('Insert after', ColumnsPlusRightIcon, 'addColumnAfter'),
    SEPARATOR,
    {
      ...tableAction('Delete column', TrashIcon, 'deleteColumn', ({ state }) =>
        leavesAColumn(state)
      ),
      intent: 'danger'
    }
  ]
}

/** The actions in the toolbar of the table holding the selection. */
export const tableControls: readonly EditorTableItem[] = [
  rowMenu,
  columnMenu,
  SEPARATOR,
  headerRow,
  SEPARATOR,
  tableAction('Delete table', TrashIcon, 'deleteTable')
]

const ARIA_KEY_NAMES: Record<string, string> = { shift: 'Shift', alt: 'Alt' }

/** Kbd keys as `aria-keyshortcuts`, with Mod resolved as ProseMirror does. */
export function ariaKeyShortcuts(keys: readonly string[]) {
  const mod = /Mac|iP(hone|[oa]d)/.test(navigator.platform) ? 'Meta' : 'Control'
  return keys
    .map((key) =>
      key === 'mod' ? mod : (ARIA_KEY_NAMES[key] ?? key.toUpperCase())
    )
    .join('+')
}
