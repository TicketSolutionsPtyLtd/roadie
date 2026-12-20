---
'@oztix/roadie-charts': patch
'@oztix/roadie-components': patch
---

Dependency patch and minor updates: @tanstack/charts and @tanstack/react-charts 1.5.1 in charts, which build mixed Canvas and SVG layers in linear time, and @tanstack/react-virtual 3.15.3 in components. The record views' first load grows by up to about 1.9 KB brotli (`./record-table`), while their full size shrinks by about the same. No peer range changes.
