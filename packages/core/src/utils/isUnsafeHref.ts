// Mirrors the WHATWG URL parser: browsers drop tab, LF and CR anywhere and
// trim leading C0 controls and spaces, so `java\tscript:` and `\x00javascript:` still run.
// Leading Unicode whitespace is trimmed too, to fail closed.
const URL_STRIPPED_CHARS = /[\t\n\r]/g
// eslint-disable-next-line no-control-regex -- matching C0 controls is the point
const LEADING_C0_OR_WHITESPACE = /^[\u0000-\u0020\s]+/
const UNSAFE_SCHEME = /^(javascript|data|vbscript|blob|file):/i

export type UnsafeHrefScheme =
  | 'javascript:'
  | 'data:'
  | 'vbscript:'
  | 'blob:'
  | 'file:'

const asParsed = (url: string) =>
  url.replace(URL_STRIPPED_CHARS, '').replace(LEADING_C0_OR_WHITESPACE, '')

/**
 * The unsafe protocol an `href` uses (`javascript:`, `data:`, `vbscript:`,
 * `blob:`, or `file:`), ignoring case and the characters browsers strip before
 * a scheme, or `null` when the protocol is safe.
 */
export function unsafeHrefScheme(href: string): UnsafeHrefScheme | null {
  const match = UNSAFE_SCHEME.exec(asParsed(href))
  return match ? (`${match[1]!.toLowerCase()}:` as UnsafeHrefScheme) : null
}

/**
 * Whether an `href` uses a protocol that can run script or read local data
 * (`javascript:`, `data:`, `vbscript:`, `blob:`, or `file:`). Render `#`
 * instead of an href this returns true for.
 */
export function isUnsafeHref(href: string): boolean {
  return unsafeHrefScheme(href) !== null
}

/** As `isUnsafeHref`, for an image `src`, which may also be a `blob:` URL. */
export function isUnsafeImageSrc(src: string): boolean {
  const scheme = unsafeHrefScheme(src)
  return scheme !== null && scheme !== 'blob:'
}
