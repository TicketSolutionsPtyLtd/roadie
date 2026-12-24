import { Calendar } from '.'

// Six weeks, so the month the client fills in has the server's rows.
export const NoToday = () => (
  <Calendar selected={null} onSelect={() => {}} fixedWeeks />
)

// Today is in the month but not its first week, which the server can't know.
export const WeekNoToday = () => (
  <Calendar
    defaultView='week'
    defaultMonth='2026-11-01'
    selected={null}
    onSelect={() => {}}
  />
)
