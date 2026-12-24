# @oztix/roadie-widgets

## 3.8.3

### Patch Changes

- bf62786: The cart drawer closes straight to its docked height. It used to measure its header and footer while they were still shrinking, so `--cart-drawer-height` and `onHeightChange` reported heights it only passed through, and in React the close could take twice as long on a slow device. A Vue drawer first drawn open no longer stops a few pixels off its docked height. `MEASURE_PROGRESS_MAX`, from `@oztix/roadie-widgets/cart`, is now 0 and inclusive, so compare progress with `<=`, not `<`.
- Updated dependencies [b8e82eb]
- Updated dependencies [d3bc563]
- Updated dependencies [a6a0b85]
- Updated dependencies [66420ea]
- Updated dependencies [0c2d979]
- Updated dependencies [5fe0ffc]
- Updated dependencies [fcf8b23]
- Updated dependencies [40ac733]
- Updated dependencies [9bfc13b]
  - @oztix/roadie-core@2.16.0

## 3.8.2

### Patch Changes

- c7b4f82: Dependency patch and minor updates: tailwind-merge 3.7.3 in core, @tanstack/charts and @tanstack/react-charts 1.5.0 in charts, @tanstack/react-virtual 3.14.34 in components, Tiptap 3.35.2 in the editor, and focus-trap 8.2.6 in widgets. `cn()` picks up tailwind-merge's merge fixes, such as `mask-circle` and `mask-ellipse` replacing each other and `--spacing()` arbitrary values counting as lengths, and grows by about 520 B brotli, which every small subpath that uses it carries. The charts root and `./dashboard-view` grow by about 6 KB brotli with @tanstack/charts 1.5.0. No peer range changes in these.
- 8fc199f: Update the `motion` peer range to allow 15 (`^12.0.0 || ^13.0.0 || ^14.0.0 || ^15.0.0`), and build and test the cart against motion 15.0.2. An app that moves to motion 15 carries about 4 to 6.6 KB more brotli in the React and Vue cart drawer and the React cart contents; an app that stays on 12 to 14 is unchanged.
- Updated dependencies [035b9d5]
- Updated dependencies [c7b4f82]
- Updated dependencies [035b9d5]
  - @oztix/roadie-core@2.15.0

## 3.8.1

### Patch Changes

- a5cd671: A page that mounts both the React and Vue `CartDrawer` now keeps body scroll locked until both have closed, since the two skins share one scroll lock, open height, and height spring. Nothing else changes for apps.
- 7cb1c90: The React and Vue `CartDrawer` skins now run one shared drag and snap module instead of a copy each. Nothing changes for apps.
- 638cf4a: Fix `CartDrawer` flashing to full height for a frame as it opens, in React. A drag that starts while the drawer is still settling now follows the pointer instead of toggling it, and the closed drawer rests at exactly `--cart-drawer-height`. In Vue, `initialState: 'open'` now opens the drawer when `open` is omitted, and two drawers on one page no longer overwrite each other's `--cart-drawer-height`.
- d83a06a: The cart warns once in development when its `currency` isn't a code Intl knows, as it then shows prices in Australian dollars.
- 84f7705: The cart's "Removing…" veil now drops its blur and turns solid when someone reduces transparency, in the React and Vue skins.
- 4813819: Reword the package description on npm without an em dash: widgets with framework-agnostic logic and React and Vue skins, starting with the shared cart drawer.
- Updated dependencies [dbaf0ab]
- Updated dependencies [8439a22]
- Updated dependencies [11fc6aa]
- Updated dependencies [3fadb5a]
- Updated dependencies [31eb39d]
- Updated dependencies [811255b]
- Updated dependencies [4439322]
- Updated dependencies [5f33a58]
- Updated dependencies [f92641f]
- Updated dependencies [5343e23]
- Updated dependencies [fb98580]
- Updated dependencies [c925d33]
- Updated dependencies [260ae3c]
- Updated dependencies [04dc330]
- Updated dependencies [4e8b502]
- Updated dependencies [fa24ec7]
- Updated dependencies [cb8db2d]
- Updated dependencies [d83a06a]
- Updated dependencies [40a22c0]
- Updated dependencies [32c666b]
- Updated dependencies [9b1ef0e]
- Updated dependencies [44501ab]
- Updated dependencies [a71f81b]
- Updated dependencies [523432d]
- Updated dependencies [91b0f63]
- Updated dependencies [9d115a5]
- Updated dependencies [37d1715]
  - @oztix/roadie-core@2.14.0

## 3.8.0

### Minor Changes

