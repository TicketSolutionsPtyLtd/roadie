'use client'

import { useEffect, useRef, useState } from 'react'

import { useRecordsContext } from './context'
import { formatCount, limitNote } from './count'

// How long a refused tap's reason shows, in ms.
const REFUSED_FOR = 2400

/**
 * What the selection bar says under its count: why a tap was refused, the
 * limit reached or passed, or how many selected records a search hides.
 * `refused` is true while a refused tap's reason shows.
 */
export function useSelectionNote(): { note?: string; refused: boolean } {
  const { records, refusals } = useRecordsContext()
  const { selectedCount: selected, selectionLimit: limit } = records
  const [refused, setRefused] = useState(false)
  const seen = useRef(refusals)
  useEffect(() => {
    if (seen.current === refusals) return
    seen.current = refusals
    setRefused(true)
    const timer = setTimeout(() => setRefused(false), REFUSED_FOR)
    return () => clearTimeout(timer)
  }, [refusals])
  const atLimit = limit !== undefined && limit > 1 && selected >= limit
  const hidden =
    records.hiddenSelectedCount > 0
      ? `${formatCount(records.hiddenSelectedCount, true)} hidden by search`
      : undefined
  const limitText = limitNote(selected, limit)
  const note =
    refused && atLimit && selected === limit
      ? `That’s the limit of ${limit}. Remove one to add another.`
      : limitText
        ? [capitalise(limitText), hidden].filter(Boolean).join(' · ')
        : hidden && capitalise(hidden)
  return { note, refused: refused && atLimit }
}

const capitalise = (text: string) => text[0]!.toUpperCase() + text.slice(1)
