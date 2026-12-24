---
'@oztix/roadie-editor': minor
---

Add data blocks to email designs, filled from an app's data when the email is sent. The `email` preset now takes an app's `extensions`, and `renderEmail` takes `blocks`, a resolver for each block by its node's name, and `recipient`, who the email is for.

- A block saves only its inputs. It shows in `/` and the Blocks drawer, and uses the same label, content states, and settings as one in the `blocks` preset.
- A resolver gets the block's attrs and `{ recipient, values, syntax }`, and can be async. All of them run at once.
- It returns `{ layout: 'card' | 'list', items }`, which Roadie draws in the email's theme and spaces so each item reads as one, or MJML's JSON. Text, a heading, a button, an image, or columns after a data block sit at least 32px below it, unless its MJML sets its own padding. Both are escaped, and only an `mj-raw` node sends HTML. A layout tag such as `mj-section` throws.
- A block with no resolver is left out of the email.

New types in `@oztix/roadie-editor/email`: `EmailBlocks`, `EmailBlockResolver`, `EmailBlockOutput`, `EmailBlockLayout`, `EmailBlockItem`, `EmailSendContext`, `EmailRecipient`, and `MjmlJson`. An app block offers no settings while it's in a frozen section.