- b6ff15e: Add `types` to `roadie.manifest.json`: each exported object type a component's props name, such as an item in a list prop, with its import path and every field's type, whether it's required, and its description. It follows each field's type to the next type the same package exports, so a CMS or an agent can check every nested field a component needs, such as a Testimonial quote's `person` and that person's `name`, which a prop's type name alone (`readonly TestimonialQuote[]`) didn't say. Fields keep the same rules as props: literal unions are listed in the order they're declared, and fields from the DOM or React are left out. A type re-exported under another name gives that name as `export`, a generic type lists its `typeParameters`, and a type that also takes keys it doesn't name gives their type as `additionalFields`.

### Patch Changes

- 1eaba6a: Fix the cart's animated subtotal and drawer total reading differently from its prices. Every cart price now reads through `currencyFormat` from `@oztix/roadie-core/number`, in the cart's `locale` and `currency`: a German euro cart reads `1.200,00 €`, an `en-AU` yen cart `JPY 1,200`, and an `en-US` Australian dollar cart `$1,200.00`, where it read `A$1,200.00` before. Deprecate `currencyPrefix`: pass `locales` and `currencyFormat({ currency })` to NumberFlow instead.
- 2e680e2: Reword prop descriptions and code comments without em dashes, so the props tables and editor hints follow the house punctuation. No behaviour changes.
- fd2363d: Import Roadie components from their own subpaths instead of the root entry, so a bundler or the Next.js compiler resolves only the components the cart renders, not the whole root entry.
- Updated dependencies [700daba]
- Updated dependencies [8682b82]
- Updated dependencies [52f8d4e]
- Updated dependencies [b0f142f]
- Updated dependencies [1b02fc5]
- Updated dependencies [18b7674]
- Updated dependencies [ef4073a]
- Updated dependencies [7258634]
- Updated dependencies [1ddb0e9]
- Updated dependencies [b596cb6]
- Updated dependencies [ba2a0a5]
- Updated dependencies [23648c3]
- Updated dependencies [6652cd3]
- Updated dependencies [d10c7ea]
- Updated dependencies [8844f80]
- Updated dependencies [12fb8db]
- Updated dependencies [903a9c9]
- Updated dependencies [f744bdf]
- Updated dependencies [2de86a6]
- Updated dependencies [2e680e2]
- Updated dependencies [4775892]
- Updated dependencies [d89065e]
- Updated dependencies [149f822]
- Updated dependencies [9b08c81]
- Updated dependencies [81db776]
- Updated dependencies [4766b86]
- Updated dependencies [a30fd81]
- Updated dependencies [8bb10ff]
- Updated dependencies [0cc1e1f]
- Updated dependencies [4cbe638]
- Updated dependencies [a54bf74]
- Updated dependencies [64ae958]
- Updated dependencies [1ddb0e9]
- Updated dependencies [8a94353]
- Updated dependencies [a135999]
- Updated dependencies [4766b86]
  - @oztix/roadie-core@2.13.0

## 3.7.1

### Patch Changes

- 07bf5b8: Update `CartContents` to stable, so a breaking change to it only comes in a major version.
- Updated dependencies [574a12a]
- Updated dependencies [15435ad]
- Updated dependencies [6115664]
- Updated dependencies [b15d667]
- Updated dependencies [7835e36]
- Updated dependencies [0e0bd9a]
- Updated dependencies [4d0f1bb]
- Updated dependencies [764944f]
- Updated dependencies [6483954]
  - @oztix/roadie-core@2.12.0

## 3.7.0

### Minor Changes

- b0e7656: Widgets now ship `@oztix/roadie-widgets/roadie.manifest.json`, with the same shape as the other packages' manifests. It lists every export, including the Vue skins, and describes the React components (`CartDrawer`, `CartExpiryDialogs` and `CartContents`) with their props and docs pages. The Vue skins appear as exports only. Deprecated re-exports, such as `CartExpiryModals` and the `cart-drawer/core` shim, are listed under `deprecations`.

  Every component in the components and charts manifests now has a `docs` link. The spot illustrations, `RoadieProvider`, `RoadieLinkProvider`, `ThemeProvider`, `RequiredIndicator`, `OptionalIndicator`, `LegendKey` and `DashboardView` link the page or section that documents them.

### Patch Changes

- c247b1f: `buildBrowseHref`, and so `CartDrawer`'s default "Browse events" target, now
  returns the collection route with the id in the path,
  `/collection/{collectionId}`, instead of `/collection/?id={collectionId}`.
