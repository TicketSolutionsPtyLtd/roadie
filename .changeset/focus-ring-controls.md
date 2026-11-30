---
'@oztix/roadie-components': patch
---

Update `Checkbox`, `RadioGroup`, `Switch`, `Slider`, and `Steps` to draw their focus rings with core's `is-focus-ring` and `is-focus-ring-within`. Their rings look the same, except an invalid `Checkbox` or `RadioGroup` card, whose row now rings danger like its box. The colour, border, and ring transitions take the `is-interactive` timings.
