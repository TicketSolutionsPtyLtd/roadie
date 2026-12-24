import { cva } from 'class-variance-authority'

// :has() rows set --list-divider rather than style a descendant, since a
// selector after a :has() restyles every match on the page.
export const listSectionClass = [
  // Buttons shrink-wrap even as block flex; a width would break the -mx bleed.
  // minmax(0,1fr) lets a row shrink below its text, so a long title truncates.
  'grid [&>li]:grid [&>li]:grid-cols-[minmax(0,1fr)] [--list-divider:initial]',
  '[&>li:last-child>*>[data-slot=list-item-content]]:after:bg-transparent',
  // Rows touch unless a gapped emphasis sets it, whatever list this sits in.
  '[--sortable-gap:0px]',
  // The divider hides beside a hovered, current or :focus-visible row (which a
  // click doesn't leave behind); child combinators skip nested groups.
  // A static row (`data-static`) never hovers, and a control inside it shows
  // its own focus.
  '[&>li:is(:hover:not([data-static]),:has(>:is(:focus-visible,[aria-current])))]:[--list-divider:transparent]',
  // `:has()` can't nest, and `:is()` hides the error, so these stay split.
  '[&>li:has(+li:hover:not([data-static]))]:[--list-divider:transparent]',
  '[&>li:has(+li:not([data-static])_:focus-visible)]:[--list-divider:transparent]',
  '[&>li:has(+li_[aria-current])]:[--list-divider:transparent]'
].join(' ')

// `not-has-*` hands the card to each group once the root holds one.
export const listVariants = cva(['group/list', listSectionClass], {
  variants: {
    contained: {
      true: [
        'not-has-[>[data-slot=list-group]]:overflow-hidden',
        'not-has-[>[data-slot=list-group]]:rounded-xl',
        // Variables its rows read, as a selector from each row up to the
        // root's :has() cost every row its own match (INNO-1792).
        'not-has-[>[data-slot=list-group]]:[--list-row-border:0px]',
        'not-has-[>[data-slot=list-group]]:[--list-row-mx:0px]',
        'not-has-[>[data-slot=list-group]]:[--list-row-radius:0px]',
        // Rows beside groups inherit it; each group's section resets it.
        'has-[>[data-slot=list-group]]:[--list-divider:transparent]',
        // The card clips a drop line that straddles its own edge.
        '[&>[data-drop-edge=top]:first-child>[data-slot=sortable-drop-indicator]]:top-0',
        '[&>[data-drop-edge=bottom]:last-child>[data-slot=sortable-drop-indicator]]:bottom-0'
      ],
      false: ''
    },
    // Applied via `data-emphasis` on items and group sections.
    emphasis: { subtler: '', subtle: '', normal: '' }
  },
  compoundVariants: [
    {
      contained: true,
      emphasis: 'subtle',
      class: 'not-has-[>[data-slot=list-group]]:emphasis-subtle'
    },
    {
      contained: true,
      emphasis: 'normal',
      class: 'not-has-[>[data-slot=list-group]]:emphasis-normal'
    },
    {
      contained: false,
      emphasis: ['subtle', 'normal'],
      class:
        'gap-1 [--sortable-gap:--spacing(1)] [&_[data-slot=list-item-content]]:after:bg-transparent'
    }
  ],
  defaultVariants: { contained: false, emphasis: 'subtler' }
})

// Styled off the root's `data-*` so a group needs no context.
export const listGroupSectionClass = [
  'group-data-[emphasis=subtle]/list:gap-1',
  'group-data-[emphasis=normal]/list:gap-1',
  'group-data-[emphasis=subtle]/list:[--sortable-gap:--spacing(1)]',
  'group-data-[emphasis=normal]/list:[--sortable-gap:--spacing(1)]',
  'group-data-[contained]/list:overflow-hidden',
  'group-data-[contained]/list:rounded-xl',
  'group-data-[contained]/list:[&>[data-drop-edge=top]:first-child>[data-slot=sortable-drop-indicator]]:top-0',
  'group-data-[contained]/list:[&>[data-drop-edge=bottom]:last-child>[data-slot=sortable-drop-indicator]]:bottom-0',
  'group-data-[contained]/list:[&_[data-slot=list-item]]:rounded-none',
  'group-data-[contained]/list:[&_[data-slot=list-item]]:border-0',
  'group-data-[contained=subtle]/list:emphasis-subtle',
  'group-data-[contained=normal]/list:emphasis-normal'
].join(' ')

// Margin, not a root gap, so loose rows keep their tighter rhythm.
export const listGroupVariants = cva(['grid gap-1.5 mt-6'])

// Matches the rows' bleed so the title aligns with theirs.
export const listGroupTitleVariants = cva([
  'px-3 text-sm font-semibold text-subtler',
  'group-data-[emphasis=subtler]/list:-mx-3'
])

// `selected` skips group emphasis, which is more specific and would win.
// Rows beside a contained root's groups take its emphasis from their own side,
// so the selector after the root's :has() ends on a class.
const listItemContainedClasses = [
  '[[data-contained=subtle]:has(>[data-slot=list-group])>li>&]:emphasis-subtle',
  '[[data-contained=normal]:has(>[data-slot=list-group])>li>&]:emphasis-normal'
]

export const listItemVariants = cva(
  [
    'flex min-h-11 items-stretch px-3 text-left',
    'rounded-(--list-row-radius,var(--radius-xl)) border-[length:var(--list-row-border,1px)]',
    // Only subtler bleeds: nothing paints at rest, so the pill needs room.
    'group-data-[emphasis=subtler]/list:mx-[var(--list-row-mx,--spacing(-3))]',
    ...listItemContainedClasses
  ],
  {
    variants: {
      // False for a row whose link or control sits inside it, styled by `is-interactive-within`.
      interactive: { true: 'is-interactive', false: '' },
      selected: {
        true: 'intent-accent emphasis-subtle',
        false: [
          'emphasis-subtler',
          'group-data-[emphasis=subtle]/list:emphasis-subtle',
          'group-data-[emphasis=normal]/list:emphasis-normal'
        ]
      }
    },
    defaultVariants: { interactive: true, selected: false }
  }
)

// Padding lives here, not on the row, so the divider starts at the title.
export const listItemLeadingClass = 'flex shrink-0 items-center py-3 pr-3'

// A pseudo-element hairline sits in the gap between rows and takes no layout.
export const listItemContentClass = [
  'relative flex min-w-0 flex-1 items-center gap-3 py-3',
  'after:pointer-events-none after:absolute after:inset-x-0 after:h-px',
  'after:-bottom-px after:bg-[var(--list-divider,var(--intent-border-subtle))]'
].join(' ')

export const listItemBodyClass = 'grid min-w-0 flex-1 gap-0.5'
export const listItemTitleClass =
  'min-w-0 flex-1 truncate font-semibold text-strong'
export const listItemDescriptionClass = 'truncate text-sm text-subtle'

export const listItemTrailingClass = 'flex shrink-0 items-center gap-2'
export const listItemChevronClass = 'size-5 shrink-0 text-subtle'
