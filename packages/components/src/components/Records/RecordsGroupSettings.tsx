'use client'

import { useId } from 'react'

import { Field } from '../Field'
import { Select } from '../Select'
import { useRecordsData } from './context'
import {
  type GroupedLayoutType,
  groupFields,
  groupLevelsLayout,
  runFields
} from './groupBy'
import { groupableFields } from './groups'

const levelNames = ['Group by', 'Then by', 'And then by'] as const

/**
 * A layout's Group by, Then by and And then by in `Records.Options`. `levels`
 * are the keys it groups by, outermost first; `onLevels` writes the next ones.
 * `names` labels each level and caps how many there are, as a board's Columns
 * and Lanes; `required` takes None off the first, for a layout that can't go
 * ungrouped.
 */
export function RecordsGroupSettings({
  levels,
  onLevels,
  names = levelNames,
  required = false,
  sorted = false
}: {
  levels: readonly string[]
  onLevels: (levels: string[]) => void
  names?: readonly string[]
  required?: boolean
  /** A server's records come sorted by these fields, so only a field that sorts can group, and a range can too. */
  sorted?: boolean
}) {
  const { fields, range, mode } = useRecordsData()
  const headingId = useId()
  const groupable = groupableFields(fields).filter(
    (field) => !sorted || mode === 'browser' || field.sortable !== false
  )
  // Range-loaded records group only as sorted, so elsewhere the setting would do nothing.
  if ((range && !sorted) || groupable.length === 0) return null
  const setLevel = (index: number, key: string | null) => {
    const next = key
      ? [...levels.slice(0, index), key, ...levels.slice(index + 1)].filter(
          (level, i, all) => all.indexOf(level) === i
        )
      : levels.slice(0, index)
    // A select whose field moved to a level above reports None as it clears,
    // which would write the view again unchanged.
    if (next.join() !== levels.join()) onLevels(next)
  }
  // A level appears once the one before it is picked.
  const shown = names.slice(
    0,
    Math.min(levels.length + 1, groupable.length, names.length)
  )
  return (
    <section aria-labelledby={headingId} className='grid gap-2'>
      <h3 id={headingId} className='text-display-ui-6 text-strong'>
        Group
      </h3>
      {shown.map((name, index) => (
        <Field key={name}>
          <Field.Label>{name}</Field.Label>
          <Select
            value={levels[index] ?? null}
            onValueChange={(key) => setLevel(index, key as string | null)}
          >
            <Select.Trigger size='sm'>
              <Select.Value placeholder='None' />
              <Select.Icon />
            </Select.Trigger>
            <Select.Content>
              {!(required && index === 0) && (
                <Select.Item value={null}>None</Select.Item>
              )}
              {groupable
                .filter(({ key }) => !levels.slice(0, index).includes(key))
                .map(({ key, label }) => (
                  <Select.Item key={key} value={key}>
                    {label}
                  </Select.Item>
                ))}
            </Select.Content>
          </Select>
        </Field>
      ))}
    </section>
  )
}
RecordsGroupSettings.displayName = 'RecordsGroupSettings'

/** The shown layout's Group by levels, read from and written to the view. */
export function RecordsLayoutGroupSettings({
  type
}: {
  type: GroupedLayoutType
}) {
  const { fields, view, mode, setLayout } = useRecordsData()
  const sorted = type === 'list'
  const grouping =
    sorted && mode !== 'browser' && view.layout.type === 'list'
      ? runFields(fields, view.layout)
      : groupFields(fields, view.layout)
  return (
    <RecordsGroupSettings
      sorted={sorted}
      levels={grouping.map(({ key }) => key)}
      onLevels={(levels) =>
        setLayout(groupLevelsLayout(type, view.layout, levels))
      }
    />
  )
}
