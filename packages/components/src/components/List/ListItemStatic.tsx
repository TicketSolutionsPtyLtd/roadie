import { cn } from '@oztix/roadie-core/utils'

import { ListItemContent, type ListItemContentProps } from './ListItemContent'
import { listItemVariants } from './variants'

/** A row that is neither a link nor a button, for one whose controls sit in its slots, as a sortable row's do. */
export function ListItemStatic({
  className,
  ...content
}: Omit<ListItemContentProps, 'chevron' | 'descriptionId'> & {
  className?: string
}) {
  return (
    <div
      data-slot='list-item'
      className={cn(
        listItemVariants({ interactive: false }),
        // Rest as `is-interactive` does, or a subtler row keeps the tint a
        // clickable one drops, and stacks it on a contained card's fill.
        '[--emphasis-fill-state:var(--emphasis-fill-interactive)]',
        className
      )}
    >
      <ListItemContent {...content} chevron={false} />
    </div>
  )
}
