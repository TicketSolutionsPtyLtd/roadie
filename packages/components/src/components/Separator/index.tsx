import type { ComponentProps } from 'react'

import { type VariantProps, cva } from 'class-variance-authority'

import { cn } from '@oztix/roadie-core/utils'

export const separatorVariants = cva('border-subtle border-solid', {
  variants: {
    orientation: {
      horizontal: 'h-px w-full border-t',
      vertical: 'w-px self-stretch border-l'
    }
  },
  defaultVariants: {
    orientation: 'horizontal'
  }
})

export interface SeparatorProps
  extends ComponentProps<'div'>, VariantProps<typeof separatorVariants> {
  /**
   * Which way the line runs.
   * @default 'horizontal'
   */
  direction?: 'horizontal' | 'vertical'
  /** @deprecated Use `direction`. Will be removed in v3.0.0. */
  orientation?: VariantProps<typeof separatorVariants>['orientation']
}

export function Separator({
  className,
  orientation,
  direction = orientation ?? 'horizontal',
  ...props
}: SeparatorProps) {
  return (
    <div
      role='separator'
      aria-orientation={direction}
      data-slot='separator'
      className={cn(separatorVariants({ orientation: direction, className }))}
      {...props}
    />
  )
}

Separator.displayName = 'Separator'
