---
title: A hydration fixture passes until the month changes
date: 2026-12-03
category: test-failures
module: components
tags:
  [
    vitest,
    browser-mode,
    hydration,
    fake-timers,
    Date,
    serverRender,
    Calendar,
    fixedWeeks
  ]
problem_type: test_failure
---

## Symptom

On 1 December 2026 the hydration check for the Calendar `NoToday` fixture
started failing at 390px and 1280px, on every PR at once, with no change to
the Calendar: `host resized 0, -48`, one week shorter after hydrating. It had
passed all of November. Five CI runs went red across four PRs before #1168
fixed that fixture.

## Cause

`src/hydration.browser.test.tsx` renders each fixture to a string in Node
(the `serverRender` command) and hydrates it in Chromium, and both read the
real clock. A fixture whose paint depends on today, through `new Date()`,
`Date.now()`, or a component that reads today once it hydrates, paints the
day the run happens. The Calendar's server render shows a stand-in month that
fills six weeks; the client shows the current month. November 2026 fills six
weeks too, so the two matched until December, which fills five. Any fixture
that reads the clock can pass for weeks and then fail on a date boundary
nobody chose.

## Fix

The hydration run stops the clock at one moment, on both sides
(`NOW` in `hydration.browser.test.tsx`, in a six-week month):

- The client fakes `Date` only, so the harness's settling waits keep real
  timers and frames:

  ```ts
  vi.useFakeTimers({ toFake: ['Date'], now: NOW })
  ```

- `serverRender(file, name, now)` swaps Node's `Date` for one stopped at
  `now` around `renderToString`, which is synchronous, so nothing else in
  Node sees it.

A test in the same file renders a fixture that prints `new Date()` and
checks the server and client read the same moment, so the pin can't quietly
drop away. A behaviour that differs by month, like `fixedWeeks` in a
five-week month, gets its own test that sets today, as #1168's Calendar
browser test does, rather than waiting for the calendar to reach it.

Related: [no-clock-read-during-server-render](../rsc-patterns/no-clock-read-during-server-render.md).
