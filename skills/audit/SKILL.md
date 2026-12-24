---
name: audit
description: Use when auditing a codebase for Roadie design system compliance, scanning for hardcoded colors, wrong layout patterns, icon misuse, missing intent/emphasis, non-semantic HTML, raw scale references, deprecated props, inline styles, and missing setup. Triggers on "audit against Roadie", "check Roadie compliance", "fix styling to match Roadie".
---

# Roadie audit

Scan a codebase for violations of Roadie design system conventions, report findings grouped by severity, and fix them.

This skill runs in any consumer repo that uses `@oztix/roadie-core` and `@oztix/roadie-components`. You do not need the Roadie source repo checked out locally. The checks a lint rule can make live in `@oztix/roadie-lint-plugin`, so the skill runs oxlint for those, or ESLint when oxlint can't run, and keeps the greps for the rest.

## Prerequisites

1. **Identify the target directory**: ask the user if not obvious from context (usually `src/` or `app/`).
2. **Optional freshness check**: fetch the latest `AGENTS.md` from the Roadie repo if you suspect the rules below may be stale:
   ```
   WebFetch https://raw.githubusercontent.com/TicketSolutionsPtyLtd/roadie/main/AGENTS.md
   ```
   Only do this if the user explicitly asks for the latest rules or if a check below produces confusing results. The rules in this skill are authoritative for normal audits.

## Run the lint rules first

`@oztix/roadie-lint-plugin` checks Phosphor icons (their import names, `size` props, and weights), `dark:` variants, hex colours in class strings, arbitrary z-index and radius classes, and a `Card` without `Card.Content`. This skill doesn't grep for any of those.

Run the rules in oxlint. Fall back to ESLint only when oxlint can't run.

1. If `package.json` lacks `@oztix/roadie-lint-plugin`, install it as a dev dependency with the repo's package manager, such as `pnpm add -D @oztix/roadie-lint-plugin`. If it has `@oztix/roadie-eslint-plugin`, the package's name before 0.2.0, remove that and change the config to the new name.
2. The icon rules find icons by their `@phosphor-icons/react` import. If the app imports icons from its own module, name them in `settings.roadie.phosphorIcons`, as the linting guide shows, or those rules miss them.
3. Run oxlint on the target directory:
   - **The app lints with oxlint** (`.oxlintrc.json` or `oxlint.config.*`). If its oxlint is older than 1.88, which the plugin doesn't support, use the one-off run below instead. If its config doesn't extend the plugin's preset, extend it as the linting guide shows: in `.oxlintrc.json`, add `./node_modules/@oztix/roadie-lint-plugin/oxlint/recommended.json` to `extends`, with the path relative to the config file; in `oxlint.config.ts`, import `@oztix/roadie-lint-plugin/oxlint/recommended.json` and add it to `extends`. Then run its oxlint, such as `pnpm exec oxlint src`.
   - **It doesn't.** Run oxlint once with a config outside the repo, so the app's lint setup doesn't change. That works for an app on ESLint flat config or a legacy `.eslintrc` too. Write a temporary `.oxlintrc.json` whose `extends` holds the absolute path to the app's `node_modules/@oztix/roadie-lint-plugin/oxlint/recommended.json`, plus `settings` from step 2 if any, then run oxlint with it from the app's root through the repo's package manager, such as `pnpm dlx oxlint@^1.88.0 -c <temp config> src` or `npx oxlint@^1.88.0 -c <temp config> src`. Keep the config for the re-scan, then delete it. Suggest moving the app to oxlint in the report.
4. **Only when oxlint can't run** (it fails to load the plugin, or the app can't fetch it): if the app has an ESLint 9 or 10 flat config (`eslint.config.*`), add `roadie.configs.recommended` from `import roadie from '@oztix/roadie-lint-plugin'` to its array and run its ESLint, such as `pnpm exec eslint src`. With neither, skip this section and say in the report that the rules below didn't run, and why.
5. Report every `roadie` hit under its rule ID, at the severity in the table below. Oxlint prints the ID as `roadie(no-dark-variant)`; report it as `roadie/no-dark-variant`.

| Rule                             | Severity |
| -------------------------------- | -------- |
| `roadie/no-dark-variant`         | Critical |
| `roadie/no-hex-colour-class`     | Critical |
| `roadie/phosphor-icon-suffix`    | Warning  |
| `roadie/phosphor-icon-size-prop` | Warning  |
| `roadie/phosphor-icon-weight`    | Info     |
| `roadie/no-arbitrary-z-index`    | Warning  |
| `roadie/no-arbitrary-radius`     | Warning  |
| `roadie/card-content`            | Warning  |

