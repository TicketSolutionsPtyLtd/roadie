import { useState } from 'react'

import { act, render, screen, waitFor } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { RecordFilter } from '@oztix/roadie-core/records'

import { RecordTable } from '.'
import type { RecordsAction } from '../Records'
import { type TestShow, showFields, testShows } from '../Records/testUtils'
import { showColumns } from './testUtils'

afterEach(() => vi.unstubAllGlobals())

const shows = testShows(12)

function Shows({
  actions,
  bulk = false,
  scope,
  entity
}: {
  actions: RecordsAction<TestShow>[]
  bulk?: boolean
  scope?: RecordFilter[]
  entity?: string
}) {
  return (
    <RecordTable
      caption='Shows'
      data={shows}
      fields={showFields}
      columns={showColumns}
      getRowId={(row) => row.id}
      actions={actions}
      scope={scope}
      defaultView={{ entity }}
      bulkActions={bulk ? [{ label: 'Refund', onAction: vi.fn() }] : undefined}
    />
  )
}

const actions = (onAction = vi.fn()): RecordsAction<TestShow>[] => [
  { label: 'Export CSV', onAction },
  { label: 'Print door list', onAction: vi.fn() },
  { label: 'Email everyone', onAction: vi.fn() }
]

describe('RecordTable table actions', () => {
  it('shows the first action as a button and the rest in a menu, last in the toolbar', async () => {
    render(<Shows actions={actions()} />)
    const toolbar = document.querySelector('[data-slot="records-header"]')!
    const button = screen.getByRole('button', { name: 'Export CSV' })
    expect(toolbar).toContainElement(button)
    const more = screen.getByRole('button', { name: 'More actions' })
    expect(
      button.compareDocumentPosition(more) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy()
    const buttons = [...toolbar.querySelectorAll('button')]
    expect(buttons.at(-1)).toBe(more)
    await userEvent.click(more)
    expect(
      (await screen.findAllByRole('menuitem')).map((item) => item.textContent)
    ).toEqual(['Print door list', 'Email everyone'])
  })

  it('acts within the page’s scope', async () => {
    const onAction = vi.fn()
    const perth: RecordFilter = {
      field: 'city',
      operator: 'contains',
      value: 'Perth'
    }
    render(<Shows actions={actions(onAction)} scope={[perth]} />)
    await userEvent.click(screen.getByRole('button', { name: 'Export CSV' }))
    expect(onAction.mock.calls[0]![0].query.filters).toEqual([perth])
  })

  it('hands an action the request for every match, to post to a server', async () => {
    const onAction = vi.fn()
    render(<Shows actions={actions(onAction)} />)
    await userEvent.click(screen.getByRole('button', { name: 'Export CSV' }))
    const [{ request, timeZone, now }] = onAction.mock.calls[0]!
    expect(request).toEqual({
      version: 1,
      query: { search: '', filters: [], sort: [], timeZone }
    })
    expect(now).toBeInstanceOf(Date)
  })

  it('names the view’s entity in the request an action posts', async () => {
    const onAction = vi.fn()
    render(<Shows actions={actions(onAction)} entity='shows' />)
    await userEvent.click(screen.getByRole('button', { name: 'Export CSV' }))
    expect(onAction.mock.calls[0]![0].request.entity).toBe('shows')
  })

  it('acts on the applied query and the records, with nothing selected', async () => {
    const onAction = vi.fn()
    render(<Shows actions={actions(onAction)} bulk />)
    await userEvent.click(
      screen.getByRole('combobox', { name: 'Search and filter' })
    )
    await userEvent.paste('ocean')
    await userEvent.keyboard('{Escape}')
    await userEvent.click(screen.getByRole('button', { name: 'Export CSV' }))
    expect(onAction).toHaveBeenCalledOnce()
    const [{ query, records }] = onAction.mock.calls[0]!
    expect(query).toMatchObject({ search: 'ocean' })
    expect(records.appliedView.query).toBe(query)
    expect(records.selectedCount).toBe(0)
    expect(records.matchingRows).toHaveLength(2)
    expect(screen.queryByRole('toolbar', { name: 'Bulk actions' })).toBeNull()
  })

  it('confirms a danger action before running it', async () => {
    const onAction = vi.fn()
    render(
      <Shows
        actions={[{ label: 'Cancel orders', intent: 'danger', onAction }]}
      />
    )
    await userEvent.click(screen.getByRole('button', { name: 'Cancel orders' }))
    const dialog = await screen.findByRole('alertdialog')
    expect(dialog).toHaveTextContent('Cancel orders 12 records?')
    expect(onAction).not.toHaveBeenCalled()
    await userEvent.click(
      screen.getAllByRole('button', { name: 'Cancel orders' }).at(-1)!
    )
    expect(onAction).toHaveBeenCalledOnce()
  })

  it('disables a running action and reports a rejection', async () => {
    let fail: (error: Error) => void = () => {}
    const onAction = vi.fn(
      () => new Promise<void>((_, reject) => (fail = reject))
    )
    const report = vi.fn()
    vi.stubGlobal('reportError', report)
    render(<Shows actions={[{ label: 'Export CSV', onAction }]} />)
    const button = screen.getByRole('button', { name: 'Export CSV' })
    await userEvent.click(button)
    expect(button).toHaveAttribute('aria-disabled', 'true')
    expect(button).toHaveAttribute('aria-busy', 'true')
    expect(button).toHaveFocus()
    const error = new Error('Export failed')
    await act(async () => fail(error))
    await waitFor(() =>
      expect(button).not.toHaveAttribute('aria-disabled', 'true')
    )
    expect(button).not.toHaveAttribute('aria-busy')
    expect(report).toHaveBeenCalledWith(error)
  })

  it('stays busy when the parent passes fresh actions mid-run', async () => {
    let finish = () => {}
    function Parent() {
      const [runs, setRuns] = useState(0)
      return (
        <Shows
          actions={[
            {
              label: 'Export CSV',
              onAction: () => {
                setRuns(runs + 1)
                return new Promise<void>((done) => (finish = done))
              }
            }
          ]}
        />
      )
    }
    render(<Parent />)
    const button = screen.getByRole('button', { name: 'Export CSV' })
    await userEvent.click(button)
    expect(button).toHaveAttribute('aria-busy', 'true')
    await act(async () => finish())
    await waitFor(() => expect(button).not.toHaveAttribute('aria-busy'))
  })
})
