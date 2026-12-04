'use client'

import { lazy } from 'react'

import type { BoardLayoutConfig } from './types'

type SettingsModule = typeof import('./RecordBoardSettings')

let loaded: SettingsModule | undefined
const load = () =>
  import('./RecordBoardSettings').then((module) => (loaded = module))

const Suspending = lazy(() =>
  load().then((module) => ({ default: module.RecordBoardSettings }))
)

/**
 * The board's settings, loaded on `preload` or first open, so their selects
 * stay out of the board's first load. Once loaded they render at once.
 */
export function RecordBoardSettingsLazy(props: { config: BoardLayoutConfig }) {
  const Loaded = loaded?.RecordBoardSettings
  return Loaded ? <Loaded {...props} /> : <Suspending {...props} />
}
// A failed load shows when the options open, through lazy itself.
RecordBoardSettingsLazy.preload = () =>
  load().then(
    () => {},
    () => {}
  )
