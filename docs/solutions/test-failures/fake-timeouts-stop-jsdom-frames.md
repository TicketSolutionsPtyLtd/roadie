---
title: Faking setTimeout can stop jsdom's animation frames for the rest of a test file
date: 2026-12-24
category: test-failures
module: components
tags: [vitest, jsdom, fake-timers, requestanimationframe, base-ui, flaky]
problem_type: test_failure
---

## Symptom

`QueryField.test.tsx` failed now and then in the `check` job, on commits that
didn't touch it: "ends the edit on Enter with no new value to take, closing the
values" found its listbox still open after a second. The list had
`data-closed` and `data-ending-style`, so it had closed but never unmounted.

## Cause

jsdom runs every animation frame off one `setTimeout`, and asks for another
only once that one has run. `vi.useFakeTimers({ toFake: ['setTimeout'] })`
fakes the one jsdom calls too. If a frame is asked for while timers are fake
and is still waiting at `vi.useRealTimers()`, its timer never runs. jsdom goes
on waiting for it, so no later frame in the file runs either.

Base UI waits for a frame before it unmounts a closed popup. An earlier test
in the file faked timers, and this was the first test after it to check that a
popup had gone.

It was rare because a real frame is usually waiting when the timers are faked,
and that one still runs.

## Fix

Run what's waiting before the real timers come back:

```ts
onTestFinished(() => {
  vi.runAllTimers()
  vi.useRealTimers()
})
```

`onTestFinished` runs after the cleanup in `afterEach`, so frames that
unmounting asks for run too. A browser has its own frames, so this only
affects jsdom tests.
