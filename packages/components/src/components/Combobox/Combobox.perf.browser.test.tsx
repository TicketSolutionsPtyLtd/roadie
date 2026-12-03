import { describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'

import {
  expectFrameBudget,
  measureFrames,
  measureWhile,
  mount,
  setupFrameTests
} from '@oztix/roadie-frames'

import { Combobox } from '.'
import roadieCss from '../../../vitest.browser.css?inline'
import { EventPage, venues } from '../../utils/frameTestUtils'

setupFrameTests({ css: roadieCss })

function mountVenues(virtualized: boolean) {
  return mount(
    <EventPage>
      <Combobox items={venues(2000)} virtualized={virtualized}>
        <Combobox.InputGroup>
          <Combobox.Input aria-label='Venue' />
          <Combobox.Trigger />
        </Combobox.InputGroup>
        <Combobox.Portal>
          <Combobox.Positioner>
            <Combobox.Popup>
              <Combobox.List>
                {(venue: string) => (
                  <Combobox.Item key={venue} value={venue}>
                    {venue}
                  </Combobox.Item>
                )}
              </Combobox.List>
            </Combobox.Popup>
          </Combobox.Positioner>
        </Combobox.Portal>
      </Combobox>
    </EventPage>,
    { frames: 5 }
  )
}

async function openOverVenues(virtualized: boolean) {
  const root = await mountVenues(virtualized)
  const trigger = root.querySelector<HTMLElement>(
    '[data-slot="combobox-trigger"]'
  )!
  const frames = await measureFrames(
    (index) => index === 0 && trigger.click(),
    { frames: 60 }
  )
  expect(root.querySelector('[role="combobox"]')).toHaveAttribute(
    'aria-expanded',
    'true'
  )
  expect(document.querySelectorAll('[role="option"]').length).toBeGreaterThan(0)
  return frames
}

async function typeOverVenues(virtualized: boolean) {
  const root = await mountVenues(virtualized)
  const input = root.querySelector<HTMLInputElement>('[role="combobox"]')!
  await userEvent.click(input)
  // Real keys: in CI a value set from script left the popup shut.
  const frames = await measureWhile(() => userEvent.keyboard('gumleaf hall 1'))
  expect(input.value).toBe('gumleaf hall 1')
  await expect
    .poll(() => document.querySelectorAll('[role="option"]').length)
    .toBeGreaterThan(0)
  return frames
}

describe('Combobox opens at 60fps on a slowed CPU', () => {
  it('opens over 2,000 venues', async () => {
    // Every item mounts as the popup opens, in one long task of 200ms or more.
    await expectFrameBudget(
      'Combobox, open 2,000 items',
      await openOverVenues(false),
      {
        longestTask: 50,
        exception: 'a list of 2,000 items without `virtualized`'
      }
    )
  })

  it('opens over 2,000 venues in a virtualized list', async () => {
    await expectFrameBudget(
      'Combobox, open 2,000 items, virtualized',
      await openOverVenues(true),
      { longestTask: 50 }
    )
  })
})

describe('Combobox filters at 60fps on a slowed CPU', () => {
  it('filters 2,000 venues as someone types', async () => {
    await expectFrameBudget(
      'Combobox, typing over 2,000 items',
      await typeOverVenues(false),
      // Every match mounts as you type. Lists this long opt into `virtualized`,
      // below.
      { exception: 'a list of 2,000 items without `virtualized`' }
    )
  })

  it('filters 2,000 venues in a virtualized list', async () => {
    await expectFrameBudget(
      'Combobox, typing over 2,000 items, virtualized',
      await typeOverVenues(true)
    )
  })
})
