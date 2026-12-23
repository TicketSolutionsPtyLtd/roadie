'use client'

import { lazy } from 'react'

import { groupableFields } from '../Records/groups'
import type { RecordLayoutSettings } from '../Records/layouts'
import type { TableLayoutConfig } from './tableLayout'

type SettingsModule = typeof import('./RecordTableSettings')

let loaded: SettingsModule | undefined
const load = () =>
  import('./RecordTableSettings').then((module) => (loaded = module))

const Suspending = lazy(() =>
  load().then((module) => ({ default: module.RecordTableSettings }))
)

/**
 * The table's settings, loaded on `preload` or first open, so drag and drop
 * stays out of the table's first load. Once loaded they render at once:
 * suspending again would cost a second commit on a large page.
 */
export function RecordTableSettingsLazy(props: { config: TableLayoutConfig }) {
  const Loaded = loaded?.RecordTableSettings
  return Loaded ? <Loaded {...props} /> : <Suspending {...props} />
}
// A failed load shows when the options open, through lazy itself.
RecordTableSettingsLazy.preload = () =>
  load().then(
    () => {},
    () => {}
  )
// Pinned columns neither move nor hide, and a lone column with nothing pinned
// can't hide, so either alone leaves no columns to set. Any of the records'
// fields can group, shown as a column or not, except in a table loaded by range.
RecordTableSettingsLazy.applies = (({ config: { columns }, fields, range }) => {
  const movable = columns.filter((column) => !column.pin).length
  return (
    movable > 1 ||
    (movable === 1 && movable < columns.length) ||
    (!range && groupableFields(fields).length > 0)
  )
}) satisfies RecordLayoutSettings<TableLayoutConfig>['applies']
