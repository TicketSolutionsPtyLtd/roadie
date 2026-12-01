# 0017 Emphasis state is values one rule swaps

## Context

Each interactive emphasis preset nested its own focus, hover, and pressed
selector lists. The lists had drifted apart, so one state change meant
editing every preset, and they replaced any fill or shadow class a caller
added. The ticket Card copied those lists into its own sheet to get the same
states, and drifted with them (INNO-1683, INNO-1674).

## Decision

Emphasis state is values, not selectors. Each preset declares its fill and
shadow at rest, on hover, and when pressed, and its lift on hover. One shared
rule on `is-interactive` and `is-interactive-within` swaps them in. The state
variables don't inherit and only that rule sets them, so a preset applied
through a variant, such as `not-data-[pressed]:emphasis-normal`, keeps its
hover. A fill, border, or shadow class a caller adds wins in every state.

The variables stay internal: apps get the emphasis classes, not the values
behind them. The ticket Card stays off the emphasis classes and declares its
own values for the shared rule to swap.

The maintainer approved this one-way door in the shared cascade on 25
November 2026. The rule itself is on the
[interactions page](../src/app/foundations/interactions/page.mdx#emphasis-and-interaction).

## Consequences

A checked Checkbox or RadioGroup card keeps its accent fill on hover, and an
open subtler Select keeps its open fill. A new preset declares its values and
gets every state for free; a new state is an edit to the shared rule, not
to every preset.

Revisit if an app needs a ticket-like surface and asks for the state
variables as API (INNO-1684).

## Links

- [#1034](https://github.com/TicketSolutionsPtyLtd/roadie/pull/1034), presets declare their state values
- [#1042](https://github.com/TicketSolutionsPtyLtd/roadie/pull/1042), one shared rule owns emphasis state
- [#1058](https://github.com/TicketSolutionsPtyLtd/roadie/pull/1058), the ticket Card reads the values
- INNO-1683, the emphasis state series
- INNO-1674, the ticket Card's copied state
- [Interactions foundations, emphasis and interaction](../src/app/foundations/interactions/page.mdx#emphasis-and-interaction)
