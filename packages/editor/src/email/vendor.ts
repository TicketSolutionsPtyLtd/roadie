// What `renderEmail` runs, bundled into this one file of `dist` by
// tsdown.config.ts. As dependencies, they'd bring each app old parsers with
// advisories, which this repo's overrides and patches can't reach.
export { convert } from 'html-to-text'
export { default as mjml2html } from 'mjml'
