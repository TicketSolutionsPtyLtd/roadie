'use client'

import { type RefObject, use, useEffect, useRef, useState } from 'react'

import { TrashIcon } from '@phosphor-icons/react'

import { Button, IconButton } from '@oztix/roadie-components/button'
import { Fieldset } from '@oztix/roadie-components/fieldset'
import { List } from '@oztix/roadie-components/list'
import { RecordList } from '@oztix/roadie-components/record-list'
import { Sortable } from '@oztix/roadie-components/sortable'
import type { RecordSelection } from '@oztix/roadie-core/records'

import type { EditorRecord, EditorSetting } from '../extensions'
import { SettingsViewContext } from './settingsView'

type RecordsSetting = Extract<EditorSetting, { type: 'records' }>
type Row = Record<string, unknown>

const idsOf = (value: unknown) =>
  Array.isArray(value)
    ? value.filter((id): id is string => typeof id === 'string')
    : []

const partKey = (part: RecordsSetting['row']['title'] | undefined) =>
  typeof part === 'object' ? part.key : part

const textOf = (value: unknown) =>
  typeof value === 'string' || typeof value === 'number' ? String(value) : ''

type PickerProps = {
  setting: RecordsSetting
  title: string
  initial: readonly string[]
  /** Holds the picks, for the drawer's Done to read. */
  picksRef: RefObject<readonly string[]>
}

/** The records to pick from, searched, up to the setting's `max`. */
function RecordsPicker({ setting, title, initial, picksRef }: PickerProps) {
  const [selection, setSelection] = useState<RecordSelection>({
    ids: [...initial]
  })
  return (
    <div className='grid'>
      <RecordList<Row>
        caption={title}
        data={setting.data as readonly Row[]}
        fields={setting.fields}
        getRowId={(row) => String(row.id)}
        recordName={setting.recordName}
        row={setting.row}
        selectable='pick'
        selectionLimit={setting.max}
        selection={selection}
        onSelectionChange={(next) => {
          if (!('ids' in next)) return
          picksRef.current = next.ids
          setSelection(next)
        }}
        searchFocusShortcut={false}
      />
    </div>
  )
}

type RecordsFieldProps = {
  setting: RecordsSetting
  value: unknown
  onValueChange: (value: unknown, ownStep?: boolean) => void
}

/**
 * The records chosen, to remove or reorder, and Choose, which opens the
 * records to pick from in the drawer's place.
 */
export function RecordsField({
  setting,
  value,
  onValueChange
}: RecordsFieldProps) {
  const ids = idsOf(value)
  const showView = use(SettingsViewContext)
  const chooseRef = useRef<HTMLButtonElement>(null)
  const picksRef = useRef<readonly string[]>(ids)
  // Back from the picker, focus returns to Choose once it shows again.
  const [returned, setReturned] = useState(0)
  useEffect(() => {
    if (returned > 0) chooseRef.current?.focus()
  }, [returned])
  const byId = new Map<string, EditorRecord>(
    setting.data.map((record) => [record.id, record])
  )
  const titleKey = partKey(setting.row.title)
  const descriptionKey = partKey(setting.row.description)
  const many = setting.recordName.other
  const chooseTitle = `Choose ${many}`
  const leave = () => {
    showView?.(null)
    setReturned((count) => count + 1)
  }
  const choose = () => {
    picksRef.current = ids
    showView?.({
      title: chooseTitle,
      body: (
        <RecordsPicker
          setting={setting}
          title={chooseTitle}
          initial={ids}
          picksRef={picksRef}
        />
      ),
      onBack: leave,
      onDone: () => {
        // The picks kept their place, and new ones follow in the order picked.
        const picks = picksRef.current
        onValueChange([
          ...ids.filter((id) => picks.includes(id)),
          ...picks.filter((id) => !ids.includes(id))
        ])
        leave()
      }
    })
  }
  return (
    <Fieldset className='grid gap-2 [&>*+*]:mt-0'>
      {/* A legend sits outside the fieldset's grid, so gap misses it. */}
      <Fieldset.Legend className='mb-1.5 text-sm font-medium text-normal'>
        {setting.label}
      </Fieldset.Legend>
      {ids.length > 0 ? (
        <Sortable
          items={ids}
          label={many}
          onReorder={(next) => onValueChange(next)}
        >
          <List emphasis='normal'>
            {ids.map((id) => {
              const record = byId.get(id) as Row | undefined
              const title =
                (record && titleKey && textOf(record[titleKey])) || id
              const description =
                record && descriptionKey
                  ? textOf(record[descriptionKey])
                  : undefined
              return (
                <List.Item
                  key={id}
                  value={id}
                  label={title}
                  title={title}
                  description={description || undefined}
                  trailing={
                    <IconButton
                      size='xs'
                      emphasis='subtler'
                      aria-label={`Remove ${title}`}
                      onClick={() =>
                        onValueChange(
                          ids.filter((each) => each !== id),
                          true
                        )
                      }
                    >
                      <TrashIcon weight='bold' className='size-4' aria-hidden />
                    </IconButton>
                  }
                />
              )
            })}
          </List>
        </Sortable>
      ) : null}
      <div className='flex'>
        <Button ref={chooseRef} size='sm' emphasis='subtle' onClick={choose}>
          {chooseTitle}
        </Button>
      </div>
      {setting.helperText ? (
        <Fieldset.HelperText>{setting.helperText}</Fieldset.HelperText>
      ) : null}
    </Fieldset>
  )
}
