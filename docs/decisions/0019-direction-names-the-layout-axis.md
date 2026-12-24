# 0019 `direction` names the layout axis

## Context

Nine components named the way their items run `direction`: Calendar, Card,
Carousel, CheckboxGroup, Logo, RadioGroup, Slider, Tabs and ToggleGroup.
Separator, Sortable and Toolbar named it `orientation`, as Base UI and ARIA
do. Nothing said which to use, so each new component guessed (INNO-1796).

## Decision

The prop is `direction`, `'horizontal' | 'vertical'`. Where a component wraps
a Base UI or Ark one, it omits `orientation` from the props it passes through
and maps `direction` to it.

Separator, Sortable and Toolbar take `direction`. Their `orientation` still
works, is `@deprecated`, and goes in v3.0.0. `direction` wins when both are
set. The other way round would have deprecated a prop on nine components
instead of three.

These keep their names, as they aren't this prop:

- `ScrollArea.Scrollbar`'s `orientation` is Base UI's, passed straight through.
- Marquee's and Toast's `direction` say which way something moves.
- StackedBars' `orientation` is saved in dashboard documents.

## Consequences

A new component with a layout axis takes `direction`, and never
`orientation`. The DOM still says `aria-orientation` and `data-orientation`,
so CSS that reads those doesn't change. `separatorVariants` keeps its
`orientation` variant until v3.0.0, as apps can import it.

## Links

- INNO-1796, and INNO-1037, which found the split
- `packages/components/src/components/Separator/index.tsx`
