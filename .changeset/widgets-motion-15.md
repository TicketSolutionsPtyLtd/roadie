---
'@oztix/roadie-widgets': patch
---

Update the `motion` peer range to allow 15 (`^12.0.0 || ^13.0.0 || ^14.0.0 || ^15.0.0`), and build and test the cart against motion 15.0.2. An app that moves to motion 15 carries about 4 to 6.6 KB more brotli in the React and Vue cart drawer and the React cart contents; an app that stays on 12 to 14 is unchanged.
