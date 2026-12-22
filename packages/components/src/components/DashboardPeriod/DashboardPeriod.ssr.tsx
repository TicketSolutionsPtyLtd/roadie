import { DashboardPeriod } from '.'
import { allowing } from '../../utils/hydrationTestUtils'

// The dates join the button once the browser knows today, and it fits them.
const widens = { ticket: 'INNO-1703', shift: 85 }

export const WithComparison = allowing(
  () => (
    <DashboardPeriod
      defaultValue={{ range: 'last-month', compare: 'previous-period' }}
    />
  ),
  { 390: widens, 1280: widens }
)
