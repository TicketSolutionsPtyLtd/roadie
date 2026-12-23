'use client'

import { Fragment, type ReactNode, createContext, use, useMemo } from 'react'

const WordsContext = createContext<RegExp | null>(null)

/** Finds every word of the search as `matchesRecordQuery` does: anywhere in the text, in any case. */
function searchPattern(search: string): RegExp | null {
  const words = search.split(' ').filter(Boolean)
  if (!words.length) return null
  const sources = [...new Set(words)]
    // Longest first, so "rooms" wins over "room" where both start.
    .sort((a, b) => b.length - a.length)
    .map((word) => word.replace(/[\\^$.*+?()[\]{}|/-]/g, '\\$&'))
  // A lookahead takes no text, so words that overlap are all found.
  // Without the `u` flag, as a lone surrogate or an escaped "-" would throw.
  return new RegExp(`(?=(${sources.join('|')}))`, 'gi')
}

/** Where the words sit in the text, joined where they overlap or touch. */
function markedSpans(text: string, pattern: RegExp): [number, number][] {
  const spans: [number, number][] = []
  for (const match of text.matchAll(pattern)) {
    const end = match.index + match[1]!.length
    const last = spans.at(-1)
    if (last && match.index <= last[1]) last[1] = Math.max(last[1], end)
    else spans.push([match.index, end])
  }
  return spans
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
  // A space typed after a word finds nothing new, so the values don't render again.
  const words = search.trim().replace(/\s+/g, ' ')
  const pattern = useMemo(() => searchPattern(words), [words])
  return <WordsContext value={pattern}>{children}</WordsContext>
}

/** The text with the search's words marked. It reads and truncates as the text alone does. */
export function MarkedText({ children: text }: { children: string }) {
  const pattern = use(WordsContext)
  if (!pattern) return text
  const spans = markedSpans(text, pattern)
  if (!spans.length) return text
  return (
    <>
      {spans.map(([start, end], index) => (
        <Fragment key={start}>
          {text.slice(index ? spans[index - 1]![1] : 0, start)}
          {/* Inline and unpadded, unlike Mark, so no word shifts or wraps apart. */}
          <mark
            data-slot='record-search-mark'
            className='bg-mark text-mark intent-info'
          >
            {text.slice(start, end)}
          </mark>
        </Fragment>
      ))}
      {text.slice(spans.at(-1)![1])}
    </>
  )
}
