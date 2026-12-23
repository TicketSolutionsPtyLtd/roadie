'use client'

import {
  type RefObject,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState
} from 'react'

import { flushSync } from 'react-dom'

import type { RecordGroup } from './groups'

/** Rows rendered past each edge of the screen. */
const OVERSCAN = 10
/** The window moves this many rows at a time, so a slow scroll renders once every few rows. */
const STEP = 5
/** Rows rendered from the top of the page before anything is measured, as on a server. */
const FIRST_ROWS = 30

/** The rows of a group to render, `end` exclusive. */
export type RowSpan = { start: number; end: number }

const NO_ROWS: RowSpan = { start: 0, end: 0 }

/**
 * The rows near the screen in a list of `count` rows of one height, whose box
 * runs from `top` to `bottom` down a screen `height` px tall. None when the
 * whole list is off screen.
 */
export function rowsNearScreen(
  { top, bottom }: { top: number; bottom: number },
  height: number,
  count: number
): RowSpan {
  const size = (bottom - top) / count
  const first = Math.floor(-top / size) - OVERSCAN
  const last = Math.ceil((height - top) / size) + OVERSCAN
  const start = Math.max(0, Math.floor(first / STEP) * STEP)
  const end = Math.min(count, Math.ceil(last / STEP) * STEP)
  return start < end ? { start, end } : NO_ROWS
}

/** Reads a group's list, and returns what renders its rows if they changed. */
type Measure = () => (() => void) | undefined

/** Every group's list down one scroll. */
export type GroupedWindow = Set<Measure>

/**
 * Keeps each group in `body` rendering only its rows near the screen. One
 * listener reads every group, then renders the ones that changed together,
 * before the frame paints. Undefined unless `enabled`.
 */
export function useGroupedWindow(
  body: RefObject<HTMLElement | null>,
  enabled: boolean,
  /** The groups in `body`, watched again when they change. */
  shown: readonly RecordGroup[]
): GroupedWindow | undefined {
  const [groups] = useState<GroupedWindow>(() => new Set())
  // After each render, as new records can move a group with no scroll or resize.
  useLayoutEffect(() => {
    if (!enabled) return
    for (const measure of groups) measure()?.()
  })
  useEffect(() => {
    if (!enabled || !body.current) return
    const update = () => {
      const changes = [...groups].flatMap((measure) => measure() ?? [])
      if (changes.length === 0) return
      flushSync(() => {
        for (const change of changes) change()
      })
    }
    // Captured, as scrolls don't bubble and any box around the list may scroll.
    const options = { capture: true, passive: true }
    document.addEventListener('scroll', update, options)
    window.addEventListener('resize', update)
    const observer = new ResizeObserver(update)
    // Content above the list moves it too, resizing a box around them both.
    for (
      let box: HTMLElement | null = body.current;
      box;
      box = box.parentElement
    )
      observer.observe(box)
    // A group that opens, closes or changes its records moves the ones below it,
    // frame by frame. Each, as two at once can leave the list's height as it was.
    for (const item of body.current.querySelectorAll('details'))
      observer.observe(item)
    return () => {
      document.removeEventListener('scroll', update, options)
      window.removeEventListener('resize', update)
      observer.disconnect()
    }
  }, [enabled, groups, body, shown])
  return enabled ? groups : undefined
}

/**
 * The rows a group of `count` renders in the window, for the list `ref` goes
 * on. `before` is how many rows the page holds above it, which decides what
 * renders before a measure.
 */
export function useGroupRows(
  groups: GroupedWindow,
  { count, before }: { count: number; before: number }
) {
  const ref = useRef<HTMLUListElement>(null)
  const [span, setSpan] = useState<RowSpan>(() => ({
    start: 0,
    end: Math.max(0, FIRST_ROWS - before)
  }))
  const measure = useCallback<Measure>(() => {
    const list = ref.current
    // A closed group still measures its full height. It keeps its rows for when it opens.
    if (!list || list.closest('details:not([open])')) return undefined
    const box = list.getBoundingClientRect()
    if (!box.height) return undefined
    const next = rowsNearScreen(box, window.innerHeight, count)
    if (next.start === span.start && next.end === span.end) return undefined
    return () => setSpan(next)
  }, [count, span])
  useLayoutEffect(() => {
    groups.add(measure)
    return () => {
      groups.delete(measure)
    }
  }, [groups, measure])
  return {
    ref,
    // Fewer records than last measured leaves the span past their end.
    start: Math.min(span.start, count),
    end: Math.min(span.end, count)
  }
}
