import { type MouseEvent, type ReactNode, useId } from 'react'

import { cn } from '@oztix/roadie-core/utils'

import { RoadieRoutedLink } from '../Link/RoadieRoutedLink'
import { ListItemContent } from './ListItemContent'
import { ListItemSortable } from './ListItemSortable'
import { ListItemStatic } from './ListItemStatic'
import { listItemVariants } from './variants'

export type ListItemProps = {
  /** Primary text; the only required prop. */
  title: ReactNode
  /** Secondary line beneath the title. */
  description?: ReactNode
  /** Leading slot: an `IconTile`, `Image`, or avatar. */
  leading?: ReactNode
  /** Trailing slot: a count, `Badge`, value, or selected check. */
  trailing?: ReactNode
  /** Show the drill-in chevron; defaults to whether `href` is set. Needs `href` or `onClick`. */
  chevron?: boolean
  /** Link target, routed like `Card`'s `href`. With neither `href` nor `onClick`, the row only shows its content. */
  href?: string
  /** Marks the item as current; `true` or a token sets `aria-current`. Needs `href` or `onClick`. */
  current?: ListItemCurrent
  /** Inside a `Sortable`, makes the row reorderable: a drag handle leads, and the row is no longer a link or button. */
  value?: string
  /** Names a reorderable row in its handle and announcements. Needed when `title` isn't plain text, which names the row otherwise. A blank label counts as none. */
  label?: string
  className?: string
  onClick?: (event: MouseEvent<HTMLElement>) => void
}

const plainText = (title: ReactNode) =>
  typeof title === 'string' || typeof title === 'number'
    ? String(title)
    : undefined

export type ListItemCurrent = boolean | 'page' | 'step' | 'location'

/** A row in a `List`: a link with `href`, a `<button>` with `onClick`, and otherwise a plain row that holds controls in its slots. */
export function ListItem({
  title,
  description,
  leading,
  trailing,
  chevron,
  href,
  current = false,
  value,
  label,
  className,
  onClick
}: ListItemProps) {
  const descriptionId = useId()
  const describedBy = description != null ? descriptionId : undefined

  const content = (
    <ListItemContent
      title={title}
      description={description}
      descriptionId={descriptionId}
      leading={leading}
      trailing={trailing}
      chevron={chevron ?? href !== undefined}
    />
  )

  const finalClassName = cn(
    listItemVariants({ selected: current !== false }),
    className
  )
  const ariaCurrent = current === false ? undefined : current

  const actionable = href !== undefined || onClick !== undefined

  if (
    !actionable &&
    value === undefined &&
    (chevron || current !== false) &&
    typeof process !== 'undefined' &&
    process.env.NODE_ENV !== 'production'
  ) {
    console.warn(
      'Roadie: List.Item `chevron` and `current` need `href` or `onClick`; a row with neither is static and shows neither.'
    )
  }

  const row = !actionable ? (
    // `data-static` keeps the list's hover and focus rules off this row.
    <li data-static=''>
      <ListItemStatic
        title={title}
        description={description}
        leading={leading}
        trailing={trailing}
        className={className}
      />
    </li>
  ) : (
    <li>
      {href !== undefined ? (
        <RoadieRoutedLink
          data-slot='list-item'
          aria-current={ariaCurrent}
          aria-describedby={describedBy}
          className={finalClassName}
          href={href}
          onClick={onClick}
        >
          {content}
        </RoadieRoutedLink>
      ) : (
        <button
          type='button'
          data-slot='list-item'
          aria-current={ariaCurrent}
          aria-describedby={describedBy}
          className={finalClassName}
          onClick={onClick}
        >
          {content}
        </button>
      )}
    </li>
  )

  if (value === undefined) return row
  return (
    <ListItemSortable
      value={value}
      label={label?.trim() || plainText(title)?.trim() || undefined}
      title={title}
      description={description}
      leading={leading}
      trailing={trailing}
      className={className}
      actionable={actionable}
      fallback={row}
    />
  )
}

ListItem.displayName = 'List.Item'