The [linting guide](https://ticketsolutionsptyltd.github.io/roadie/overview/linting/) says what each rule fails and how to fix it. Neither `oxlint --fix` nor `eslint --fix` fixes any of them, so fix each by hand.

## Exclude paths

All scans must skip generated/vendored files. When using the Grep tool, set `path` to the target source directory (e.g., `src/`) and use `glob: "*.{tsx,ts,jsx,js,css}"` to scan only source files. Verify early results don't include:

- `node_modules/`, `dist/`, `build/`, `.next/`, `.turbo/`
- `.archive/`, `coverage/`, `__generated__/`
- `*.min.js`, `*.bundle.js`

## Audit process

```dot
digraph audit {
  "Scan (oxlint, then batched greps)" -> "Group by severity";
  "Group by severity" -> "Report to user";
  "Report to user" -> "User picks what to fix";
  "User picks what to fix" -> "Fix issues";
  "Fix issues" -> "Re-scan to verify";
}
```

1. **Scan** the target directory with oxlint, or ESLint when oxlint can't run (see Run the lint rules first), then the checks below. Run independent checks in parallel by issuing multiple Grep tool calls in a single message (see Parallelization guide)
2. **Report** findings grouped by severity with file paths and line numbers
3. **Ask** the user which categories to fix (or fix all if instructed)
4. **Fix** issues, then re-run the same lint command and the greps to confirm no regressions

## Severity levels

| Level    | Meaning                                            | Action     |
| -------- | -------------------------------------------------- | ---------- |
| Critical | Breaks styling or Roadie's color system            | Must fix   |
| Warning  | Deviation from conventions, works but inconsistent | Should fix |
| Info     | Opportunity for improvement, review manually       | May fix    |

**Exception:** Setting theme/accent color via CSS custom properties or ThemeProvider config is intentional, not a violation.

---

## What to check

### Group A: Colors

#### A1. Hardcoded Tailwind default colors [Critical]

Roadie disables default Tailwind color utilities. All colors must be semantic.

```
(bg|text|border|ring|outline|shadow|from|to|via)-(red|blue|green|gray|slate|zinc|stone|orange|amber|yellow|lime|emerald|teal|cyan|sky|indigo|violet|purple|fuchsia|pink|rose|white|black)-\d
```

**Note:** This pattern excludes `neutral`: Roadie has its own `neutral-0` through `neutral-13` scale. Raw Roadie scale references like `border-neutral-0` are covered by check A2 (Info level) instead.

**Fix:** Replace with semantic equivalents:

- `bg-gray-100` → `bg-subtle` or `bg-normal`
- `bg-gray-900` → `bg-strong` or `emphasis-strong`
- `text-gray-500` → `text-subtle`
- `text-gray-900` → `text-strong`
- `border-gray-200` → `border-subtle`
- Colored backgrounds → `intent-{name} emphasis-{level}`

#### A2. Raw intent scale references [Info]

These use Roadie's own scale names (`brand-4`, `accent-11`) so they ARE semantic, but when an emphasis shortcut would be cleaner, flag them. Not always wrong.

```
(bg|text|border|ring|outline|from|to|via)-(brand|info|accent|danger|success|warning|neutral)-\d+
```

For each match, check whether an emphasis shortcut exists:

| Raw reference               | Possible emphasis replacement                              |
| --------------------------- | ---------------------------------------------------------- |
| `bg-brand-2`, `bg-info-3`   | `intent-brand bg-subtler` or `intent-info emphasis-subtle` |
| `bg-brand-9`, `bg-accent-9` | `intent-brand emphasis-strong`                             |
| `bg-brand-12`               | `intent-brand emphasis-inverted`                           |
| `border-brand-7`            | `intent-brand border-normal`                               |

The text scale maps one step to one utility, so match the number rather than the
adjective. `text-strong` is the darkest, not the most saturated.

| Step | Utility         |
| ---- | --------------- |
| 0    | `text-inverted` |
| 10   | `text-subtler`  |
| 11   | `text-subtle`   |
| 12   | `text-normal`   |
| 13   | `text-strong`   |

**Only flag if** the emphasis equivalent is a clear improvement. If the specific scale step is needed for visual precision (e.g., an overlay at a specific opacity), it's fine to keep.

#### A3. Hardcoded hex/rgb/oklch colors outside class strings [Critical]

`roadie/no-hex-colour-class` covers hex colours in class strings. This check finds the rest.

```
# Inline styles with color properties
style=.*(?:background|color|border).*#[0-9a-fA-F]
# CSS color functions
rgb\(|rgba\(|hsl\(|hsla\(
```

**Fix:** Replace with Roadie tokens (`var(--intent-*)`) or semantic utilities.

#### A5. Chart colours not from chart tokens [Critical]

Charts take every colour from `--chart-*` tokens (`--chart-1` to `--chart-8`,
`--chart-heat-*`, `--chart-diverge-*`, `--chart-status-*`,
`--chart-highlight`, data greys and chart ink). Look in files that import a
chart library or render `<svg>` marks:

```
(fill|stroke|color|backgroundColor)[=:]\s*['"{]?\s*#[0-9a-fA-F]{3,8}
(fill|stroke|bg|text)-(brand|accent|info|success|warning|danger|neutral)-\d+
```

**Fix:** use `fill-chart-N` / `stroke-chart-N` classes. When the slot is
dynamic, use `style={{ fill: chartColorVar(i) }}` from
`@oztix/roadie-core/dataviz`, because Tailwind purges `fill-chart-${i}`.
Canvas and PDF renderers read hex values from `chartHex(mode)`.

#### A6. Status or intent colours used as series [Warning]

A series coloured with `--chart-status-*` or an intent scale reads as good or
bad. Series use categorical slots. Status colours only mark meaning, with an
icon or label.

---

### Dashboards

- Dashboards use `Dashboard` and `Dashboard.Section` with card `size`
  (`stat`, `sm`, `md`, `lg`, `full`), not hand-written grid spans.
- Headline numbers use `StatTile` or `DataCard`, not a hand-rolled card.
- A card shows a value with a delta, or a takeaway, never both.
- Deltas use `Delta` (arrow plus words), never colour alone.
- Tables with sparklines or meters use `DataTable`, with at most two visual
  columns and a `priority` on low-value columns.
- Dashboards described as JSON pass `validateDashboard` from
  `@oztix/roadie-core/dashboard` with no errors.
- UI code that only needs sizes, kinds or copy limits imports from the
  zod-free `@oztix/roadie-core/dashboard-layout` subpath instead, so it
  doesn't pull in zod.
- Card labels and context fit the `COPY_LIMITS` for their `size`, and chart
  labels fit `CHART_LABEL_LIMITS`, both from
  `@oztix/roadie-core/dashboard-layout`. `validateDashboard` warns when copy
  will truncate.

---

### Group B: Layout

#### B1. flex-col stacks instead of grid [Warning]

```
flex flex-col
```

**Fix:** Replace `flex flex-col gap-*` with `grid gap-*`. Keep `flex` only for content-driven rows (tags, nav items, wrapping) or when children need to control their own sizing.

#### B2. Margin instead of gap [Warning]

```
\b(mt|mb|ml|mr|mx|my)-\d
space-(x|y)-
```

**Note:** Not all margin is wrong: margin on a page wrapper or for specific offsets is fine. Flag only margin used to space siblings that should use parent `gap` instead.

---

### Group C: Icons

#### C1. Wrong import path [Warning]

```
from ['"]@phosphor-icons/react['"]
```

Should use `@phosphor-icons/react/ssr` in server components. If the project uses a centralized icons file that re-exports with `/ssr`, check that file rather than flagging every consumer import.

#### C4. Fill or duotone where it doesn't apply [Info]

`roadie/phosphor-icon-weight` makes every icon bold, fill, or duotone. Which of
the three fits is the judgement left here.

```
weight=\{?['"](fill|duotone)
```

`bold` is the default. `fill` is for an active or selected state. `duotone` is
for large decorative icons, where the tile or graphic around them is above
48px: an `IconTile` above `lg`, or an `EmptyState` tile at its default size,
whose smallest is 56px around a 32px icon. Below that threshold it reads as
under-inked, so a small inline `duotone`, or one in an `IconTile` or
`EmptyState.IconTile` given a `size` of `lg` or smaller, is a finding.

#### C5. Hand-rolled icon tile [Info]

```
<(div|span)\s[^>]*\brounded-[^>]*[^/>]>\s*<\w+Icon\b
```

Run it multiline. Each hit is a rounded box whose first child is an icon; flag
it when the box only frames that icon. `IconTile` owns the tile's size, padding,
radius, and icon size. The
[icon tile page](https://ticketsolutionsptyltd.github.io/roadie/components/icon-tile)
has the rules.

**Fix:** `<div className='flex size-10 items-center justify-center rounded-full emphasis-subtle'><TicketIcon /></div>` → `<IconTile shape='circle'><TicketIcon /></IconTile>`.

---

### Group D: Typography

#### D1. Headings without display classes [Warning]

```
<h[1-6][ >]
```

Ripgrep has no lookaround, so this matches every heading. Check each hit for a
`text-display-` class and flag the ones without one.

All `<h1>`–`<h6>` elements should have `text-display-ui-*` or `text-display-prose-*` classes. Headings inside `<Prose>` are exempt (Prose applies typography automatically).

**Fix:** Add `text-display-ui-N` (for UI headings) or `text-display-prose-N` (for content headings) plus `text-strong`. Match N to heading level as a starting point.

#### D2. Custom heading/text wrapper components [Warning]

```
<Heading[\s/>]|<Text[\s/>]|<Typography[\s/>]
```

Roadie uses raw HTML elements with utility classes, no wrapper components.

**Fix:** Replace with raw `<h1>`–`<h6>`, `<p>`, `<span>` with utility classes like `text-display-ui-3 text-strong`, `text-subtle text-sm`, etc.

---

### Group E: Components

#### E1. Missing intent/emphasis on interactive elements [Warning]

```
<Button[ >]
<button[ >]
```

Ripgrep has no lookaround, so these match every button. Check each hit for an
`intent` or `emphasis` and flag the ones without either.

**Note:** Components inherit intent from parent context. Only flag if there's no ancestor with `intent-*` either.

#### E2. Deprecated colorPalette prop [Warning]

```
colorPalette=
```

**Fix:** Replace with `intent=` using this mapping:

- `colorPalette='primary'` → `intent='brand'`
- `colorPalette='accent'` → `intent='accent'`
- `colorPalette='information'` → `intent='info'`
- `colorPalette='danger'` → `intent='danger'`
- `colorPalette='success'` → `intent='success'`
- `colorPalette='warning'` → `intent='warning'`
- `colorPalette='neutral'` → `intent='neutral'`

#### E3. Form controls outside Field wrapper [Warning]

Grep for standalone form controls, then read surrounding context (~20 lines above) to check for a `<Field` wrapper:

```
<Input[\s/>]|<Textarea[\s/>]|<Select[\s>]|<RadioGroup[\s>]|<Combobox[\s>]|<Autocomplete[\s>]
```

**Fix:** Wrap in `<Field>` with `<Field.Label>`, `<Field.ErrorText>`, and pass `invalid`/`required`/`disabled` to Field.

#### E4. Select.Portal/Positioner/Popup instead of Select.Content [Warning]

```
Select\.Portal|Select\.Positioner|Select\.Popup
```

**Fix:** Replace the Portal + Positioner + Popup nesting with `<Select.Content>`.

#### E5. Non-semantic HTML (div/span with onClick) [Warning]

```
<div[^>]*onClick
<span[^>]*onClick
```

**Fix:** Use `<button>` or Base UI `<Button>`.

#### E6. Deprecated `LinkButton` / `LinkIconButton` imports [Warning]

```
\bLinkButton\b|\bLinkIconButton\b
```

Deprecated in v2.6 and removed in v3.0.0. See [Group I: Linking](#group-i-linking).

**Fix:**

- `<LinkButton href='/x'>` → `<Button href='/x'>`
- `<LinkIconButton aria-label='Cart' href='/cart'>` → `<IconButton aria-label='Cart' href='/cart'>`
- `<LinkButton as={Link} href='/x'>` → `<Button href='/x'>` with the router's Link passed to `RoadieProvider` once (I1)

#### E7. Deprecated `as` prop on Card / Breadcrumb.Link / Carousel.TitleLink [Warning]

```
<(Card|Breadcrumb\.Link|Carousel\.TitleLink)\s[^>]*?\bas=
```

Deprecated in v2.6 and removed in v3.0.0. `render` is the escape hatch, as on Base UI components.

**Fix:**

- `<Card as='button' onClick={…}>` → `<Card render={<button type='button' onClick={…} />}>`
- `<Card as={MyLink} href='/x'>` → `<Card href='/x'>` (the provider routes it) or `<Card render={<MyLink href='/x' />}>`
- `<Breadcrumb.Link as={CustomLink}>` → `<Breadcrumb.Link render={<CustomLink />}>`
- `<Carousel.TitleLink as={Link} href='/x'>` → `<Carousel.TitleLink href='/x'>`

#### E8. `IconButton` legacy `icon-*` size literals [Info]

```
<IconButton[^>]*?\bsize=['"]icon-(xs|sm|md|lg)['"]
```

Kept on `IconButton` as a deprecated alias. New code uses `'xs' | 'sm' | 'md' | 'lg'`. Leave `<Button size='icon-*'>` alone: on `Button` those sizes are current and make it square.

**Fix:** `size='icon-sm'` → `size='sm'`, `size='icon-md'` → `size='md'`, and so on.

#### E9. Deprecated `orientation` on Separator / Sortable / Toolbar [Warning]

```
<(Separator|Sortable|Toolbar)(\.Root)?\s[^>]*?\borientation=
```

Deprecated and removed in v3.0.0. Leave `orientation` on `ScrollArea.Scrollbar` and `StackedBars`, where it's current.

**Fix:** `<Separator orientation='vertical' />` → `<Separator direction='vertical' />`

---

### Group F: Interactions

#### F1. Manual hover/focus/active variants instead of is-interactive [Info]

```
hover:bg-|hover:text-|hover:border-|hover:shadow-|focus:bg-|focus:border-|active:scale-|active:bg-
```

**Note:** Not all `hover:` usage is wrong: decorative hover effects or micro-interactions may be intentional. Flag on elements that are buttons, links, or have `onClick`.

**Fix:** Use `is-interactive` (buttons, cards, clickable elements) or `is-interactive-field` (form inputs) which provide consistent hover/focus/active/disabled states.

#### F2. Inline styles with Tailwind equivalents [Warning]

```
style=\{\{
```

For each match, check whether a Tailwind utility exists:

| Inline style                           | Tailwind equivalent |
| -------------------------------------- | ------------------- |
| `style={{ flexShrink: 0 }}`            | `shrink-0`          |
| `style={{ flexGrow: 1 }}`              | `grow`              |
| `style={{ flex: '1 1 0' }}`            | `flex-1`            |
| `style={{ overflow: 'hidden' }}`       | `overflow-hidden`   |
| `style={{ minWidth: 0 }}`              | `min-w-0`           |
| `style={{ whiteSpace: 'nowrap' }}`     | `whitespace-nowrap` |
| `style={{ textOverflow: 'ellipsis' }}` | `truncate`          |

**Note:** Dynamic values from JS (e.g., `style={{ width: calculatedWidth }}`) are legitimate. Only flag styles that have static Tailwind equivalents.

#### F3. Hand-rolled field surface [Warning]

A text field built from parts instead of `emphasis-field`. The old recipe,
`emphasis-sunken border border-subtle`, stacks a grey border on an inset
shadow and reads muddy. Server templates need it as much as JSX does
(`emphasis-field` is plain CSS precisely so they can use it), so widen this
check's glob to `*.{tsx,jsx,vue,cshtml,razor,html}`.

```
emphasis-sunken[^"'\n]*border|border[^"'\n]*emphasis-sunken|is-interactive-field
```

For `is-interactive-field` hits, flag the ones without `emphasis-field` on the
same element. A select trigger pairing it with `emphasis-raised` is correct.
Roadie's own `Input`, `Textarea`, `Combobox` and `Autocomplete` already use it.

**Fix:** `emphasis-field is-interactive-field` on the field (or
`is-interactive-field-group` on a composite's wrapper), and drop any `border`,
`border-*` and `inset-shadow-*` classes on it.

---

### Group G: Setup

#### G1. Missing Roadie CSS import [Critical]

Check the main CSS entry point (usually `globals.css`, `app.css`, or `index.css`) for:

```
@import ['"]@oztix/roadie-core/css
```

#### G2. Missing package CSS imports [Critical]

Each Roadie package registers its own classes with Tailwind through its CSS entry, so the same file needs one import per package the app uses:

```
@import ['"]@oztix/roadie-(components|charts|editor|illustrations|widgets)/css
```

Without it, Tailwind never sees the components' class strings and they render unstyled.

**Fix:** Add `@import '@oztix/roadie-components/css';` after the core import, plus `@oztix/roadie-charts/css`, `@oztix/roadie-editor/css`, `@oztix/roadie-illustrations/css`, and `@oztix/roadie-widgets/css` for each one used. An old `@source "…/node_modules/@oztix/roadie-components/dist"` line is no longer needed.

---

### Group H: Dates and times

Roadie ships one date/time implementation. It exposes a date style scale
(`full` / `long` / `medium` / `short` / `iso`) and a separate `timeStyle`
(`long` / `medium` / `short` / `numeric`), and it requires the venue's IANA
timezone. Anything formatting a date by hand is either drifting from that scale
or rendering in the wrong timezone.

**In React it is always a component.** `DateTime`, `Duration`, `Countdown` and
`CalendarTile` come from `@oztix/roadie-components`. They render a `time`
element and set its machine-readable value, which is the part that is easy to
get wrong and wrong silently.

The formatters in `@oztix/roadie-core/datetime` are the escape hatch, for output
that never becomes an element on the page: an `aria-label` or a `title`, a
spreadsheet cell or a filename, an API payload, a chart axis inside SVG, a
server-rendered template. The test: if it renders, it is a component; if it is a
string going into an attribute, a file or another system, it is a formatter.

Preferring a formatter where a component would do is itself a finding (H7).

#### H1. Hand-rolled date or time formatting [Warning]

```
toLocale(Date|Time)?String|Intl\.DateTimeFormat|\.format\(['"]
```

Every displayed date and time comes from Roadie. In React that is a component;
everywhere else it is the matching formatter.

| Hand-rolled                               | In React                                               | Outside React                         |
| ----------------------------------------- | ------------------------------------------------------ | ------------------------------------- |
| `d.toLocaleDateString()`                  | `<DateTime at={d} timeZone={tz} />`                    | `formatLong(d, { timeZone })`         |
| `d.toLocaleTimeString()`                  | `<DateTime at={d} timeZone={tz} timeStyle='short' />`  | `formatTimeOfDay(d, { timeZone })`    |
| `new Intl.DateTimeFormat(l, o).format(d)` | the style that matches `o`                             | the style that matches `o`            |
| `format(d, 'dd MMM yyyy')`                | `<DateTime at={d} timeZone={tz} dateStyle='medium' />` | `formatMedium(d, { timeZone })`       |
| `format(d, 'EEE d MMM yyyy')`             | `<DateTime at={d} timeZone={tz} />`                    | `formatLong(d, { timeZone })`         |
| `moment(d).format('DD MMM YYYY')`         | `<DateTime at={d} timeZone={tz} dateStyle='medium' />` | `formatMedium(d, { timeZone })`       |
| a hand-built `x – y` range                | `<DateTime at={a} to={b} timeZone={tz} />`             | `formatDateRange(a, b, { timeZone })` |
| a hand-built `2h 30m`                     | `<Duration of={ms} />`                                 | `formatDuration(ms)`                  |
| a `setInterval` counting down             | `<Countdown until={at} />`                             | `formatCountdown(ms)`                 |

Ignore matches that are parsing or serialising rather than displaying: an ISO
string for an API, a query key, a `data-*` attribute.

#### H2. Date rendered in the viewer's timezone [Critical]

```
\.(getDate|getMonth|getFullYear|getDay|getHours|getMinutes)\(\)
```

These read the _browser's_ clock. They are usually a date being assembled by
hand for display, often several lines below where the `Date` was constructed,
so match on the accessor, not on `new Date(...)`.

Also flag any `@oztix/roadie-core/datetime` call whose options object has no
`timeZone`: check each result from H1's formatter matches.

A date rendered in the browser's zone is wrong for every viewer who is not in
the venue's zone, and it fails silently: a late-evening event shows the previous
or following day. Pass the venue's IANA zone.

```
formatLong(startsAt, { timeZone: event.venue.timeZone })
```

This is Critical rather than Warning because adding a weekday to an
already-shifted date turns a silent bug into a visible wrong answer.

#### H3. Mixed weekday and month register [Warning]

```
\bddd\b[^'"]*MMMM|\bEEE\b[^'"]*MMMM|\b(dddd|EEEE)\b[^'"]*\bMMM\b|weekday: ?['"]short['"]
```

A three-letter weekday belongs with a three-letter month, and a full weekday
with a full month. `Fri, 27 November` mixes them.

| Mixed                   | Use                                       |
| ----------------------- | ----------------------------------------- |
| `Fri, 27 November 2026` | `formatLong` → `Fri 27 Nov 2026`          |
| `Friday, 27 Nov 2026`   | `formatFull` → `Friday, 27 November 2026` |

For the `weekday: 'short'` match, check the sibling `month` value: flag only
when it is `'long'`.

#### H4. Non-standard clock [Warning]

```
HH:mm|hh:mm ?a|['"]tt['"]|:mm ?A\b
```

Times are lowercase, with the meridiem closed up against the digits and the
minutes shown: `7:30pm`, which is `timeStyle: 'medium'`. No style spaces the
meridiem, so `7:30 pm` is a finding wherever it appears. Use
`timeStyle: 'short'` (`7:30pm`, `7pm`) only where space is the constraint; it
is the one style that drops the zero minutes.

24-hour is allowed in exactly two places, and both are named styles rather than
hand-rolled strings: `timeStyle: 'numeric'` (`19:30`) for a chart axis, a dense
table column or an export, and `dateStyle: 'iso'`. A buyer should never meet
either. Anywhere else, 24-hour is a violation.

| Wrong                                   | Use                              |
| --------------------------------------- | -------------------------------- |
| `19:30` in prose or on a card           | `timeStyle: 'medium'` → `7:30pm` |
| `19:30` on a chart axis or table column | `timeStyle: 'numeric'`           |
| `7:30 PM`                               | `timeStyle: 'medium'` → `7:30pm` |
| `7.30pm`                                | `timeStyle: 'short'` → `7:30pm`  |

Ignore matches inside an `iso` or `numeric` format, or a filename. The check is
about hand-rolled clocks, not the styles that own 24-hour deliberately.

#### H5. A dash joining a date or time range [Warning]

```
\} ?[-\x{2013}\x{2014}] ?\{|['"] ?[-\x{2013}\x{2014}] ?['"]
```

The word `to` joins the two ends of a range. Never a dash of any kind. A screen
reader announces an en dash inconsistently and often not at all, so
`Fri 27 – Sun 29 Nov` can be heard as one run-on date. A middot `·` separates a
date from an adjacent fact.

Prefer `formatDateRange`, `formatTimeRange` or `<DateTime to>`, which apply both
separators. `separators.range` and `separators.fact` are exported for the cases
that assemble a string by hand, so the words are never retyped.

| Wrong                 | Use                                            |
| --------------------- | ---------------------------------------------- |
| `7pm - 11pm`          | `formatTimeRange` → `7pm to 11pm`              |
| `Fri 27 – Sun 29 Nov` | `formatDateRange` → `Fri 27 to Sun 29 Nov`     |
| `` `${a} to ${b}` ``  | `separators.range`, so one place owns the word |

**Exception: a compressed run keeps its dash.** `A1–4` is a list of seats, not a
range read aloud, and `A1 to 4` would suggest four separate seats. Do not flag a
dash between bare numbers or seat labels.

#### H6. Hand-rolled calendar tile [Info]

```
(month|MMM)[^<]*</\w+>\s*<\w+[^>]*>[^<]*(day|Day|get(UTC)?Date|['"][dD]{1,2}['"])
```

A short month stacked over a day number is the `CalendarTile` component, which
shows the month in sentence case, such as "Nov" over "27". Use it, or the
`calendar-tile` CSS utility in a server-rendered template, so every tile shares
one size, radius, and colour treatment. Get its strings from `formatGlyph`.

Run the pattern multiline. It finds an element holding a month followed by one
holding a day, whatever the month's case, so it flags older uppercase tiles
("NOV") and sentence-case ones alike. It doesn't need braces, so widen the glob
to server templates as F3 does. Rule out hits that aren't a tile, such as month
and day columns in a table.

#### H7. A formatter where a component would render [Warning]

```
\{\s*format(Full|Long|Medium|Short|Iso|DateTime|TimeOfDay|TimeRange|DateRange|Duration|Relative|Countdown)\(
```

A formatter interpolated into JSX returns a bare string, so the markup loses the
`time` element and its machine-readable value. Use the component and let it set
the attribute.

| Wrong                             | Use                                 |
| --------------------------------- | ----------------------------------- |
| `<span>{formatLong(d, o)}</span>` | `<DateTime at={d} timeZone={tz} />` |
| `<p>{formatDuration(ms)}</p>`     | `<Duration of={ms} />`              |

Not a finding inside an attribute (`title={formatLong(...)}`), inside an SVG
axis label, or in a string being passed to another system. Those are the escape
hatch working as intended.

#### H8. Formatter called with no options at all [Critical]

```
format(Full|Long|Medium|Short|Iso|Glyph|TimeOfDay|Machine|Relative)\(\s*[^,()]+\s*\)
```

`timeZone` is required so the zone is always a decision. A call with no options
object at all slips past H2, which only inspects the contents of one. The result
resolves in whatever zone the machine happens to sit in.

Fix: pass the venue's IANA zone, or `viewerTimeZone()` if it is genuinely a
timestamp. In the Roadie repo itself, also check no preset gives its options
parameter a default value.

#### H9. The viewer's zone used for an event time [Critical]

```
timeZone:\s*viewerTimeZone\(\)
```

Flag only where the value being formatted is an **instant**: `startsAt`,
`doorsAt`, `endsAt`, `onSaleAt`. A file merely mentioning `event` is not
enough.

Not a finding for a calendar date. A `dateKey` of `2026-11-27` parsed at local
midnight has no zone of its own, and the viewer's zone is what preserves the
day rather than shifting it; the cart's day headers do exactly this. Nor for a
genuine timestamp: when a record was created belongs to whoever is reading it.

It is wrong for an event time, which belongs to the venue. Converting an 8pm Perth show to 11pm for a reader in
Sydney tells them the wrong time for the thing they bought a ticket to.

Fix: `timeZone={event.venue.timeZone}`.

#### H10. Hand-rolled timezone resolution [Warning]

```
resolvedOptions\(\)\.timeZone
```

`viewerTimeZone()` wraps this with a try/catch and a `'UTC'` fallback, because
the accessor can return `undefined` and throws where `Intl` is stubbed. A local
copy drops the guard.

Fix: import `viewerTimeZone` from `@oztix/roadie-core/datetime`.

#### H11. A separator retyped instead of imported [Warning]

```
['"]\s*(·|&middot;)\s*['"]|['"]\s+to\s+['"]
```

Flag when it sits next to a `format*` call or a date string. H5 catches the
_wrong_ separator; this catches the right one written in a second place. The
range word and the fact middot are exported as `separators.range` and
`separators.fact` so one module owns them. A local copy does not move when they
do.

Fix: `formatDateRange` / `formatTimeRange`, or `separators.range`.

#### H12. A CalendarTile that is a `time` element with no label [Warning]

```
<CalendarTile[^>]*\bdateTime=
```

Ripgrep has no lookaround, so this matches every `dateTime` tile. Check each
hit for a `label=` on the same element and flag only the ones without one.

Passing `dateTime` turns the tile into a `time` element, which drops the
`aria-hidden` that makes an unlabelled tile decorative. A screen reader then
hears two abbreviations with no weekday and no year. `dateTime` is exactly the
case where the tile is the only date in its region, so the label is not
optional there.

Fix: `label={formatFull(at, { timeZone })}`.

#### H13. One instant published twice [Warning]

A file containing both `<CalendarTile[^>]*dateTime=` and `<DateTime` within
about fifteen lines. Two `time` elements carrying the same moment are announced
twice.

Fix: the date line owns the `time` element. The tile drops `dateTime` and takes
`aria-hidden`.

#### H14. Relative time without a mount swap [Warning]

```
suppressHydrationWarning
```

Flag when the element's children mention `formatRelative`, `ago` or `fromNow`.
Relative text depends on the clock, so the server and the client disagree.
Suppressing the warning hides real mismatches too.

Fix: `<DateTime relative>`, which renders the absolute date on the server and
swaps after mount.

#### H15. A `time` element with no `dateTime` [Warning]

```
<time[ >]
```

Ripgrep has no lookaround, so this matches every `time` element. Check each hit
for a `dateTime` and flag only the ones without one.

The attribute is the machine value. Without it the element is decoration.

Fix: let a component set it, or `formatMachine(at, { timeZone })`. Do not reuse
the `iso` style, which has no offset and uses a space rather than a `T`.

---

### Group I: Linking

Every link-bearing component takes `href`, and `RoadieProvider` at the app root routes internal hrefs through the app's router. These checks flag the old patterns and wiring gaps.

#### I1. Missing `RoadieProvider` at the app root [Critical]

Check the root layouts (`app/layout.tsx`, `app/providers.tsx`, `pages/_app.tsx`) for:

```
<RoadieProvider\s[^>]*?\blink=|<RoadieLinkProvider\s[^>]*?\bLink=
```

Without a router link, every internal `<Button href='/x'>` renders a plain `<a>`: a full page load with no client routing or prefetch. A `<RoadieProvider>` with no `link` prop counts as missing, since `link` defaults to `null`, and so does an import that is never rendered. Check that the value passed is the router's Link, not `null` or an unchecked spread.

**Fix:** mount it once in a `'use client'` providers file around the root layout's children:

```tsx
import NextLink from 'next/link'

import { RoadieProvider } from '@oztix/roadie-components'

;<RoadieProvider link={NextLink}>{children}</RoadieProvider>
```

Skip this for apps with no client router.

#### I2. Manual `target` / `rel` on Roadie components [Warning]

```
<(Button|IconButton|Card|Breadcrumb\.Link|Carousel\.TitleLink|Tabs\.Tab)[^>]*target=
```

External hrefs (`http(s)://`, `//`) already get `target='_blank' rel='noopener noreferrer'`.

**Fix:** drop the props. Keep them only to override, such as `target='_self'` or a `nofollow` rel.

#### I3. Raw external anchor on a button-shaped surface [Warning]

```
<a\s[^>]*?\bhref=\{?['"`](https?:)?//
```

Each hit is an anchor to an external URL. Keep it if it's an inline prose link; flag it if it's styled as a button, card or icon.

**Fix:** `<Button href={…}>` or `<IconButton href={…}>`. Keep raw anchors for inline prose links.

#### I4. `<Button onClick>` doing only navigation [Info]

```
<Button[^>]*onClick=\{[^}]*(navigate|router\.push|window\.location|history\.push)
<IconButton[^>]*onClick=\{[^}]*(navigate|router\.push|window\.location|history\.push)
```

A link shows its destination on hover, opens in a new tab on cmd-click and routes through the provider.

**Fix:** `<Button onClick={() => router.push('/x')}>` → `<Button href='/x'>`. Keep `onClick` for real side effects.

#### I5. Text colour classes that don't exist [Critical]

```
\btext-(danger|success|warning|info|brand|accent)([^-\w]|$)
```

Roadie's text colours are `text-{normal,subtle,subtler,strong,inverted,on-strong,mark}`. These classes do nothing, so an error message silently looks like body copy.

**Fix:** set the intent and use a Roadie text colour: `<p className='text-danger'>` → `<p className='intent-danger text-strong'>`, or `intent-danger` on a parent.

#### I6. An anchor passed to `render` [Warning]

```
\brender=\{\s*<a\s[^>]*?\bhref=
```

`render` wins over `href`, so a hand-written anchor skips the provider's routing and its new-tab rule for external URLs. I2 and I3 miss it when the `href` is an expression. The [linking page](https://ticketsolutionsptyltd.github.io/roadie/foundations/linking) has the rules.

**Fix:** `<Button render={<a href={url} target='_blank' />}>` → `<Button href={url}>`. A literal or expression `href` on the component itself is fine.

---

## Reporting format

```
## Roadie audit results

### Critical (must fix)
- **[H8] Formatter called with no timezone**: N instances
  - `src/orders/Row.tsx:31`: `formatLong(placedAt)` → `formatLong(placedAt, { timeZone })`
- **[H9] Event time in the viewer's timezone**: N instances
- **[H2] Dates rendered in the viewer's timezone**: N instances
  - `src/events/Hit.tsx:12`: `new Date(startsAt).getDate()` → `formatGlyph(startsAt, { timeZone })`
- **[A1] Hardcoded Tailwind colors**: N instances across M files
  - `src/components/Header.tsx:14`: `bg-gray-900` → `bg-strong`
  - ...
- **[A3] Hardcoded hex/rgb colors**: N instances
  - ...

### Warning (should fix)
- **[B1] flex-col stacks**: N instances
  - `src/components/Card.tsx:8`: `flex flex-col gap-4` → `grid gap-4`
- **[F2] Inline styles**: N instances
  - `src/components/Icon.tsx:12`: `style={{ flexShrink: 0 }}` → `shrink-0`

### Info (review manually)
- **[A2] Raw scale references**: N uses (check if emphasis shortcuts apply)
- **[F1] Manual hover variants**: N uses
```

## Quick fix reference

| Pattern                                           | Replacement                         | Check |
| ------------------------------------------------- | ----------------------------------- | ----- |
| `bg-gray-100`                                     | `bg-subtle`                         | A1    |
| `bg-gray-900`                                     | `emphasis-strong` or `bg-strong`    | A1    |
| `text-gray-500`                                   | `text-subtle`                       | A1    |
| `text-accent-11`                                  | `intent-accent text-subtle`         | A2    |
| `bg-accent-4`                                     | `intent-accent emphasis-subtle`     | A2    |
| a hand-rolled icon circle                         | `<IconTile shape='circle'>`         | C5    |
| `border-gray-200`                                 | `border-subtle`                     | A1    |
| `flex flex-col gap-4`                             | `grid gap-4`                        | B1    |
| `mt-4` between siblings                           | parent `gap-4`                      | B2    |
| `colorPalette='primary'`                          | `intent='brand'`                    | E2    |
| `colorPalette='information'`                      | `intent='info'`                     | E2    |
| `colorPalette='accent'`                           | `intent='accent'`                   | E2    |
| `Select.Portal + Positioner + Popup`              | `Select.Content`                    | E4    |
| `style={{ flexShrink: 0 }}`                       | `shrink-0`                          | F2    |
| `style={{ flexGrow: 1 }}`                         | `grow`                              | F2    |
| `<div onClick={...}>`                             | `<button onClick={...}>`            | E5    |
| `<LinkButton href='/x'>`                          | `<Button href='/x'>`                | E6    |
| `<Card as={Link} href='/x'>`                      | `<Card href='/x'>`                  | E7    |
| `<IconButton size='icon-md'>`                     | `size='md'`                         | E8    |
| `<Button onClick={() => router.push('/x')}>`      | `<Button href='/x'>`                | I4    |
| `text-danger`                                     | `intent-danger text-strong`         | I5    |
| `hover:bg-* + focus:ring-*` on button             | `is-interactive`                    | F1    |
| `emphasis-sunken border border-subtle` on a field | `emphasis-field`                    | F3    |
| `toLocaleDateString()` in JSX                     | `<DateTime at={d} timeZone={tz} />` | H1    |
| `toLocaleDateString()` outside JSX                | `formatLong(d, { timeZone })`       | H1    |
| `{formatLong(d, o)}` in JSX                       | `<DateTime at={d} timeZone={tz} />` | H7    |
| `formatLong(d)` with no options                   | pass `{ timeZone }`                 | H8    |
| `viewerTimeZone()` for an event                   | `event.venue.timeZone`              | H9    |
| `resolvedOptions().timeZone`                      | `viewerTimeZone()`                  | H10   |
| `<time>` with no `dateTime`                       | let the component set it            | H15   |
| `format(d, 'dd MMM yyyy')`                        | `formatMedium(d, { timeZone })`     | H1    |
| `d.getDate()` / `d.getFullYear()` for display     | `formatGlyph(d, { timeZone })`      | H2    |
| formatter call with no `timeZone`                 | pass the venue's IANA zone          | H2    |
| `Fri, 27 November 2026`                           | `formatLong` → `Fri 27 Nov 2026`    | H3    |
| `19:30` in prose                                  | `timeStyle: 'medium'` → `7:30pm`    | H4    |
| `19:30` on an axis or in a table                  | `timeStyle: 'numeric'`              | H4    |
| `7:30 PM`                                         | `timeStyle: 'medium'` → `7:30pm`    | H4    |
| `27 Nov - 29 Nov`                                 | `formatDateRange` → `27 to 29 Nov`  | H5    |
| `` `${a} to ${b}` ``                              | `separators.range`                  | H5    |
| a short month stacked over a day                  | `CalendarTile`                      | H6    |

## Parallelization guide

Run independent checks in parallel by issuing multiple Grep calls in a single message:

**Batch 1** (colors):

- A1: `(bg|text|border|ring|outline|shadow|from|to|via)-(red|blue|green|gray|slate|zinc|stone|orange|amber|yellow|lime|emerald|teal|cyan|sky|indigo|violet|purple|fuchsia|pink|rose|white|black)-\d`
- A2: `(bg|text|border|ring|outline|from|to|via)-(brand|info|accent|danger|success|warning|neutral)-\d+`
- A3: `style=.*(?:background|color|border).*#[0-9a-fA-F]|rgba?\(|hsla?\(`

**Batch 2** (layout + icons):

- B1: `flex flex-col`
- B2: `space-(x|y)-`
- C4: `weight=\{?['"](fill|duotone)` (then check each against the rule)
- C5: `<(div|span)\s[^>]*\brounded-[^>]*[^/>]>\s*<\w+Icon\b` (multiline)

**Batch 3** (typography + components + interactions):

- D1: `<h[1-6]` (then check for `text-display-` in results)
- E2: `colorPalette=`
- E4: `Select\.Portal|Select\.Positioner|Select\.Popup`
- E6: `\bLinkButton\b|\bLinkIconButton\b`
- E7: `<(Card|Breadcrumb\.Link|Carousel\.TitleLink)\s[^>]*?\bas=`
- E8: `<IconButton[^>]*?\bsize=['"]icon-(xs|sm|md|lg)['"]`
- F2: `style=\{\{`
- F3: `emphasis-sunken[^"'\n]*border|border[^"'\n]*emphasis-sunken|is-interactive-field` (then check each field for `emphasis-field`)

**Batch 4** (dates and times):

- H1: `toLocale(Date|Time)?String|Intl\.DateTimeFormat|\.format\(['"]`
- H2: `\.(getDate|getMonth|getFullYear|getDay|getHours|getMinutes)\(\)`
- H3: `\bddd\b[^'"]*MMMM|\bEEE\b[^'"]*MMMM|\b(dddd|EEEE)\b[^'"]*\bMMM\b|weekday: ?['"]short['"]`
- H4: `HH:mm|hh:mm ?a|['"]tt['"]|:mm ?A\b` (exclude `numeric` and `iso` styles)
- H5: `\} ?[-\x{2013}\x{2014}] ?\{|['"] ?[-\x{2013}\x{2014}] ?['"]`
- H6: `(month|MMM)[^<]*</\w+>\s*<\w+[^>]*>[^<]*(day|Day|get(UTC)?Date|['"][dD]{1,2}['"])` (multiline)

**Batch 4b** (dates and times, the component-era checks). Every pattern here
is ripgrep-compatible: no lookaround, because the Grep tool aborts on it rather
than falling back. Where a check needs "X without Y", the pattern finds every X
and the rule says what to rule out by eye.

- H7: `\{\s*format(Full|Long|Medium|Short|Iso|DateTime|TimeOfDay|TimeRange|DateRange|Duration|Relative|Countdown)\(`
- H8: `format(Full|Long|Medium|Short|Iso|Glyph|TimeOfDay|Machine|Relative)\(\s*[^,()]+\s*\)`
- H9: `timeZone:\s*viewerTimeZone\(\)`
- H10: `resolvedOptions\(\)\.timeZone`
- H11: `['"]\s*(·|&middot;)\s*['"]|['"]\s+to\s+['"]`
- H12: `<CalendarTile[^>]*\bdateTime=` (then check each hit for `label=`)
- H14: `suppressHydrationWarning`
- H13: `<CalendarTile[^>]*dateTime=` and `<DateTime` (flag when both land within ~15 lines of each other)
- H15: `<time[ >]` (then check each hit for `dateTime`)

**Batch 5** (setup: check CSS files only):

- G1: `@import.*roadie-core`
- G2: `@import.*roadie-(components|charts|editor|illustrations|widgets)/css`

**Batch 6** (linking). Prettier often puts each JSX prop on its own line, so run E6 to E8, I2 to I4, and I6 with multiline on (Grep `multiline: true`, `rg -U`). A `[^>]*` match also stops at an arrow function's `=>`, so check components with inline handlers by eye:

- I1: `<RoadieProvider\s[^>]*?\blink=|<RoadieLinkProvider\s[^>]*?\bLink=` (in root layouts; flag when absent)
- I2: `<(Button|IconButton|Card|Breadcrumb\.Link|Carousel\.TitleLink|Tabs\.Tab)[^>]*target=`
- I3: `<a\s[^>]*?\bhref=\{?['"`](https?:)?//`
- I4: `<(Button|IconButton)[^>]*onClick=\{[^}]*(navigate|router\.push|window\.location|history\.push)`
- I5: `\btext-(danger|success|warning|info|brand|accent)([^-\w]|$)`
- I6: `\brender=\{\s*<a\s[^>]*?\bhref=`

## Fixing strategy

- Fix one category at a time, starting with critical
- After each category, re-scan to verify no regressions
- For large codebases, offer to fix file-by-file or all at once
- Always preserve existing behaviour: semantic replacements should render identically
- When fixing raw scale references (A2), identify the intent context first. If inside an `intent-*` ancestor, only the emphasis/bg/text class is needed
- When removing `colorPalette` (E2), also check if the component still uses other v1 patterns. Flag for broader migration if so
- For headings (D1), choose `text-display-ui-*` for UI headings and `text-display-prose-*` for content headings
- When migrating links (E6, E7, I1 to I4, and I6), mount the provider (I1) first. Without it every `<Button href='/x'>` renders a plain `<a>`
- For deprecated APIs (E6 to E8 and any other deprecation in the manifest), hand off to `/roadie:migrate`, which runs codemods for the mechanical rewrites
