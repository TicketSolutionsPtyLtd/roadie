import type { ReactNode } from 'react'

import type { RecordField, RecordLayout } from '@oztix/roadie-core/records'

export type RecordsContentProps = {
  className?: string
  /** Scrolls the records in their own box this tall, any CSS length. The toolbar stays outside it. */
  maxHeight?: string
  /** Fills its parent's height and scrolls inside, like `maxHeight`. The parent needs a definite height, such as `Pane.Body`. */
  fill?: boolean
}

/**
 * One way to show records, picked by the view's `layout.type`. `config`, such
 * as a table's columns, reaches a stable `Content`, so building a definition
 * in render doesn't remount it.
 */
export type RecordLayoutDefinition<Config = unknown> = {
  type: RecordLayout['type']
  label: string
  icon: ReactNode
  config: Config
  /** The layout a view switches to when it hasn't shown this one, for a type that needs settings, such as a calendar's date field. @default { type } */
  layout?: RecordLayout
  Content: (props: RecordsContentProps & { config: Config }) => ReactNode
  /** Where `Records.BulkActions` shows: in the layout's header row, which its Content provides, or floating at the foot of the screen. @default 'floating' */
  bulkActions?: 'header' | 'floating'
  /** Selects through Select mode under 40rem of the toolbar, as a re-flowed table's rows do. Known up front, so a server paints Select where it shows. */
  selectMode?: 'narrow'
  /** The layout's own part of `Records.Options`, under the sort, such as the table's columns. */
  Settings?: RecordLayoutSettings<Config>
}

/**
 * A layout's settings. A lazy one can `preload`, which Options calls once the
 * page is idle or its button is reached. One with nothing to set for some
 * records says so in `applies`, before it loads, so Options leaves it out.
 */
export type RecordLayoutSettings<Config = unknown> = ((props: {
  config: Config
}) => ReactNode) & {
  preload?: () => void
  applies?: (records: {
    config: Config
    fields: readonly RecordField[]
    range: boolean
  }) => boolean
}

/** A layout of any config, as `Records` takes them. */
export type AnyRecordLayout = Omit<
  RecordLayoutDefinition,
  'Content' | 'Settings'
> & {
  Content: (props: RecordsContentProps & { config: never }) => ReactNode
  Settings?: RecordLayoutSettings<never>
}
