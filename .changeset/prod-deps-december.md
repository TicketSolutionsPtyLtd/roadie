---
'@oztix/roadie-core': patch
'@oztix/roadie-charts': patch
'@oztix/roadie-components': patch
'@oztix/roadie-editor': patch
'@oztix/roadie-widgets': patch
---

Dependency patch and minor updates: tailwind-merge 3.7.2 in core, @tanstack/charts and @tanstack/react-charts 1.5.0 in charts, @tanstack/react-virtual 3.14.31 in components, Tiptap 3.35.1 in the editor, and focus-trap 8.2.6 in widgets. `cn()` picks up tailwind-merge's merge fixes, such as `mask-circle` and `mask-ellipse` replacing each other and `--spacing()` arbitrary values counting as lengths, and grows by about 330 B brotli, which every small subpath that uses it carries. The charts root and `./dashboard-view` grow by about 6 KB brotli with @tanstack/charts 1.5.0. No peer range changes.
