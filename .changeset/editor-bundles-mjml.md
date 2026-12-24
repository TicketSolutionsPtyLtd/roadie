---
'@oztix/roadie-editor': patch
---

Bundle the email renderer into the editor, so installing it no longer brings MJML's and html-to-text's older parsers, or the audit advisories they carry. `renderEmail` sends the same HTML.

- If your Next.js app added `mjml` to its dependencies and to `serverExternalPackages` for `renderEmail`, you can remove both.
- `renderEmail` needs no Node modules now. Keep it on your server, as it's about 65 KB gzipped.
- The plain-text part comes from the editor's own converter. It reads the same, apart from a few rare list numbers, such as Roman numerals past 3,999, and quotes and lists stop setting in once little width is left.
- `renderEmail` refuses an email past a set size or depth, with a `RangeError` whose `code` is `EMAIL_TOO_LARGE`. An email can hold 2,000,000 characters, not counting embedded images. HTML can nest 512 deep. A design can hold 10,000 blocks and runs of text, and nest 100 deep.
