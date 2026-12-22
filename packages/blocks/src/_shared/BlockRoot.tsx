'use client'

import {
  type ComponentProps,
  type MouseEvent,
  useEffect,
  useEffectEvent,
  useImperativeHandle,
  useRef
} from 'react'

import { cn } from '@oztix/roadie-core/utils'

import type { BlockEvent } from '../Provider'
import { useBlocks } from './context'
import { type BlockIntent, intentClass } from './surface'

export type BlockRootProps = Omit<ComponentProps<'section'>, 'onClick'> & {
  block: string
  preset: string
  position?: number
  /** Sets the block's intent, so its marks, tints, and strong action inherit it. */
  intent?: BlockIntent
}

const VIEWED_AT = 0.5
// A block over twice the screen's height never shows half of itself, so it also counts once it fills half the screen.
const THRESHOLDS = Array.from(
  { length: 11 },
  (_, step) => (step * VIEWED_AT) / 10
)

function isViewed(entry: IntersectionObserverEntry) {
  if (entry.intersectionRatio >= VIEWED_AT) return true
  const screen = entry.rootBounds?.height ?? window.innerHeight
  return entry.intersectionRect.height >= screen * VIEWED_AT
}

/** The section every block renders in: names the block for analytics and reports its views and clicks. */
export function BlockRoot({
  block,
  preset,
  position,
  intent,
  className,
  children,
  ref: forwardedRef,
  ...props
}: BlockRootProps) {
  const { onBlockEvent } = useBlocks()
  const ref = useRef<HTMLElement>(null)
  useImperativeHandle(forwardedRef, () => ref.current!)
  const identity = { block, preset, position, id: props.id }
  const reportView = useEffectEvent(() =>
    onBlockEvent?.(event('view', identity))
  )

  const tracking = onBlockEvent != null

  useEffect(() => {
    const element = ref.current
    if (!tracking || !element || typeof IntersectionObserver === 'undefined')
      return
    let reported = false
    const viewed = () => {
      // Firefox and WebKit still run a callback queued in the same frame after its observer disconnects.
      if (reported) return
      reported = true
      ratio.disconnect()
      middle.disconnect()
      reportView()
    }
    const ratio = new IntersectionObserver(
      (entries) => {
        if (entries.some(isViewed)) viewed()
      },
      { threshold: THRESHOLDS }
    )
    // A block many screens tall never shows enough of itself to cross a ratio threshold, so it also counts once it reaches the middle of the screen.
    const middle = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) viewed()
      },
      { rootMargin: '-50% 0px -50% 0px' }
    )
    ratio.observe(element)
    middle.observe(element)
    return () => {
      ratio.disconnect()
      middle.disconnect()
    }
  }, [tracking])

  const report = (clicked: MouseEvent<HTMLElement>, controls: string) => {
    if (!onBlockEvent || !(clicked.target instanceof Element)) return
    const control = clicked.target.closest(controls)
    if (!control || !clicked.currentTarget.contains(control)) return
    const label =
      control.getAttribute('aria-label') || control.textContent?.trim()
    const href = control.getAttribute('href')
    onBlockEvent({
      ...event('click', identity),
      ...(label && { label }),
      ...(href != null && { href })
    })
  }

  return (
    <section
      ref={ref}
      data-block={block}
      data-preset={preset}
      data-position={position}
      data-intent={intent}
      className={cn('@container', intentClass(intent), className)}
      onClick={(clicked) => report(clicked, 'a, button')}
      // A middle click opens a link in a new tab and fires no click. The
      // right button fires this too, but only opens a menu.
      onAuxClick={(clicked) => {
        if (clicked.button === 1) report(clicked, 'a[href]')
      }}
      {...props}
    >
      {children}
    </section>
  )
}

function event(
  action: BlockEvent['action'],
  { block, preset, position, id }: Omit<BlockEvent, 'action'>
): BlockEvent {
  return {
    action,
    block,
    preset,
    ...(position != null && { position }),
    ...(id && { id })
  }
}
