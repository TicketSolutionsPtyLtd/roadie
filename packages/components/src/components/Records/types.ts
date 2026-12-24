import type { ReactNode } from 'react'

import type {
  RecordField,
  RecordOption,
  RecordQuery,
  RecordSelection,
  RecordView,
  RecordsRequest
} from '@oztix/roadie-core/records'

import type { RecordsInstance } from './useRecords'

/** A record field, with what Records shows it by. */
export type RecordsField = RecordField & {
  /** Marks the field's suggestions in `Records.Search`. Pass a bold Phosphor icon; it is sized for you. Defaults to one for the field's type. */
  icon?: ReactNode
  /** Content under each group's title when a list groups by this field, such as a milestone's dates and links, at any level. */
  groupHeading?: (group: RecordGroupHeading) => ReactNode
  /**
   * Finds the options that match typed text, for an option or location field
   * whose values live elsewhere, such as an event. `Records.Search` calls it
   * once typing pauses, and with empty text for what to offer first. Give the
   * field no `options`.
   */
  loadOptions?: RecordOptionLoader
  /** Names ids the list holds, for chips and values, in one call for all those shown. Leave out an id you can't name. */
  resolveLabels?: RecordLabelResolver
}

/** Options for typed text. `signal` aborts once a later search replaces it. */
export type RecordOptionLoader = (
  text: string,
  options: { signal: AbortSignal }
) => readonly RecordOption[] | Promise<readonly RecordOption[]>

/** The options these values name. `signal` aborts once the list unmounts. */
export type RecordLabelResolver = (
  values: readonly string[],
  options: { signal: AbortSignal }
) => readonly RecordOption[] | Promise<readonly RecordOption[]>

/** The group `RecordsField.groupHeading` draws content for. */
export type RecordGroupHeading = {
  /** The option's value, or null for "No <field>". */
  value: string | null
  /** The group's title, such as "No status" for no value. */
  label: string
  /** Records in the group: all that match when a list has them in memory, those loaded so far when it groups on a server, else those on the page. */
  count: number
}

export type RecordName = { one: string; other: string }

/** A view to start from: any part left out takes its default. */
export type RecordViewDefaults = Omit<Partial<RecordView>, 'query'> & {
  query?: Partial<RecordQuery>
}

/** A row on the current page, with the id `getRowId` gave it. */
export type RecordsRow<Row> = { id: string; row: Row }

/** Asks before running. Danger actions confirm by default, and any action given an object confirms. `false` skips it. */
export type RecordsActionConfirm =
  | false
  | { title?: string; description?: string; confirmLabel?: string }

/** What an action acts on, taken when it runs. */
export type RecordsActionContext = {
  /** The applied query, with the page's `scope` first. */
  query: RecordQuery
  /** The query resolved for a server, with no paging, as it means every record that matches. POST it to act on the server. */
  request: RecordsRequest
  timeZone: string
  /** The moment relative dates in `request` resolved against. */
  now: Date
}

/** Acts on the selected records. */
export type RecordsBulkAction = {
  label: string
  icon?: ReactNode
  intent?: 'danger'
  confirm?: RecordsActionConfirm
  /**
   * Turns the action off for a selection it can't take, such as "Compare up to
   * 4 events". A string that says why disables it and shows as the reason. `count` is how
   * many records are selected, every match included.
   */
  disabled?: (selection: RecordSelection, count: number) => string | false
  /** Gets the selection, narrowed to records the search and filters still match, with the query and request it was taken against. */
  onAction: (
    context: RecordsActionContext & { selection: RecordSelection }
  ) => void | Promise<void>
}

/** Acts on everything the search and filters match, with nothing selected, such as an export. */
export type RecordsAction<Row extends object = object> = {
  label: string
  icon?: ReactNode
  intent?: 'danger'
  confirm?: RecordsActionConfirm
  /** Gets the query and request to act on, and the records. */
  onAction: (
    context: RecordsActionContext & { records: RecordsInstance<Row> }
  ) => void | Promise<void>
}

/** Range mode's loading state, which a layout reads to render records at their index. */
export type RecordsRangeState<Row = object> = {
  /** What the loaded records belong to: the search, filters, sort and zone. */
  key: string
  /** Rows the list is sized for, loaded or not. */
  count: number
  /** Every match, once known: `rowCount`, or the records loaded after a short last range. */
  total?: number
  /** A range is loading. */
  loading: boolean
  /** Ranges whose load failed, shown as an error in place of their rows. */
  failed: readonly { start: number; end: number }[]
  /** Loads the failed ranges again. */
  retry: () => void
  /** The record loaded at an index, or undefined for a gap. */
  rowAt: (index: number) => RecordsRow<Row> | undefined
  /** Reports the rows on screen, inclusive, and a row to reach, so missing ranges load. */
  show: (first: number, last: number, target?: number) => void
}

export type RecordCellContext<Row extends object = object> = {
  value: unknown
  row: Row
  field: RecordField
}

/** A card banner's shape: `video` is 16:9, `wide` 21:9, `portrait` 3:4, as a poster is, and `story` 9:16. */
export type RecordImageRatio =
  | 'video'
  | 'square'
  | 'portrait'
  | 'story'
  | 'wide'

/** How a layout shows one field: a table's column, or one part of a card. */
export type RecordPart<Row extends object = object> = {
  key: string
  field: RecordField
  /** `image` shows the value, an image URL, as a thumbnail, or as a card's banner. */
  kind?: 'image'
  /** An image's alt text. Empty by default, as the record's title names it. */
  alt?: (row: Row) => string
  /** A banner's shape. @default 'video' */
  ratio?: RecordImageRatio
  /** Replaces the field's own rendering. */
  cell?: (context: RecordCellContext<Row>) => ReactNode
}

/** The parts of a record a card or list row shows, each a field. */
export type RecordCardParts<Row extends object = object> = {
  /** A banner across the card's top, 16:9 unless it sets a `ratio`. */
  image?: RecordPart<Row>
  title?: RecordPart<Row>
  description?: RecordPart<Row>
  /** Beside the title, such as a thumbnail or an avatar. */
  leading?: RecordPart<Row>
  trailing?: RecordPart<Row>
  /** Label and value pairs under a card's title, in order. */
  details: readonly RecordPart<Row>[]
}
