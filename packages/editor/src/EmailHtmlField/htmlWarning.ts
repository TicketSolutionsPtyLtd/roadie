import { unsafeHrefScheme } from '@oztix/roadie-core/utils'

const URL_ATTRIBUTES = ['href', 'src', 'action', 'formaction', 'xlink:href']
const RASTER_DATA_IMAGE =
  /^data:image\/(?:png|jpe?g|gif|webp|avif|bmp|x-icon)[;,]/i

function scriptScheme(
  element: Element,
  attribute: string,
  value: string
): 'javascript:' | 'vbscript:' | 'data:' | null {
  const scheme = unsafeHrefScheme(value)
  if (scheme === 'javascript:' || scheme === 'vbscript:') return scheme
  if (scheme === 'data:') {
    if (
      element.localName === 'img' &&
      attribute === 'src' &&
      RASTER_DATA_IMAGE.test(value.trimStart())
    ) {
      return null
    }
    return scheme
  }
  return null
}

// An attribute is a handler only when the element runs it, unlike `only`.
const isHandler = (element: Element, name: string) =>
  /^on[a-z]+$/.test(name) && name in element

/** Names what in the HTML runs code, which mail clients never run. */
export function htmlWarning(html: string): string | null {
  const page = new DOMParser().parseFromString(html, 'text/html')
  const handlers = new Set<string>()
  const schemes = new Set<string>()
  let scripts = false
  for (const element of page.querySelectorAll('*')) {
    if (element.localName === 'script') scripts = true
    for (const { name, value } of element.attributes) {
      if (isHandler(element, name)) handlers.add(name)
      if (URL_ATTRIBUTES.includes(name)) {
        const scheme = scriptScheme(element, name, value)
        if (scheme) schemes.add(scheme)
      }
    }
  }
  const found = [
    scripts && 'a script',
    handlers.size === 1 && `an ${[...handlers][0]} attribute`,
    handlers.size > 1 && `${list([...handlers])} attributes`,
    ...[...schemes].map((scheme) => `a ${scheme} link`)
  ].filter((item): item is string => Boolean(item))
  if (found.length === 0) return null
  return `This HTML has ${list(found)}. Mail clients won't run its scripts, and the preview doesn't either.`
}

// Intl.ListFormat's en-AU adds a serial comma in WebKit only.
const list = (items: string[]) =>
  items.length < 2
    ? items.join('')
    : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`
