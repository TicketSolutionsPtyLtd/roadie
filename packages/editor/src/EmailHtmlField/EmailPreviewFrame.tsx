'use client'

import { type ReactNode, useLayoutEffect, useRef, useState } from 'react'

import { DesktopIcon, DeviceMobileIcon } from '@phosphor-icons/react'

import { ToggleGroup } from '@oztix/roadie-components/toggle-group'
import { cn } from '@oztix/roadie-core/utils'

import { STRONG_BUTTON_CLASS } from '../email/strongButton'

export type PreviewWidth = 'desktop' | 'phone'

// Pixels, not rem: mail clients lay an email out in CSS pixels.
const PREVIEW_WIDTH: Record<PreviewWidth, number> = { desktop: 600, phone: 375 }
const PREVIEW_HEIGHT = 640

type PreviewWidthToggleProps = {
  value: PreviewWidth
  onValueChange: (width: PreviewWidth) => void
  className?: string
  /** Hides the labels, leaving the icons, to fit a narrow bar. */
  labelClassName?: string
}

/** Desktop at 600 pixels, an email's width, or a phone's 375. */
export function PreviewWidthToggle({
  value,
  onValueChange,
  className,
  labelClassName
}: PreviewWidthToggleProps) {
  return (
    <ToggleGroup
      aria-label='Preview width'
      size='sm'
      className={className}
      value={[value]}
      onValueChange={([next]) => next && onValueChange(next as PreviewWidth)}
    >
      <ToggleGroup.Item value='desktop'>
        <DesktopIcon weight='bold' className='size-4' aria-hidden />
        <span className={labelClassName}>Desktop</span>
      </ToggleGroup.Item>
      <ToggleGroup.Item value='phone'>
        <DeviceMobileIcon weight='bold' className='size-4' aria-hidden />
        <span className={labelClassName}>Phone</span>
      </ToggleGroup.Item>
    </ToggleGroup>
  )
}

// Inverts the email and turns its hues back, then inverts images and strong
// buttons again, so they keep their colours, as most mail apps that force dark
// mode on an email do. The email's own dark styles are off, or they'd be
// inverted back to light.
const SIMULATED_DARK = `<meta name="color-scheme" content="light only"><style>html{filter:invert(1) hue-rotate(180deg);background:#fff}img,picture,video,.${STRONG_BUTTON_CLASS}{filter:invert(1) hue-rotate(180deg)}</style>`

function insertAfterTag(html: string, match: RegExpExecArray | null) {
  if (!match) return null
  const close = html.indexOf('>', match.index + match[0].length)
  if (close < 0) return null
  return html.slice(0, close + 1) + SIMULATED_DARK + html.slice(close + 1)
}

/** The email's HTML with the forced dark mode some mail apps apply. */
export function simulatedDark(html: string) {
  const headClose = /<\/head>/i.exec(html)
  if (headClose) {
    return (
      html.slice(0, headClose.index) +
      SIMULATED_DARK +
      html.slice(headClose.index)
    )
  }
  // After whatever must come first, so a doctype still sets standards mode.
  return (
    insertAfterTag(html, /<html/i.exec(html)) ??
    insertAfterTag(html, /^\s*<!doctype/i.exec(html)) ??
    SIMULATED_DARK + html
  )
}

type EmailPreviewFrameProps = {
  html: string
  width: PreviewWidth
  /**
   * Dark simulates a mail app that forces dark mode on the email; the frame
   * itself stays light, as such an app reads the email.
   */
  colorScheme?: 'light' | 'dark'
  busy?: boolean
  /** Shown above the frame, at its width, such as an inbox's row. */
  header?: ReactNode
}

/**
 * An email's HTML in a sandboxed frame, laid out at a desktop's or a phone's
 * width and scaled down to fit when there's less room.
 */
export function EmailPreviewFrame({
  html,
  width,
  colorScheme = 'light',
  busy = false,
  header
}: EmailPreviewFrameProps) {
  const roomRef = useRef<HTMLDivElement>(null)
  const [room, setRoom] = useState<number | null>(null)
  useLayoutEffect(() => {
    const element = roomRef.current
    if (!element) return
    setRoom(element.clientWidth)
    const observer = new ResizeObserver(() => setRoom(element.clientWidth))
    observer.observe(element)
    return () => observer.disconnect()
  }, [])
  const laidOut = PREVIEW_WIDTH[width]
  const scale = room ? Math.min(1, room / laidOut) : 1
  const dark = colorScheme === 'dark'
  return (
    <div
      aria-busy={busy || undefined}
      className='grid rounded-xl emphasis-sunken p-3'
    >
      <div ref={roomRef} className='grid min-w-0'>
        <div
          className='grid grid-cols-[minmax(0,1fr)] gap-2 justify-self-center'
          // Measured, as the scale is: no utility knows the room.
          style={{ width: laidOut * scale }}
        >
          {header}
          <div style={{ height: PREVIEW_HEIGHT * scale }}>
            <iframe
              title='Email preview'
              // No tokens: no scripts, forms, popups, navigation or same origin.
              sandbox=''
              srcDoc={dark ? simulatedDark(html) : html}
              style={{
                width: laidOut,
                height: PREVIEW_HEIGHT,
                transform: scale < 1 ? `scale(${scale})` : undefined,
                transformOrigin: '0 0',
                colorScheme: 'light'
              }}
              className={cn(
                'rounded-sm transition-opacity',
                dark
                  ? 'bg-(--color-neutral-light-13)'
                  : 'bg-(--color-neutral-light-0)',
                busy && 'opacity-60'
              )}
            />
          </div>
        </div>
      </div>
    </div>
  )
}
