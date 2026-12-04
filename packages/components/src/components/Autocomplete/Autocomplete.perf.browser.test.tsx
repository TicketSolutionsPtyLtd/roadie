import { describe, expect, it } from 'vitest'

import {
  expectFrameBudget,
  measureFrames,
  mount,
  setupFrameTests
} from '@oztix/roadie-frames'

import { Autocomplete } from '.'
import roadieCss from '../../../vitest.browser.css?inline'
import { EventPage, venues } from '../../utils/frameTestUtils'

setupFrameTests({ css: roadieCss })

// The popup recipe and windowed list are Combobox's, so this holds the same
// first open to the same budget.
async function openOverVenues(virtualized: boolean) {
  const root = await mount(
    <EventPage>
      <Autocomplete items={venues(2000)} virtualized={virtualized}>
        <Autocomplete.InputGroup>
          <Autocomplete.Input aria-label='Venue' />
          <Autocomplete.Trigger />
        </Autocomplete.InputGroup>
        <Autocomplete.Portal>
          <Autocomplete.Positioner>
            <Autocomplete.Popup>
              <Autocomplete.List>
                {(venue: string) => (
                  <Autocomplete.Item key={venue} value={venue}>
                    {venue}
                  </Autocomplete.Item>
                )}
              </Autocomplete.List>
            </Autocomplete.Popup>
          </Autocomplete.Positioner>
        </Autocomplete.Portal>
      </Autocomplete>
    </EventPage>,
    { frames: 5 }
  )
  const trigger = root.querySelector<HTMLElement>(
    '[data-slot="autocomplete-trigger"]'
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

describe('Autocomplete opens at 60fps on a slowed CPU', () => {
  it('opens over 2,000 venues', async () => {
    // Every item mounts as the popup opens, in one long task of 200ms or more.
    await expectFrameBudget(
      'Autocomplete, open 2,000 items',
      await openOverVenues(false),
      {
        longestTask: 50,
        exception: 'a list of 2,000 items without `virtualized`'
      }
    )
  })

  it('opens over 2,000 venues in a virtualized list', async () => {
    await expectFrameBudget(
      'Autocomplete, open 2,000 items, virtualized',
      await openOverVenues(true),
      { longestTask: 50 }
    )
  })
})