- 5e9a8bd: `@oztix/roadie-core/theme` exports `DEFAULT_ACCENT_COLOR`, so components, widgets, and apps share one default accent. Its value is `#0191eb`, the accent step 9 that tokens.css ships. `@oztix/roadie-components` re-exports it, and its value changes from `#0091EB` to `#0191eb`, one step of red apart, so the default matches the tokens. The Vue cart drawer theme reads the same constant.
- 9f5b46b: Requires `focus-trap` 8.2.3, which keeps an input's caret and selection when a trap activates in an iframe.
- 2864158: The manifest gives `CartDrawer` and `CartContents` their usage code as an example, and describes `CartExpiryDialogs`.
- c836800: The `motion` peer range now accepts `^14.0.0` alongside 12 and 13. Motion 14
  only removes internal APIs the widgets never used, so the cart drawer and cart
  contents behave the same on all three.
- Updated dependencies [9196e9a]
- Updated dependencies [0fe97b2]
- Updated dependencies [ddcad84]
- Updated dependencies [e2007ba]
- Updated dependencies [cc39346]
- Updated dependencies [4c9bc5c]
- Updated dependencies [5e9a8bd]
- Updated dependencies [9596020]
- Updated dependencies [e7e4efb]
- Updated dependencies [d52ab01]
- Updated dependencies [bf0ec67]
- Updated dependencies [54c87b2]
- Updated dependencies [e7e4efb]
- Updated dependencies [b74a7bd]
- Updated dependencies [1336d18]
- Updated dependencies [7fe7954]
- Updated dependencies [0b234a4]
- Updated dependencies [99111f3]
- Updated dependencies [ff2f04d]
- Updated dependencies [156ca60]
- Updated dependencies [c09a86a]
- Updated dependencies [f57dfba]
- Updated dependencies [eb8cb85]
- Updated dependencies [60bebfd]
- Updated dependencies [94c5e81]
- Updated dependencies [d72d07b]
- Updated dependencies [c324014]
- Updated dependencies [8b5de45]
- Updated dependencies [0c67df7]
- Updated dependencies [853d76c]
- Updated dependencies [230a991]
- Updated dependencies [0a72e40]
- Updated dependencies [fe925b2]
- Updated dependencies [83e9966]
- Updated dependencies [ed68775]
- Updated dependencies [ba7ede5]
- Updated dependencies [e3b095a]
- Updated dependencies [a9a6b8a]
- Updated dependencies [ff2f04d]
- Updated dependencies [1ae382b]
- Updated dependencies [fad898f]
  - @oztix/roadie-core@2.11.0

## 3.6.2

### Patch Changes

- b67cf46: `ThemeProvider`, `getAccentStyleSync` and the cart drawer's accent theming cap
  the accent's chroma to what sRGB can show at step 9, through
  `getAccentChromaSync` from `@oztix/roadie-core/colors`. A saturated green or
  cyan accent no longer renders its strong fill too light for white text.
- Updated dependencies [97854ae]
- Updated dependencies [200dbed]
- Updated dependencies [b4ca530]
- Updated dependencies [e0371c6]
- Updated dependencies [6ec114f]
- Updated dependencies [b67cf46]
- Updated dependencies [e0371c6]
- Updated dependencies [47c7147]
- Updated dependencies [f898797]
  - @oztix/roadie-core@2.10.0

## 3.6.1

### Patch Changes

- Updated dependencies [dba660b]
- Updated dependencies [dba660b]
- Updated dependencies [dba660b]
  - @oztix/roadie-core@2.9.0

## 3.6.0

### Minor Changes

- f3990bd: **Peer dependency change: React 19.2 or later is now required.** The `react`
  and `react-dom` peer ranges move from `^19.0.0` to `^19.2.0` in both packages.
  Upgrade React to 19.2 before taking this release. Roadie now uses
  `useEffectEvent`, which first shipped in React 19.2. The widgets' React peer
  stays optional, so Vue-only installs are unaffected.

### Patch Changes

- Updated dependencies [f3990bd]
- Updated dependencies [f3990bd]
- Updated dependencies [65ba926]
- Updated dependencies [4deb856]
- Updated dependencies [8c2ca73]
- Updated dependencies [5363c7a]
  - @oztix/roadie-core@2.8.0

## 3.5.1

### Patch Changes

- Updated dependencies [8c8b666]
  - @oztix/roadie-core@2.7.0

## 3.5.0

### Minor Changes

