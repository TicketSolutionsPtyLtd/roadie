---
'@oztix/roadie-core': minor
---

Add `is-focus-ring` and `is-focus-ring-within`, and the `--focus-ring-color` and `--focus-ring-color-danger` tokens. `is-focus-ring` gives a control that draws its own ring, such as a custom swatch, the focus ring: hidden at rest, drawn on keyboard focus, and danger when the control has `aria-invalid='true'` or `data-invalid`. `is-focus-ring-within` draws it on an ancestor while something inside has keyboard focus. Every focus ring now reads the two tokens, so a theme sets them in one place.

Every focus ring is now accent, or danger on an invalid control, whatever the intent around it. The base `:focus-visible` ring, `is-focusable`, `is-focusable-overlay`, `is-interactive`, and `is-interactive-within` used to take the nearest intent's step 9, so neutral elements had a grey ring and a button inside `intent-brand` had a brand one. Fields were already accent.

Dark mode's focus ring is brighter: accent or danger step 11 at 50%, where it was step 9 at 30%, which all but vanished on a dark surface. `--focus-ring-opacity` is 50% inside `.dark`.
