'use client'

import {
  type ComponentProps,
  type ReactNode,
  type Ref,
  createContext,
  use,
  useCallback
} from 'react'

// Not props of the memoised rows: a search that only moves a row re-renders its element alone.

/** One-based, counting the header row, when the table holds only some of its rows. */
export const RowIndexContext = createContext<number | undefined>(undefined)

export function RowElement(props: ComponentProps<'div'>) {
  return <div role='row' aria-rowindex={use(RowIndexContext)} {...props} />
}

/** A row's place, when the list holds only some of its rows. */
export const ListPlaceContext = createContext<{
  /** One-based place in the whole list. */
  posInSet?: number
  /** The whole list's length, or -1 while unknown. */
  setSize?: number
  /** Titles of the groups that start at this row, above it. */
  titles?: ReactNode
  /** Measures the row, titles included, at its window `index`. */
  measureElement?: (node: HTMLLIElement | null) => void
  index?: number
}>({})

export function ListRowElement({
  ref,
  children,
  ...props
}: ComponentProps<'li'> & { ref: Ref<HTMLLIElement> }) {
  const { posInSet, setSize, titles, measureElement, index } =
    use(ListPlaceContext)
  // Stable, so a render never measures the row again.
  const mergedRef = useCallback(
    (node: HTMLLIElement | null) => {
      if (typeof ref === 'function') ref(node)
      else if (ref) ref.current = node
      measureElement?.(node)
    },
    [ref, measureElement]
  )
  return (
    <li
      {...props}
      ref={mergedRef}
      data-index={measureElement ? index : undefined}
      data-starts-group={titles ? '' : undefined}
      aria-posinset={posInSet}
      aria-setsize={setSize}
    >
      {titles}
      {children}
    </li>
  )
}
