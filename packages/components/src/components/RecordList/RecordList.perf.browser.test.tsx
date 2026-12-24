import { describe, expect, it } from 'vitest'

import {
  expectFrameBudget,
  measureFrames,
  mount,
  settle,
  setupFrameTests
} from '@oztix/roadie-frames'

import { listLayout } from '.'
import roadieCss from '../../../vitest.browser.css?inline'
import { Records } from '../Records'
import { ShowRecords, type TestShow, testShows } from '../Records/testUtils'

setupFrameTests({ css: roadieCss })

describe('RecordList scrolling, CPU 4x', () => {
  it('scrolls a grouped page of 1,000 rows at 60fps', async () => {
    const container = await mount(
      <ShowRecords
        data={testShows(1000)}
        layouts={[listLayout<TestShow>({ title: 'show', description: 'city' })]}
        defaultView={{ layout: { type: 'list', groupBy: ['status'] } }}
        defaultPosition={{ pageSize: 1000 }}
      >
        <Records.Content maxHeight='800px' />
      </ShowRecords>
    )
    await settle(3)
    const box = container.querySelector<HTMLElement>(
      '[data-slot="record-list-viewport"]'
    )!
    await expectFrameBudget(
      'RecordList, 1,000 grouped rows, scroll',
      await measureFrames(() => {
        box.scrollTop += 60
      })
    )
    expect(box.scrollTop).toBeGreaterThan(1000)
  })
})