- c989b7e: Add a date and time standard: a formatting module and four components.

  `@oztix/roadie-core/datetime` is a new subpath export. It turns an instant into
  text and is the single place dates are spelled. Every call takes an explicit
  `timeZone`, with no browser fallback, because an event time rendered in the
  reader's zone is silently wrong for anyone not standing at the venue.

  `dateStyle` and `timeStyle` are two names for one ladder, `full` / `long` /
  `medium` / `short` / `iso` and `long` / `medium` / `short` / `numeric`, with
  presets for each step. Ranges join with the word `to` rather than a dash, which
  screen readers skip. The meridiem closes up against the digits, so times read
  `7:30pm`.

  Alongside the presets: ranges, durations, countdowns, relative time, and
  machine readable output. `formatMachine` carries the zone's offset so a value
  identifies an instant; `formatIso` deliberately omits it, for export columns
  read as local wall-clock. Instants may be a `Date` or anything carrying
  `epochMilliseconds`, and durations may be milliseconds, an ISO 8601 string, or
  the field object `Temporal.Duration` exposes, so Temporal values work today.

  `DateTime`, `Duration` and `Countdown` are new components. They render a `time`
  element and set its machine readable value, which is the part that is easy to
  get wrong and wrong silently. `CalendarTile` is the exception: it abbreviates
  too hard to be an accessible name, so by default it is an `aria-hidden` `div`
  and the date line beside it owns the `time`. Pass `dateTime` and it becomes one
  itself, which is only right where the tile is the sole date in its region. `Countdown` animates its digits
  with `@number-flow/react`, which components now depends on directly rather than
  asking consumers to install: the root barrel imports it, and a bundler resolves
  every import before it tree shakes, so a peer would break `import { Button }`
  for anyone who had not added it. `CalendarTile` ships a matching `calendar-tile`
  CSS utility for templates that cannot run React.

  **Four visible changes to the shipped cart widget.** Day headers no longer mix
  an abbreviated weekday with a full month, so `Fri, 27 November 2026` becomes
  `Fri 27 Nov 2026`. Time and date ranges join with the word `to` rather than an
  en dash. Seat runs join with a hyphen rather than an en dash, matching how
  number ranges are already written elsewhere, so `A1–4` becomes `A1-4`. And a
  time whose timezone cannot be resolved now renders nothing rather than falling
  back to the browser's own clock, because a plausible time in the wrong zone is
  worse than no time at all.

  Rebuilds the Intermission faces so `tnum` reaches every digit. The digits 1, 4,
  6 and 9 were left proportional, so any column of numbers drifted as values
  changed. The faces are served from new CDN URLs.

### Patch Changes

- Updated dependencies [c989b7e]
  - @oztix/roadie-core@2.6.0

## 3.4.1

### Patch Changes

- Updated dependencies [5d05bd1]
  - @oztix/roadie-components@2.11.0
  - @oztix/roadie-core@2.5.0

## 3.4.0

### Minor Changes

