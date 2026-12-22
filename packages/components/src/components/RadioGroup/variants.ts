import { cva } from 'class-variance-authority'

export const radioGroupVariants = cva('flex flex-wrap', {
  variants: {
    direction: {
      vertical: 'flex-col',
      horizontal: 'flex-row gap-4'
    },
    size: {
      sm: '',
      md: '',
      lg: ''
    }
  },
  compoundVariants: [
    { direction: 'vertical', size: 'sm', className: 'gap-0.5' },
    { direction: 'vertical', size: 'md', className: 'gap-1' },
    { direction: 'vertical', size: 'lg', className: 'gap-2' }
  ],
  defaultVariants: {
    direction: 'vertical',
    size: 'md'
  }
})

export const radioGroupItemVariants = cva(
  'flex cursor-pointer select-none items-center has-[[data-disabled]]:pointer-events-none has-[[data-disabled]]:opacity-50',
  {
    variants: {
      emphasis: {
        subtler: 'gap-2 rounded-lg px-1.5 emphasis-subtler is-interactive',
        normal:
          'justify-between gap-3 rounded-xl p-4 emphasis-normal is-interactive is-focus-ring-within'
      },
      size: {
        sm: '',
        md: '',
        lg: ''
      },
      // Read with data-invalid on the same element, which the ring reads too.
      invalid: { true: '', false: '' }
    },
    compoundVariants: [
      {
        emphasis: 'normal',
        invalid: false,
        className:
          'has-[:checked]:bg-[var(--color-accent-2)] has-[:checked]:border-[var(--color-accent-9)]'
      },
      {
        emphasis: 'normal',
        invalid: true,
        className:
          'data-[invalid]:bg-[var(--color-danger-2)] data-[invalid]:border-[var(--color-danger-9)]'
      },
      { emphasis: 'subtler', size: 'sm', className: 'py-0.5' },
      { emphasis: 'subtler', size: ['md', 'lg'], className: 'py-1' }
    ],
    defaultVariants: {
      emphasis: 'subtler',
      size: 'md',
      invalid: false
    }
  }
)

export type RadioGroupSize = 'sm' | 'md' | 'lg'

export const radioGroupItemSizes = {
  sm: { circle: 'size-4', dot: 'size-2', label: 'text-sm' },
  md: { circle: 'size-5', dot: 'size-2.5', label: 'text-sm' },
  lg: { circle: 'size-6', dot: 'size-3', label: 'text-base' }
} satisfies Record<
  RadioGroupSize,
  { circle: string; dot: string; label: string }
>

export const radioGroupItemTrailingClassName =
  'ms-auto shrink-0 text-sm text-subtle tabular-nums'
