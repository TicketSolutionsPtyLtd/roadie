---
'@oztix/roadie-editor': patch
---

Bundle the email renderer into the editor, so installing it no longer brings MJML's and html-to-text's older parsers, or the audit advisories they carry. `renderEmail` sends the same HTML and text.

- If your Next.js app added `mjml` to its dependencies and to `serverExternalPackages` for `renderEmail`, you can remove both.
- `renderEmail` needs no Node modules now. Keep it on your server, as it's about 170 KB gzipped.
