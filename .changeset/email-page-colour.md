---
'@oztix/roadie-editor': minor
---

Add a `page` colour to the email theme and a `page` section look, so an email's content sends as a card on its page and a footer can sit below the card, on the page.

`renderEmail` now draws every email's content as a card in the theme's `background` on its `page` colour, `#f5fafe` by default, with 24 pixels of page above and below and corners rounded by 6 pixels. An email that sent on plain white now sends as a white card on a light blue-grey page, with no change to its saved value. Set `page` to the `background` colour to keep the old look. A section with `look: 'page'` sits off the card, on the page, and the editor's section settings offer it as Page. The editor's canvas draws the page around the card too.
