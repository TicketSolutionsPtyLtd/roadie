'use client'

import { type RefAttributes, useLayoutEffect, useMemo, useState } from 'react'

import { Slider as SliderPrimitive } from '@base-ui/react/slider'

import { mergeClassName } from '../../utils/mergeClassName'
import { mergeRefs } from '../../utils/mergeRefs'
import { useSliderContext } from './SliderContext'
import { sliderThumbVariants } from './variants'

export type SliderThumbProps = SliderPrimitive.Thumb.Props &
  RefAttributes<HTMLDivElement>

export function SliderThumb({
  className,
  inputRef: inputRefProp,
  'aria-describedby': ariaDescribedBy,
  ...props
}: SliderThumbProps) {
  const { size, invalid, describedBy, fieldId } = useSliderContext()
  const isFirstThumb = (props.index ?? 0) === 0
  const [input, setInput] = useState<HTMLInputElement | null>(null)
  const mergedInputRef = useMemo(
    () => mergeRefs(setInput, inputRefProp),
    [inputRefProp]
  )

  // Base UI only sets aria-invalid and the input id from its own Field, and
  // the input is rendered inside the thumb with no prop to reach it.
  useLayoutEffect(() => {
    if (invalid) input?.setAttribute('aria-invalid', 'true')
    else input?.removeAttribute('aria-invalid')
  }, [input, invalid])

  useLayoutEffect(() => {
    if (fieldId && isFirstThumb) input?.setAttribute('id', fieldId)
  }, [input, fieldId, isFirstThumb])

  return (
    <SliderPrimitive.Thumb
      data-slot='slider-thumb'
      data-invalid={invalid || undefined}
      inputRef={mergedInputRef}
      aria-describedby={
        [describedBy, ariaDescribedBy].filter(Boolean).join(' ') || undefined
      }
      className={mergeClassName(sliderThumbVariants({ size }), className)}
      {...props}
    />
  )
}

SliderThumb.displayName = 'Slider.Thumb'