- bad84a3: The cart urgency badge now shows the full "x mins remaining to checkout" label
  in `CartContents` and in `CartDrawer` (when open), including when more than 5
  minutes remain. The "remaining to checkout" tail previously only rendered in the
  under-5-minute (mm:ss) format, so the long format showed a bare "5 mins";
  `CartContents` also never revealed the tail because it passed no `progress`.
  The ticket-count pill likewise reveals its full "x tickets" label (singular "1
  ticket") in the same places, using the same progress-driven reveal. React and
  Vue parity preserved; the drawer's collapsed peek state is unchanged.

  `CartExpiryModals` is renamed to **`CartExpiryDialogs`** (React and Vue).
  `CartExpiryModals` / `CartExpiryModalsProps` remain as deprecated aliases and
  will be removed in v3.0.0. The dialogs are rebuilt on the canonical `Dialog`
  compound (`Dialog.Header` with a centred `IconTile`, `Dialog.Body`,
  `Dialog.Footer`) so spacing and action-button placement match the design
  guidelines: the warning uses the `warning` intent, the expired dialog uses
  `danger`, and footer actions are centred at their natural width instead of
  stretched full-width.

## 3.3.0

### Minor Changes

- ba6b822: Cart widgets: standalone **CartContents**, a controllable **CartDrawer**, richer
  event data, and Vue parity. All changes are additive and backward-compatible.

  **New standalone CartContents widget**
  - New `@oztix/roadie-widgets/cart-contents/react` and `.../vue` export
    `CartContents` — the day-grouped event/ticket list (sticky day headers, event
    images, reserved-seat range badges, per-event remove with animated exit) — plus
    (React) `CartContentsProps` and the `CartDetails` / `CartEvent` / `CartTicket`
    / `CartSeat` types. Pulls in only the list (no overlay, drag, focus-trap, or
    expiry code).
  - `CartContents` is now the canonical home of the list and `CartDrawer` composes
    it (the drawer depends on cart-contents, never the reverse — no duplication).
  - A `container` prop picks the layout preset: `drawer` (default) is the body-only
    list; `page` is the full standalone `/cart` experience — a fill-height column
    with a **Cart** header (ticket count + live expiry), a sticky edge-to-edge
    footer, and a centred empty state. Give the parent a height (e.g.
    `<div className="min-h-full">`); no external `flex-1` / `mt-auto` /
    `justify-center` needed.
  - Removing the last event animates (list crossfades to the empty state through
    one presence tree). The footer (`CartFooter`) and `CartUrgencyBadge` are shared
    internal components, so the page and drawer keep identical spacing.
  - A `removingEventId` prop drives a per-event loading state: set it for the
    duration of your async remove and the list dims with a danger **Removing…**
    overlay (a blurred, header-aligned panel over that event) until it leaves the
    cart. `CartDrawer` wires this through its own remove flow, replacing the old
    centre spinner. The `page` container also uses the larger (`md`) empty-state
    size; `drawer` keeps the compact (`sm`) one.

  **CartDrawer**
  - Now controllable: an `open` prop (React + Vue, with `v-model:open` on Vue)
    opens/closes the drawer from anywhere in your UI (e.g. an inline "View cart"
    button), animating with the same spring as a tap. Standard controllable
    pattern — `open` drives it, tap/drag report via `onOpenChange`. Omit `open` for
    the existing uncontrolled behaviour seeded by `initialState`.
  - **Event schedules:** events can carry `eventEndAtUtc` (and venue-local
    `eventEndDateKey`) for a finish time (`7pm – 11pm`) or multi-day range
    (`6:30pm – Sun 4 Oct, 9pm`) via shared `formatEventSchedule` / `formatDayShort`
    core helpers.
  - **Venue timezone:** an optional `eventTimeZone` (IANA id) renders schedule
    times in venue-local time via the shared `formatTime` helper; omitted = browser
    time as before; an invalid id safely falls back rather than throwing.
  - **Reserved seating:** `CartTicket.seats` takes structured `CartSeat[]`
    (section / row / seat); the shared `formatSeatRange` core helper collapses
    consecutive seats into ranges (`Stalls B11–12`, `Mezzanine M3 · Circle C5`),
    rendered as a seat-icon badge. Omit for general admission.
  - Same-day events are split by a hairline; event/day-group removals animate;
    the header urgency badge splits into a ticket-count badge plus a countdown that
    animates in/out and hides when empty.
  - **Vue skin animation parity** with React: height springs via `motion` (open/
    close, drag), surface pop-in and empty-close fades, and the remove-confirm
    dialog animate to match; reduced motion gates the ticket bounce. The Vue skin
    now imports `motion` — install it alongside the other Vue peers.

  **Shared core + CSS**
  - New `@oztix/roadie-widgets/cart` — the framework-agnostic core (types,
    `createCartClient`, formatters) promoted out of the cart-drawer folder.
    `@oztix/roadie-widgets/cart-drawer/core` still works as a **deprecated**
    re-export (removed in the next major).
  - New `@oztix/roadie-widgets/css` — a Tailwind source-registration entry that
    ships its own `@source`, so consumers `@import '@oztix/roadie-widgets/css'`
    instead of hand-writing a `node_modules` path. It registers only the widget
    classes; React consumers also import `@oztix/roadie-components/css` (the React
    skins render Roadie components), Vue consumers don't.

### Patch Changes

- Updated dependencies [ba6b822]
- Updated dependencies [5e3b922]
  - @oztix/roadie-components@2.10.0
  - @oztix/roadie-core@2.4.0

## 3.2.0

### Minor Changes

- 635f07e: Cart drawer event rows now show a full schedule and reserved seating, and the
  Vue skin is brought to parity with React.
  - **Schedules:** events can carry an `eventEndAtUtc` (and venue-local
    `eventEndDateKey`). Rows render a finish time (`7pm – 11pm`) or a multi-day
    range (`6:30pm – Sun 4 Oct, 9pm`) via the new shared
    `formatEventSchedule` / `formatDayShort` core helpers. Existing data without
    end fields is unchanged (start time only).
  - **Reserved seats:** `CartTicket.seats` takes **structured** `CartSeat[]`
    (section / row / seat). The new shared `formatSeatRange` core helper groups by
    section + row and collapses consecutive seats into a range (e.g.
    `Stalls B11–12`, `Mezzanine M3 · Circle C5`), so every skin and consumer
    renders seating identically. Shown as a seat-icon badge beside the ticket name.
  - **Same-day events** are separated by a hairline divider; event and day-group
    removals animate height + opacity, and the header urgency badge splits into a
    ticket-count badge and a separate countdown badge that animates in/out and
    hides when the cart is empty.
  - Header/footer spacing, the drag handle, container-query event images, and the
    remove-confirm popover arrow are refined to match across both skins.

  All additions are backward compatible — the new `CartEvent` / `CartTicket`
  fields are optional and the new core exports are additive.

### Patch Changes

- Updated dependencies [635f07e]
  - @oztix/roadie-components@2.9.1

## 3.1.0

### Minor Changes

- 4d0aef9: Cart drawer: remove an event via an inline confirm popover, an in-drawer empty
  state that slides and fades out on close, and fullscreen-on-open on mobile.

  Fixes:
  - "Browse events" now navigates to the collection events page
    (`/collection/?id=…`) instead of the cart route.
  - The remove-confirm popover aligns within the drawer (React/Vue parity) and no
    longer blocks the drawer's close button while open.

## 3.0.0

### Major Changes

- 3142ef0: **Breaking (Vue skin):** the cart drawer's Vue skin now emits raw
  Roadie/Tailwind utility classes — the same ones the React skin uses — instead
  of shipping a self-contained, hand-authored `rc-` stylesheet. This makes
  core, React, and Vue share a single styling source of truth.

  The host **must** now provide the styles, exactly as every React Roadie
  consumer already does — run **Tailwind CSS v4** in the host build and, in the
  host's global CSS:

  ```css
  @import '@oztix/roadie-core/css';
  @source '../node_modules/@oztix/roadie-widgets/dist/cart-drawer/vue';
  ```

  That single import covers everything, animation included — the widget no longer
  ships a stylesheet of its own (the drawer's keyframes now live in Roadie core as
  `animate-nudge` / `animate-pop` / `motion-pop-in`).

  A host that loads neither Tailwind nor Roadie core CSS renders the drawer
  **unstyled**. Hosts that cannot run Tailwind v4 are not supported by `3.0.0`
  and should stay on `2.x`.

  **Migration:**
  - Remove `import '@oztix/roadie-widgets/cart-drawer/vue/style.css'` — the
    `./cart-drawer/vue/style.css` export has been **removed**. There is no
    replacement stylesheet to import; the keyframes ship from `@oztix/roadie-core/css`.
  - Add the Tailwind v4 + `@oztix/roadie-core/css` import + `@source` scan shown
    above.
  - The Vue skin now renders icons via `@phosphor-icons/vue`, added as a new
    **optional peer dependency** (`^2.2.0`). Install it in the host.

  The overlay blur changes from a hand-rolled `blur(2px)` to Roadie's
  `emphasis-overlay` (`blur(8px)`), and button heights align to Roadie's
  `btn-md` / `btn-sm` tiers to match what the React skin renders.

### Minor Changes

- 3142ef0: Cart drawer can now remove a whole event from the cart (both skins). The
  core client gains a `removeItem(cartId, eventId)` method that `POST`s to
  `.../events/{eventId}/remove` and refetches the cart, and each skin renders a
  remove-confirm popover on the event row so the action is a deliberate,
  two-step interaction. This new core surface is what justifies the
  `cart-drawer/core` size-limit budget.

### Patch Changes

- 0ba959a: Add a `z-alert` layering tier and let `Dialog` pick its z-index from the ARIA `role`.
  - **core**: new `--z-index-alert` (80) tier above `tooltip`, for blocking alert dialogs that must stack over an open modal or drawer.
  - **components**: `Dialog.Root` accepts `role='dialog' | 'alertdialog'` (default `dialog`). `alertdialog` sets `role="alertdialog"` on the surface and raises the backdrop + surface to `z-alert`.
  - **widgets**: cart-drawer expiry modal uses `role='alertdialog'`; cart-drawer layering migrated to named z-index tiers and footer shadow tinted via `--intent-hue`.

- Updated dependencies [82ae89b]
- Updated dependencies [0ba959a]
  - @oztix/roadie-core@2.3.0
  - @oztix/roadie-components@2.9.0

## 2.0.1

### Patch Changes

- Updated dependencies [2a43e97]
  - @oztix/roadie-core@2.2.0
  - @oztix/roadie-components@2.7.0

## 2.0.0

### Major Changes

- **Breaking:** `CartDrawer` is now presentation-only for expiry. It keeps the
  countdown pill and the `onExpire` signal, but no longer renders the expiry
  modals or hides itself when the cart expires — that is now the host's
  responsibility. This lets the host own the blocking/expired UX (and keep it
  mounted after the drawer is gone).

  `CartExpiryModals` and `useCartExpiry` (+ their types) are now exported from
  each skin's barrel as standalone pieces so the host can mount and drive them.

  Migration — read the hold's `expiresAtUtc` yourself, drive `useCartExpiry`,
  render `CartExpiryModals`, and drop the drawer once `expired` is true:

  ```tsx
  // React
  const { remaining, expired, showWarning, dismissWarning } =
    useCartExpiry(expiresAtUtc)

  return (
    <>
      {!expired && (
        <CartDrawer cart={cart} collectionId={id} onNavigate={nav} />
      )}
      <CartExpiryModals
        showWarning={showWarning}
        expired={expired}
        remaining={remaining}
        onDismissWarning={dismissWarning}
        checkoutUrl={checkoutUrl}
        browseHref={browseHref}
        onNavigate={nav}
      />
    </>
  )
  ```

  The Vue skin mirrors this with a `useCartExpiry` composable and the
  `CartExpiryModals.vue` component exported from `cart-drawer/vue`.

### Minor Changes

- 008f472: Surface booking fees in the `CartDrawer` footer (both skins). The fees line now
  reads **"Incl. $X booking fees. Delivery and refund protection calculated at
  checkout"** when the cart carries booking fees, falling back to **"Includes
  booking fees. Delivery and refund protection calculated at checkout"** when
  there are none — matching the full `CartContents` footer.

  The figure is summed client-side from the FRESH per-event `bookingFees` field on
  the `/cart` details payload (server: `item.InventoryBookingFee()`), via a new
  `deriveBookingFees` core helper. Like `deriveCartTotal`, it reads the computed
  per-event value rather than the stored, lag-prone cart total, so the fees line
  tracks the cart reactively. No new props are required by consumers — the drawer
  derives and renders the line automatically.

- cdf813f: Add a `context: 'collection' | 'event'` prop to `CartDrawer` (both skins) that
  drives the open-state secondary button. The button is now **"View cart"**
  (closed) / **"Browse events"** (open):
  - `context: 'event'` — "Browse events" navigates to the collection page so the
    user can browse more events.
  - `context: 'collection'` (default) — "Browse events" just closes the drawer
    (the collection page is already behind it).

  The browse target is built **inside the package** from the server-trusted
  `collectionId` (`buildBrowseHref` → validated by `isSafeRelativePath`) and routed
  through `onNavigate`. We deliberately don't accept a consumer-supplied browse URL
  or navigate callback: a tainted value (e.g. a `redirect=` query param) could turn
  "Browse events" into an open redirect, whereas internal construction guarantees
  `onNavigate` only ever receives a same-origin, collectionId-derived path.

  Backward-compatible: omitting `context` defaults to `'collection'`, preserving
  the prior close-on-secondary-button behaviour (only the label changes).

### Patch Changes

- 2355fc8: Stop the cart-drawer grabber painting a focus ring (a circle at the top) when
  the drawer is opened by drag or click. The focus trap now targets the dialog
  container (`tabindex="-1"`, no outline) on open instead of the first tabbable
  element (the drag grabber), matching the standard ARIA-dialog focus pattern.
  Keyboard users still tab to the grabber and see its `:focus-visible` ring, so
  accessibility is preserved.

## 1.3.0

### Minor Changes

- 8c8214f: Cart drawer — Website visual + theme parity across both skins.

  **Theming (both skins now themeable like the Website):**
  - The Vue skin's `--rc-*` colour tokens bridge to roadie-core ambient tokens
    (`var(--background-color-raised, …)`, `var(--color-accent-9, …)`, etc.), so
    the drawer inherits the collection accent (via `--accent-hue`) and dark mode
    (roadie tokens swap under `.dark`) — matching the React skin, which already
    inherits via roadie utility classes.
  - New `useRoadieTheme(accentColor)` Vue composable mirrors React's
    `ThemeProvider`: derives OKLCH hue/chroma from a hex and writes
    `--accent-hue`/`--accent-chroma` to `:root`, so a Vue app can apply a
    collection theme the same way the Website does. Reuses core's sync OKLCH
    helpers — no new dependency.

  **Visual parity (both skins):**
  - Mobile shell morph — full-bleed flush-bottom with top-only rounding on
    mobile, floating card from `sm` up (was always floating).
  - Spacing aligned to the Website (outer/section/ticket gaps); React drops a
    redundant wrapper and gains an opt-in `roundedDayHeaders` prop.
  - Vue footer now has the progress-driven lift shadow the React skin already had.
  - Centered empty state (icon, heading, prose) on both skins.
  - Vue motion (`bounce`/`pop`) gated behind `prefers-reduced-motion`.

### Patch Changes

- 1e54981: Fix the Vue `CartDrawer` freezing the tab when the drawer is dragged. The
  header/footer measurement setters ran on every re-render (Vue re-invokes
  template ref callbacks each render), tearing down and re-observing their
  `ResizeObserver`; each re-observe fired the callback, whose deferred write
  scheduled another render → re-observe → a cross-frame loop that pinned the main
  thread. It surfaced as a hard tab freeze with no console error (one render per
  tick never trips Vue's in-tick recursion guard), and was worst during a drag
  because `dragHeight` re-renders on every pointermove.

  `createHeightTracker.setElement` is now idempotent — it (re)observes only when a
  genuinely new element arrives and no-ops on same-element / transient-null
  re-invocations (real teardown stays in `onScopeDispose`). The header/footer ref
  callbacks are also hoisted to stable identities. Adds a regression test
  asserting the observer is not re-attached across re-renders.

## 1.2.2

### Patch Changes

- a5c525f: `groupEventsByDay` no longer throws when a cart event is missing its
  `eventStartAtUtc` (ordering key) or `eventDateKey` (grouping key). Previously a
  single undefined key crashed the `.localeCompare` sort, which — because it runs
  inside the `CartContents` render — blanked the entire cart list (and surfaced as
  `TypeError: Cannot read properties of undefined (reading 'localeCompare')`).

  The grouping now coerces absent keys defensively (consistent with the package's
  untrusted-payload trust seam): every item still renders, dated events keep their
  correct order/grouping, and any undated events trail in a final group rather
  than taking down the whole drawer. Date headers/times for undated events fall
  back to empty via the existing render-layer guards.

  Note: this is defence-in-depth. Correct ordering/day-grouping still requires the
  consuming app to supply `eventStartAtUtc` + `eventDateKey` on each event.

## 1.2.1

### Patch Changes

- 77885bc: Fix `ResizeObserver loop completed with undelivered notifications` warning in
  the cart-drawer drag composable. Header/footer height measurements taken
  inside the observer callback now schedule their state writes via
  `requestAnimationFrame`, so the observer no longer dispatches a fresh layout
  synchronously within its own callback frame.

## 1.2.0

### Minor Changes

- 7ab119d: `CartDrawer` (Vue + React) now builds the empty-state "Browse" target itself
  from the trusted `collectionId` via a new `buildBrowseHref` core helper, so
  consumers don't have to thread a request-param-derived value through to the
  navigation sink. `browseHref` is now an optional prop — when omitted (or when
  the supplied value fails `isSafeRelativePath`) the package builds the default:

  ```
  /collection/cart/?id={collectionId}&redirect={current path+search}
  ```

  This closes a class of `window.location.href` open-redirect findings (e.g.
  Aikido) in consumer apps where a request-param-derived `browseHref` could
  slip past server-side validation (a backslash-prefixed path like
  `/\evil.com` is accepted as "relative" by .NET's `Uri.TryCreate`, but the
  browser normalises it to a cross-origin redirect). The package now owns the
  URL pattern; consumer apps drop `browseHref` from their drawer config.

  Backward-compatible: existing consumers passing a `browseHref` keep working,
  and unsafe values are sanitised by falling back to the built default.

## 1.1.0

### Minor Changes

- `CartDrawer` (Vue + React) now builds the empty-state "Browse" target itself
  from the trusted `collectionId` via a new `buildBrowseHref` core helper, so
  consumers don't have to thread a request-param-derived value through to the
  navigation sink. `browseHref` is now an optional prop — when omitted (or when
  the supplied value fails `isSafeRelativePath`) the package builds the default:

  ```
  /collection/cart/?id={collectionId}&redirect={current path+search}
  ```

  This closes a class of `window.location.href` open-redirect findings (e.g.
  Aikido) in consumer apps where a request-param-derived `browseHref` could
  slip past server-side validation (a backslash-prefixed path like
  `/\evil.com` is accepted as "relative" by .NET's `Uri.TryCreate`, but the
  browser normalises it to a cross-origin redirect). The package now owns the
  URL pattern; consumer apps drop `browseHref` from their drawer config.

  Backward-compatible: existing consumers passing a `browseHref` keep working,
  and unsafe values are sanitised by falling back to the built default.

## 1.0.0

### Major Changes

- 6faf317: First stable release. Re-publish with a clean manifest: the `workspace:*`
  dependency ranges (`@oztix/roadie-core`, `@oztix/roadie-components`) are now
  rewritten to concrete semver ranges at publish time, so the package installs
  cleanly outside the monorepo. The previously published `0.1.0` leaked the raw
  `workspace:*` protocol and failed to resolve for external consumers.

## 0.1.0

### Minor Changes

- b0d8b40: Initial release. `@oztix/roadie-widgets` debuts with a shared cart drawer
  extracted from the Oztix website into a framework-agnostic package:
  - `cart-drawer/core` — BYOF transport client, drag math, urgency state
    machine, currency/date formatting, URL validation.
  - `cart-drawer/react` — React 19 skin.
  - `cart-drawer/vue` — Vue 3 SFC skin plus compiled stylesheet at
    `cart-drawer/vue/style.css` for Webpack/SCSS consumers without Tailwind.

  API is pre-1.0; expect breaking changes.
