'use client'

import { type ReactNode, createContext, use, useMemo } from 'react'

const WordsContext = createContext<RegExp | null>(null)

/** Every word of the search, found as `matchesRecordQuery` finds them: anywhere in the text, in any case. */
export function searchPattern(search: string): RegExp | null {
  const words = search.split(/\s+/).filter(Boolean)
  if (!words.length) return null
  const sources = [...new Set(words)]
    // Longest first, so "rooms" wins over "room" where both start.
    .sort((a, b) => b.length - a.length)
    .map((word) => word.replace(/[\\^$.*+?()[\]{}|/-]/g, '\\$&'))
  // Without the `u` flag, as a lone surrogate or an escaped "-" would throw.
  return new RegExp(`(${sources.join('|')})`, 'gi')
}

/** Marks the search's words in the text values below it. */
export function SearchMarks({
  search,
  children
}: {
  /** The search the records shown match, or empty for no marks. */
  search: string
  children: ReactNode
}) {
  const pattern = useMemo(() => searchPattern(search), [search])
  return <WordsContext value={pattern}>{children}</WordsContext>
}

/** The text with the search's words marked. It reads and truncates as the text alone does. */
export function MarkedText({ children: text }: { children: string }) {
  const pattern = use(WordsContext)
  if (!pattern) return text
  // Splitting on a group keeps the matches, at the odd places.
  return text.split(pattern).map((part, index) =>
    index % 2 === 1 ? (
      // Inline and unpadded, unlike Mark, so no word shifts or wraps apart.
      <mark
        key={index}
        data-slot='record-search-mark'
        className='bg-mark text-mark intent-info'
      >
        {part}
      </mark>
    ) : (
      part
    )
  )
}
