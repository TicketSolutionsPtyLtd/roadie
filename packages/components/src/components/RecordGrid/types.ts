import type { ReactNode } from 'react'

import type { RecordCellContext, RecordImageRatio } from '../Records/types'

/** One part of a card: a field's key, or the key with how to show it. */
export type GridPartOption<Row extends object = Record<string, unknown>> =
  | (keyof Row & string)
  | {
      key: keyof Row & string
      /** An image's alt text. Empty by default, as the card's title names it. */
      alt?: (row: Row) => string
      /** Replaces the field's own rendering. */
      cell?: (context: RecordCellContext<Row>) => ReactNode
    }

/** A card's banner: a part, with its shape. */
export type GridImageOption<Row extends object = Record<string, unknown>> =
  | (keyof Row & string)
  | (Exclude<GridPartOption<Row>, string> & {
      /**
       * The banner's shape: `video` is 16:9, `square` 1:1, `portrait` 3:4,
       * `story` 9:16 and `wide` 21:9. An image of another shape fills it,
       * cropped at its edges.
       *
       * @default 'video'
       */
      ratio?: RecordImageRatio
    })

/** Which field each part of a card shows. */
export type GridLayoutConfig<Row extends object = Record<string, unknown>> = {
  /** Names the record and carries its link. */
  title: GridPartOption<Row>
  /** Under the title. */
  description?: GridPartOption<Row>
  /** A banner across the card's top, from an image URL: 16:9 unless it sets a `ratio`. */
  image?: GridImageOption<Row>
  /** Beside the title, such as an avatar. */
  leading?: GridPartOption<Row>
  /** At the end of the title, or over the banner, such as a status. */
  trailing?: GridPartOption<Row>
  /** Label and value pairs under the title, in order. People can show other fields, hide these and reorder them. */
  details?: readonly GridPartOption<Row>[]
}
