import { DEFAULT_ACCENT_COLOR } from '@oztix/roadie-core/theme'

/**
 * The colours, font and button corners an email renders in. Mail clients
 * don't read CSS variables, so each colour is a hex value, written into the
 * HTML.
 */
export type EmailTheme = {
  /**
   * The page behind the email's content, which sits on it as a card. A
   * section with the page look sits on it too, outside the card.
   */
  page: string
  /** The content's background, behind every block. */
  background: string
  text: string
  /** The brand's colour, which links and strong buttons take unless set. */
  accent: string
  /** Links in text. The accent by default. */
  link: string
  /** A strong button's fill. The accent by default. */
  button: string
  /** A strong button's label. */
  buttonText: string
  /** A normal button's border. */
  border: string
  /** A subtle button's fill. */
  tint: string
  /** A divider's line. */
  divider: string
  /** A font stack of web-safe fonts, since most clients load no others. */
  fontFamily: string
  /**
   * Every button's corner radius in pixels, such as `'6px'`. A pill by
   * default, as Roadie draws a button. Outlook on Windows draws square
   * corners whatever it is.
   */
  buttonRadius: string
}

/** Roadie's light scales as hex: an Oztix blue accent on a white card. */
export const defaultEmailTheme: Readonly<EmailTheme> = {
  page: '#f5fafe', // neutral-2
  background: '#ffffff', // neutral-light-0
  text: '#16202a', // neutral-light-12
  accent: DEFAULT_ACCENT_COLOR, // brand-light-9
  link: DEFAULT_ACCENT_COLOR,
  button: DEFAULT_ACCENT_COLOR,
  buttonText: '#ffffff', // neutral-light-0
  border: '#c1d1e1', // neutral-7
  tint: '#eaf1f7', // neutral-3
  divider: '#d7e2ed', // neutral-light-5
  fontFamily: 'Helvetica, Arial, sans-serif',
  buttonRadius: '9999px' // rounded-full
}

const HEX_COLOR = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i
// MJML writes these into style attributes unescaped, so no `"`, `;` or `<`.
const FONT_FAMILY = /^[\w\s,'-]+$/
const PIXELS = /^\d{1,4}px$/

const RULES: Record<'colour' | 'font' | 'radius', [RegExp, string]> = {
  colour: [HEX_COLOR, 'a hex colour'],
  font: [FONT_FAMILY, 'a font stack'],
  radius: [PIXELS, 'a length in pixels, such as "6px"']
}

const ruleOf = (key: keyof EmailTheme) =>
  RULES[
    key === 'fontFamily' ? 'font' : key === 'buttonRadius' ? 'radius' : 'colour'
  ]

/**
 * The theme's keys over the default, checked. Throws a TypeError on a colour
 * that isn't a hex value, a font stack with more than names, quotes and
 * commas, or a button radius that isn't a length in pixels.
 */
export function emailTheme(theme: Partial<EmailTheme> = {}): EmailTheme {
  const resolved = { ...defaultEmailTheme }
  for (const key of Object.keys(defaultEmailTheme) as (keyof EmailTheme)[]) {
    const value: unknown = theme[key]
    if (value === undefined) continue
    const [pattern, kind] = ruleOf(key)
    if (typeof value !== 'string' || !pattern.test(value)) {
      throw new TypeError(
        `An email theme's ${key} must be ${kind}; got ${JSON.stringify(value)}.`
      )
    }
    resolved[key] = value
  }
  return {
    ...resolved,
    link: theme.link === undefined ? resolved.accent : resolved.link,
    button: theme.button === undefined ? resolved.accent : resolved.button
  }
}
