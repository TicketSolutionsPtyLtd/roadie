'use client'

import { type ReactNode, createContext } from 'react'

/** A step a setting opens in its Settings drawer, such as a list to pick from. */
export type SettingsView = {
  title: string
  body: ReactNode
  /** Leaves it, dropping what it changed. */
  onBack: () => void
  /** Leaves it, keeping what it changed. */
  onDone: () => void
}

/** Shows a step in place of the drawer's settings, or with null, the settings again. */
export const SettingsViewContext = createContext<
  ((view: SettingsView | null) => void) | null
>(null)
