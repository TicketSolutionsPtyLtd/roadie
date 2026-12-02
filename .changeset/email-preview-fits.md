---
'@oztix/roadie-editor': patch
---

Fix the `email` preset's Preview overflowing a narrow editor. Its bar now wraps before it would overflow, its labels give way to icons below the width they need, and the frame scales to the editor's width rather than the bar's. The canvas also leaves the frame showing under the Preview text and at its foot.
