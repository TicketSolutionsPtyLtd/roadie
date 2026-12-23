'use client'

import { useState } from 'react'

import { ImageIcon } from '@phosphor-icons/react'

import { cn } from '@oztix/roadie-core/utils'

import { Image } from '../Image'
import type { RecordImageRatio, RecordPart } from './types'

export type RecordImageProps = {
  part: RecordPart
  row: object
  /** A card's banner, at the part's `ratio`, rather than a 40px thumbnail. */
  banner?: boolean
  /** A banner's `sizes`. @default a phone's full width, up to 40rem */
  sizes?: string
}

/** A banner's shape, and the height that holds it for a 640px image. */
export const BANNER: Record<
  RecordImageRatio,
  { className: string; height: number }
> = {
  video: { className: 'aspect-video', height: 360 },
  square: { className: 'aspect-square', height: 640 },
  portrait: { className: 'aspect-3/4', height: 853 },
  story: { className: 'aspect-9/16', height: 1138 },
  wide: { className: 'aspect-21/9', height: 274 }
}

/** The banner a card's image part draws, or undefined for a card without one. */
export const bannerOf = (part: RecordPart | undefined) =>
  part && BANNER[part.ratio ?? 'video']

/** A record's image, or a neutral tile when it has none, never a broken image. */
export function RecordImage({
  part,
  row,
  banner = false,
  sizes = '(max-width: 40rem) 100vw, 40rem'
}: RecordImageProps) {
  const src = (row as Record<string, unknown>)[part.key]
  const { className: ratioClass, height } = BANNER[part.ratio ?? 'video']
  const shapeClass = banner
    ? cn(ratioClass, 'w-full')
    : 'size-10 shrink-0 rounded-md'
  const [failed, setFailed] = useState<unknown>(undefined)
  if (typeof src !== 'string' || src === '' || failed === src)
    return (
      <span
        data-slot='record-image-placeholder'
        className={cn(
          'grid place-items-center bg-subtle text-subtle',
          shapeClass
        )}
      >
        <ImageIcon
          weight='bold'
          aria-hidden
          className={banner ? 'size-6' : 'size-4'}
        />
      </span>
    )
  return (
    <Image
      src={src}
      alt={part.alt?.(row) ?? ''}
      loading='lazy'
      onError={() => setFailed(src)}
      {...(banner ? { width: 640, height, sizes } : { width: 40, height: 40 })}
      className={cn('block bg-subtle object-cover', shapeClass)}
    />
  )
}
