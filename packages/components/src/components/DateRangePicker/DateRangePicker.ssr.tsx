import { DateRangePicker } from '.'

// A relative range words itself from the clock.
export const RelativeAndFixed = () => (
  <div className='grid w-80 gap-4'>
    <DateRangePicker
      aria-label='Sales period'
      defaultValue={{ direction: 'past', amount: 30, unit: 'day' }}
    />
    <DateRangePicker
      aria-label='Festival dates'
      defaultValue={{ start: '2026-11-02', end: '2026-11-29' }}
    />
  </div>
)
