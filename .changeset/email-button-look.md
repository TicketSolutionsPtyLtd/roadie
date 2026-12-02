---
'@oztix/roadie-editor': minor
---

Draw email buttons as Roadie draws a large button: a bold pill 48px tall, in the editor and in what `renderEmail` sends (it sent 8px corners and a shorter button). Add `buttonRadius` to `EmailTheme` for squarer corners, in pixels, such as `'6px'`. Selecting a whole section no longer turns the text in it, a strong button's label included, the email's text colour, and selecting a strong button's label keeps it legible on its fill. `renderEmail` gives each strong button's cell the `roadie-button-strong` class, which Preview's Dark uses to keep a strong button's fill and label, as most mail apps that force dark mode do.
