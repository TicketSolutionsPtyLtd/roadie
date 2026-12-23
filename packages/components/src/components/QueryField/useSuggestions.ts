'use client'

import { useRef, useState } from 'react'

import { useIsomorphicLayoutEffect } from '../../utils/useIsomorphicLayoutEffect'
import type { QueryFieldSuggestionGroup } from './types'

type Groups<Value> = readonly QueryFieldSuggestionGroup<Value>[]

type Suggest<Value> = (
  inputValue: string
) => Groups<Value> | Promise<Groups<Value>>

type Suggestions<Value> = {
  groups: Groups<Value>
  /** The text these groups were asked for. */
  inputValue: string
  step: string | undefined
  /** The request that brought them, so a retry of the same text still loads. */
  request: number
  failed?: boolean
}

function requestKey(inputValue: string, step: string | undefined) {
  return `${step ?? ''}\u0000${inputValue}`
}

const NONE: readonly never[] = []
const NONE_YET: readonly never[] = []

function isThenable<T>(value: T | PromiseLike<T>): value is PromiseLike<T> {
  return value != null && typeof (value as PromiseLike<T>).then === 'function'
}

// Asks again when the text, the open state, the step (the pending field and
// its operator) or its version changes, not when `suggest` does, so an inline
// function doesn't loop. A new version keeps the step's suggestions meanwhile.
// An effect asks first. Once `suggest` answers without a promise, the render
// for each key asks, so the key and its suggestions paint in one render.
// A `suggest` that fetches stays in the effect, so a render React drops
// doesn't fetch.
export function useSuggestions<Value>(
  suggest: Suggest<Value>,
  inputValue: string,
  open: boolean,
  step: string | undefined,
  version?: string
) {
  const [suggestions, setSuggestions] = useState<Suggestions<Value>>({
    groups: NONE_YET,
    inputValue: '',
    step: undefined,
    request: 0
  })
  const [requested, setRequested] = useState<{ id: number; key: string }>()
  const requests = useRef(0)
  // The last text a synchronous `suggest` answered, and in which step, or the
  // promise it gave in place of an answer, for the effect to wait on.
  const [asked, setAsked] = useState<{
    inputValue: string
    stepKey: string
    promise?: PromiseLike<Groups<Value>>
  }>()
  const stepKey = `${step ?? ''}\u0000${version ?? ''}`
  // Only typing: a new step or an opening list goes through the effect, whose
  // render with nothing listed drops the highlight.
  if (
    asked &&
    open &&
    asked.stepKey === stepKey &&
    asked.inputValue !== inputValue
  ) {
    const result = suggest(inputValue)
    if (isThenable(result)) {
      // The effect handles a failure, but never runs for a dropped render.
      result.then(undefined, () => {})
      setAsked({ inputValue, stepKey, promise: result })
    } else {
      setAsked({ inputValue, stepKey })
      setSuggestions({ groups: result, inputValue, step, request: 0 })
      if (requested) setRequested(undefined)
    }
  }
  if (asked && !open) setAsked(undefined)
  const answered =
    asked?.stepKey === stepKey && asked.inputValue === inputValue
      ? asked
      : undefined

  const latest = useRef({ suggest, answered, stepKey })
  useIsomorphicLayoutEffect(() => {
    latest.current = { suggest, answered, stepKey }
  })

  useIsomorphicLayoutEffect(() => {
    const { suggest, answered, stepKey } = latest.current
    if (!open || (answered && !answered.promise)) return
    let current = true
    const request = ++requests.current
    const result = answered?.promise ?? suggest(inputValue)
    if (!isThenable(result)) {
      setAsked({ inputValue, stepKey })
      setSuggestions({ groups: result, inputValue, step, request })
      setRequested(undefined)
      return
    }
    setAsked(undefined)
    setRequested({ id: request, key: requestKey(inputValue, step) })
    result.then(
      (groups) => {
        if (current) setSuggestions({ groups, inputValue, step, request })
      },
      () => {
        if (current)
          setSuggestions({
            groups: NONE,
            inputValue,
            step,
            request,
            failed: true
          })
      }
    )
    return () => {
      current = false
    }
  }, [inputValue, open, step, version])

  // A new version of the same text keeps showing what it had; a retry after a
  // failure has nothing to show, so it loads.
  const waiting =
    requested !== undefined &&
    requested.id !== suggestions.request &&
    (suggestions.groups === NONE_YET ||
      suggestions.failed ||
      requested.key !== requestKey(suggestions.inputValue, suggestions.step))
  // Another step's suggestions never show while this step's load.
  return suggestions.step === step
    ? { ...suggestions, loading: waiting }
    : { ...suggestions, groups: NONE, loading: true }
}
