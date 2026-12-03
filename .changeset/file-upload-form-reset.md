---
'@oztix/roadie-components': patch
---

`FileUpload` empties when its form resets, or goes back to its `defaultValue`, and clears any rejection message. A controlled `FileUpload` gets the reset value through `onValueChange`. Before, the hidden file input emptied but the field kept showing the file.
