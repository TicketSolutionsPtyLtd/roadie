# PR workflow

How a change gets from idea to `main` in Roadie. It applies to people and to
agents alike. Read `AGENTS.md` first; this page is the process around it.

## 1. Before you start

- **One PR, one concern.** Small PRs that a teammate can review in one
  sitting. Split a large change into a sequence that leaves `main` working
  after each step.
- **Branch from the latest `main`** in its own worktree:
  `git worktree add ../roadie-<slug> -b <prefix>/<slug> origin/main`, then
  `pnpm install --frozen-lockfile`. Never edit, check out, or build in the main
  checkout; it stays on `main`.
- **Clean up when the work is done.** Finished worktrees fill the disk fast.
  As soon as a PR merges, stop any dev server or preview started from its
  worktree, then run `pnpm cleanup --delete --branch <branch>` from the main
  checkout. It removes the worktree and the local branch only when the merged
  PR holds every commit and nothing uncommitted would be lost, and says why it
  kept anything. A session can't remove its own worktree, since it runs there
  and holds its lock. Claude Code never releases that lock, so `pnpm cleanup`
  treats one as stale once the process it names has exited, and the next
  `pnpm cleanup --delete` that covers the branch removes the worktree. A lock
  that names no process, or one whose process still runs, keeps it; if no
  session is using it, `git worktree unlock <path>` and run cleanup again.

  For a task you abandon, check `git status` is clean and the branch is
  pushed, unlock the worktree if no session is using it, then
  `git worktree remove <path>`; the branch stays.

  Delete every helper branch you make (a rebase or review branch) once it
  has done its job: `git branch -D <branch>`. Screenshots need no local
  branch (section 7).

  Every subagent brief says to remove its own scratch files and never leave
  a background server running. Delete only files you created, by exact path.
  Never delete or empty the scratchpad directory, since subagents share it
  with the parent session. `pnpm cleanup` with no flags lists everything that
  can go, each worktree it kept and why, and, oldest first, each branch it
  kept that no worktree holds; run it when
  `pnpm test:gated` or `pnpm preview` warns about low disk, and tell the
  maintainer when free space stays under about 20 GB.

- **Agree the intent before any code** for new components and system-level
  APIs. Don't commit plan or spec files: they bloat the diff and go stale.
  - **One PR:** the PR description is the plan and the record (section 7).
  - **A series of PRs:** keep a working spec in the gitignored `.scratch/`.
    As each PR lands, move its lasting decisions into the maintained docs
    below and drop them from the spec.
- **Lasting knowledge goes where it's maintained:** consumer changes in the
  changeset, rules in `AGENTS.md`, `CODING_STANDARDS.md` and the foundations
  pages, behaviour on the component's docs page, learnings in
  `docs/solutions/`, follow-ups in Jira (section 9). Corrections and learnings
  go into the repo, never agent memory.
- **Decide and carry on.** When a call is open, pick the recommended option,
  record it under Decisions, and keep going; the maintainer can veto it in
  review. Stop and ask only for a one-way door (section 7), a limit in section
  10, spending money, or anything outside the team. Check
  [`docs/decisions/`](../decisions/README.md) and the Oztix Decision log
  first. When a call will outlast the PR, the decisions README says which of
  the two it goes in.
- **Check prior art for a new component API.** See how two other platforms
  solve it and record what you take and what you avoid, with their cons,
  under Decisions.
- **Look for what already exists.** Before adding a token, utility, prop or
  mechanism, show that the cascade, intent, emphasis, data attributes or an
  existing component can't already do it. A second way to say the same thing
  makes choosing the right option harder.

## 2. Build

- **Test first.** Write the failing test, watch it fail, then write the code.
  Pure logic gets table-driven unit tests. Anything CSS decides gets a
  `*.browser.test.tsx` that runs in Chromium, WebKit and Firefox.
- **Fix root causes.** No retries, sleeps or `!important` to make something
  pass. If a component's styles leak into another (a parent's descendant
  selector resizing a nested icon), fix the scope, not the symptom.
- **Wire new public subpaths everywhere they ship from:** an `exports`
  entry in `package.json`; for JavaScript, a `tsdown.config.ts` entry unless
  a wildcard already covers it (components does) and a size budget.
  Components, charts, and blocks write `exports` from their source folders
  (`pnpm --filter <package> generate:exports`, which `build` runs, through
  core's `scripts/generate-exports.mjs`), so a new folder gets its subpath
  there; core, editor, widgets, and illustrations list `exports` by hand.
  Each package keeps a generated table, `size-budget.json`, of each JS
  subpath's brotli bytes: its own code (`own`), with its dependencies
  (`full`), and without what only an `import()` reaches (`initial`). `size`
  allows 3% or 300 B of growth, whichever is larger. For a new subpath, or
  growth you meant, build, run `pnpm --filter <package> size:update`, and
  commit the file. After taking `main`, build and run the update again;
  never merge the table by hand. A row named like `"./spot { Heart }"`
  measures that named import alone, so a barrel that stops tree shaking
  fails; to add one, put the row in with `{}` and run `size:update`. The
  update can't recreate a named row, so keep both sides' named rows when
  `main` conflicts with the table.
  A new `@utility` goes in `src/css/safelist.html`, or, when it joins a
  `cn()` family, into the generated `safelist.families.html` through
  `test -u`, as `AGENTS.md` says.
  CSS has hand-set Size Limit budgets in the `size-limit` field of a
  `package.json`: core's (`roadie.compiled.css`, brotli and raw, and what importing
  `@oztix/roadie-core/css` costs an app before Tailwind scans a source file),
  and the components, charts, and editor sheets: their own rules
  (`scripts/css-rules.css`), and core's floor with those rules and the
  utilities their `@source` finds in `dist` (`scripts/css-scanned.css`).
  Set one, or raise one, to about 10% above what you measure, never just
  above it, or the next small change crosses it again. After changing a
  package's CSS, build it and run `pnpm --filter <package> size`, which reads
  `dist`. The scanned budgets include core's floor, so after core's CSS grows,
  run `size` in components, charts, and editor too.
- **Changing Turbo config?** Read the installed turbo's `docs/README.md`
  first; the installed version may differ from what you know.
- **Changesets.** `minor` for a new export, `patch` for a fix, per package
  touched. While a release is held, edit the existing changeset of an
  unreleased API rather than adding a "breaking" entry for something nobody
  has installed. The docs changelog (`docs/src/lib/releases.ts`) shows the
  first sentence as the change's headline and sorts it by bump and opening
  word: `Add` is new, `Remove` or `Drop` is removed, any mention of
  `deprecat` is deprecated, `Update`, `Upgrade`, or `Migrate` is changed,
  and any other `patch` is a fix. Lead with what changed for the consumer.
  A breaking change to an alpha or beta API ships in a `minor` and opens
  with "Breaking", so the changelog marks it and gives it a card.
- **Highlight cards.** A new component gets a card on the changelog when
  its changeset opens "Add `Name`", or "Add `A` and `B`" for several, each
  with a docs page of its own. An import path in brackets can follow a
  name. Then a comma and what it is, which becomes the card's description:
  "Add `Calendar` (`@oztix/roadie-components/calendar`), a month grid for
  choosing a date." After the names, only a comma or other punctuation,
  "component", "compound", "for", or "to" or "in" before a name in
  backticks ("Add `Calendar` to `@oztix/roadie-components`") keeps it a
  card.
  Anything else reads as a part of the component, so "Add `Badge` `tag`
  variant." and "Add `Badge` support for icons." list as changes. "For"
  is there on purpose: straight after the names, it says what the
  component is for, as in "Add `Badge` for scanning tickets."
  A new package opens "First release of
  `@oztix/roadie-name`", with a paragraph after that sentence to describe
  it, and needs entries in `RELEASED_PACKAGES` and `PACKAGE_PAGES` in
  `docs/src/lib/releases.ts`. CI warns when a changeset misses a card
  (`node docs/scripts/check-changesets.ts`).
- **Plugin skills.** A change under `skills/` adds a `roadie-skills`
  changeset, patch or minor (never major), or CI fails. The plugin version
  ships when the maintainer merges Version Packages, as
  [`skills/README.md`](../../skills/README.md) says.

## 3. Roadie conventions and foundations (blocking)

Every PR is checked against these before review. Fix every real hit.

- **`AGENTS.md`**: colour utilities and intents, emphasis shortcuts,
  interaction utilities, layout (grid first, `gap` not margin), shape tiers,
  iconography (bold Phosphor, `Icon` suffix, Tailwind sizing), typography
  (raw elements with `text-display-*`), linking (`href`, never `next/link`
  inside `packages/`; the docs app may use it), forms (`Field` wraps every
  control), the `:has()` selector rule, and the code rules.
- **[`CODING_STANDARDS.md`](CODING_STANDARDS.md)**: the reviewer's
  judgement rules.
- **Foundations pages** in `docs/src/app/foundations/` for the area you
  touch: layout, typography, shape, interactions, colours, elevation,
  iconography, date and time, linking.
- **Component patterns**: `docs/contributing/BASE_UI.md` for Base UI
  wrappers, `docs/contributing/COMPOUND_PATTERNS.md` for compounds, and
  `Badge/index.tsx` as the cva reference.
- **Roadie audit** of the added lines (`git diff origin/main...HEAD -U0`):
  hardcoded colours, `dark:` variants, `flex flex-col` stacks, margin for
  sibling spacing, icon `size` props or wrong weights, headings without display
  classes, inline styles with a utility equivalent, `div` with `onClick`,
  deprecated APIs, non-existent text colours, manual hover instead of
  `is-interactive`.
- **Prop vocabulary** for new components: compare every prop name and value
  set with existing components that share the concept, and across every
  component in a batch built in parallel. Booleans are bare
  adjectives (`disabled`, `contained`, `combined`), never `is*`.
- **Contrast** is measured with APCA, never WCAG 2 ratios, at the
  thresholds on the [colours page](https://ticketsolutionsptyltd.github.io/roadie/foundations/colors#contrast).
  Any accepted exception is written down in the test and the docs.
- **Comments**: only the why, never the what.
- **Content** follows the
  [Content section](https://ticketsolutionsptyltd.github.io/roadie/content)
  (`docs/src/app/content/`), with venues, events, and promoters from
  [`EXAMPLE_DATA.md`](EXAMPLE_DATA.md). Only Australian cities and bands are
  real.

## 4. Docs (blocking for new components)

- A page built from `docs/src/app/components/fieldset/page.mdx` and checked
  line by line against `docs/contributing/COMPONENT_DOC_TEMPLATE.md`.
- A `case` in `docs/src/components/ComponentSkeleton.tsx` so the
  `/components` index shows the component as it ships, checked in light and
  dark. Chart pages need one in `ChartPreview.tsx`, foundations in
  `FoundationPreview.tsx` and token families in `tokens/TokenFamilyArt.tsx`;
  `CataloguePreview.test.tsx` fails for any listed page without art.
- Edit `.mdx` by hand; never run a formatter on it.
- Docs never point at files or code that `main` doesn't have.

## 5. Verify locally

- `pnpm build && pnpm typecheck && pnpm lint`, then
  `pnpm test:gated <package>` for each touched package, which runs the
  browser tests for the files you touched too, and the `size` script of
  every touched package that has one (`pnpm --filter <package> size`; `docs`
  has none). `pnpm build` builds the packages only, so also run
  `pnpm build:docs` when the change touches anything the docs site reads:
  a docs page, a docs component, or a package's exports or CSS. When a
  change touches a package's `exports`, `files`, or types, also run
  `pnpm turbo check:package --filter='./packages/*'` (attw, `check:dts`,
  the Server Component import check, the Node ESM import check, and the
  tarball guard), which `build` doesn't run.
- Rebuild before browser tests; stale `dist` misleads the `:has()` guard.
- **Docs e2e tests** (`docs/e2e/`) drive the static export in `docs/out`
  with Playwright, so build the docs first, with the base path CI uses, and
  pass the same base path to the tests:

  ```bash
  NEXT_PUBLIC_BASE_PATH=/roadie pnpm turbo build --filter=docs
  NEXT_PUBLIC_BASE_PATH=/roadie pnpm --filter docs test:e2e
  ```

  They run in Chromium; set `E2E_BROWSER=firefox` or `E2E_BROWSER=webkit`
  for another engine (`pnpm exec playwright install <engine>` once). CI
  adds Firefox on `main` and on a PR with the `full-browsers` label; run
  WebKit locally, since on Linux it times out. Add a
  file path after `test:e2e` to run one file. Rebuild after any change the
  tests read, since they never see your source, only `out`.

- **Keep the machine cool.** Check `uptime` before starting an agent, and
  wait while the 1-minute load is above the core count. Run tests with
  `pnpm test:gated <package>`, never vitest or `pnpm test` directly. It
  waits for the load, runs the changed tests in Chromium on half the cores,
  and stops after 10 minutes. It runs the Vitest projects CI runs, read from
  the package's `test` and `test:browser` scripts; the CPU-throttled perf
  tests run only with `--perf`. A draft PR runs no browser tests in CI, and
  marking it ready runs them once, in Chromium only. WebKit and Firefox run
  on `main` and nightly, or on the PR with the `full-browsers` label. The
  pre-push hook waits up to 15 seconds for the load, then checks only what
  the diff touches: the repo guards, formatting, an incremental typecheck of
  the changed packages, and their tests beside the change plus their guard
  tests. It runs the browser tests beside the change, or components' CSS
  suite for a change to core's CSS, in Chromium, Firefox, and WebKit, one
  engine at a time, and names each engine it ran. An engine Playwright
  hasn't installed is left out, with the command to install it. It builds
  what the typecheck and browser tests read with no time budget, since a
  build stopped midway empties `dist`, and gives every other step one. It
  prints what it left to CI with the command to run each, so never push with
  `--no-verify`. Give browser tests explicit timeouts and never wait on an
  infinite animation. Stop dev servers you start, and run `pnpm cleanup`
  (`--delete` to delete) when disk runs low.
- **Demo user-visible changes before pushing.** `pnpm preview` serves the
  docs from your worktree and prints the URLs a phone can open; set
  `ROADIE_PORT_RANGE` to your session's range and extra hosts in
  `NEXT_DEV_ORIGINS`. Send the link to the maintainer in a session message,
  never in the PR. Put screenshots at phone and desktop widths in light and
  dark in the PR (section 7), and work on something else until the
  maintainer's OK. Tooling, CI, skills, and docs-text PRs skip the demo.
- **Check the file list** (`git diff --name-only origin/main...HEAD`): no
  `.vitest/` screenshots, `test-results/`, coverage or images you didn't mean
  to add.

## 6. Review before the PR exists

A reviewer with fresh eyes, before anything is pushed. Run `/roadie:review`
in a fresh subagent: one pass covers both reviews below and test quality, and
commits its fixes:

1. **Design and conventions review.** Does the change meet its spec, follow
   section 3, keep public APIs consistent, and document behaviour changes in
   the changeset?
2. **Line-by-line bug hunt.** An adversarial pass like a code-review bot,
   through the classes listed in
   [`/roadie:review`](../../skills/review/SKILL.md). Every finding needs a
   concrete failing input.

Fix Critical and Important findings test-first. If a fix is significant (new
logic, state or API, not a one-liner), review the fix commits again. Open
the PR only when the review is clean.

## 7. Open the PR and see it through

`/roadie:shepherd` carries a draft PR through this section and section 8.

- **The body is the record.** Fill in `.github/pull_request_template.md`:
  why, what changes, evidence that it works, merge danger, decisions a reader
  might question, what's out of scope (with Jira keys), and the checks run.
  `/roadie:pr` writes it. Keep it short and true when merged; the squash
  commit carries it into `git log`.
- **The repo is public.** Anyone can read PRs, comments, commits, docs, and
  screenshots. Never put Tailscale hostnames or tailnet names, LAN or private
  IPs, local paths (`/Users/…`), secrets or access tokens, internal-only Oztix
  data, or real customer, venue, or person names in any of them
  ([`EXAMPLE_DATA.md`](EXAMPLE_DATA.md) applies). Preview links go to the
  maintainer only in session messages.
- **Say "the maintainer", never a person's name**, in PR bodies, commit
  messages, changesets, and code comments. Jira and Confluence are internal,
  so names are fine there. Leave merged history alone.
- **Evidence renders inline on GitHub**, because the maintainer reviews on a
  phone. Take viewport-only screenshots, with no browser chrome, address bar,
  or local URL. Once the PR exists, `pnpm screenshots <pr> <images…>`
  uploads them to `pr-<pr>/` on the repo's `screenshots` branch through the
  GitHub API and prints the markdown to paste under Evidence. It makes no
  local commit, so no hook runs and `--no-verify` never comes up; a retake
  under the same file name replaces the image in the PR. In a checkout with
  several remotes and no `gh repo set-default`, add `--repo owner/name`.
  Never link local files, gists, or artifacts, and never push your own
  screenshots branch.
  For baselines CI renders, link the run and embed a few representative
  images.
- **Open it as a draft** (`gh pr create --draft`). CI on a draft runs only
  the `check` job: lint, typecheck, formatting, the docs content and PR
  size checks, and the affected unit tests. No build or browser tests.
- **Mark it ready once local checks pass**: `pnpm test:gated` on the touched
  packages, lint, typecheck, and the docs build if docs changed, with the
  local review clean and any demo approved. `gh pr ready` runs the full CI
  once.
- **Move the Jira ticket with its PRs.** **In Progress** when its first PR
  opens as a draft. **Review** when its last PR is marked ready or waits on
  the maintainer's review. **Done** when that PR merges, with a comment
  linking the PR. Back to **In Progress** if a review sends it back for real
  rework. A ticket with more PRs to come stays In Progress.
- **Agents never request Copilot**: no reviewer request, no `@copilot`
  mention, and no re-review. Our own review replaces it
  ([decision 0002](../decisions/0002-copilot-last-resort.md)). For a
  security-sensitive change (secrets, auth, workflow permissions, or tokens)
  or a high-risk one-way door, Merge danger may say "Copilot review
  recommended" with one line on why, and the maintainer decides. A
  personal auto-review setting may still post a Copilot review; triage its
  threads like any other, but never wait for one.
- **Add the `full-browsers` label** before `gh pr ready` for CSS, layout,
  or anything iOS-sensitive, and to a Dependabot PR that bumps a rendering
  dependency, so the PR also runs WebKit and Firefox. CI reads
  the label when it runs, so a label added later takes effect on the next
  push or `gh run rerun <id>` (not `--failed`).
- **Push once per round of fixes**, not per commit. Every push reruns CI.
- **If CI fails after ready**, fix it. A significant fix (new logic, state
  or API) gets a fresh review of the fix commits (section 6).
- **One-way doors** always get the maintainer's review: removing or renaming
  a public export, prop, intent, or subpath; changing a token's value or
  meaning; the shared CSS cascade, layers, or base styles; and release
  contents. `.prose` output is a two-way door, since a revert restores it,
  unless the change edits the cascade, layers, or base styles, or removes or
  renames a class, attribute, or variable apps write, such as `.not-prose`,
  `data-not-prose`, or `--prose-measure`. Merge danger opens with the door.
  A one-way door names the item it hits; anything else is a two-way door,
  which says why a revert undoes it.
- A Copilot review the maintainer requests reads
  `.github/copilot-instructions.md`; update that file when a convention or a
  deliberate decision changes, and keep it under 4,000 characters (Copilot
  reads no further).
- A review is clean when it shows "Open findings: None"
  **and** its body lists no "Previously missed" items. Fixes listed under
  "Fixed" don't count against it.
- For each finding: fix it test-first and reply naming the commit and test,
  or reply with why it stands. Resolve every thread.
- **A bot or reviewer finding is a gap in the local review.** Fix the real
  ones yourself; `/roadie:retro` turns repeats into review classes.
- **Triage instead of looping.** Critical and Important findings are always
  fixed, however rare the case. A Minor one is fixed in this PR when it's in
  code the PR changes; one in code the PR doesn't touch becomes a Jira
  follow-up (section 9).
- **Flaky tests**: a known flake may be re-run once. A flake seen on two
  unrelated PRs gets fixed at its root in its own PR. Until then it can go on
  the quarantine list in `vitest.browsers.config.ts`, with its ticket. CI
  retries browser tests twice and flags passes on a retry.
- If `main` moves under you, update the branch and wait for CI again,
  especially after changes to shared CSS or the lockfile.
- **A red `main`** may already have a fix. Search open PRs and recent `main`
  commits for the failing test (`gh pr list --search "<test name>"`) and build
  on that fix, not a second one.
- **Stacked PRs** merge `main` in after their base squash-merges, never
  rebase, taking `--ours` for each file where `main` equals the base's final
  head
  ([how](../solutions/best-practices/stacked-prs-after-squash-merge.md)).

## 8. Merge

An agent merges a two-way-door PR itself (squash, delete the branch) once all
of these hold. Squashing copies the body into the commit message, so read that
message for private details (section 7) just before merging, and edit it if a
privacy fix landed after the PR opened. A one-way door (section 7) waits for
the maintainer.

- CI is green on the full run that `gh pr ready` started: wait for every job
  to finish, not just `check`. A green draft run covers only `check`.
  `gh pr merge --auto` doesn't wait for that run: with no required check
  pending, it merges at once.
- The file list is clean.
- The local review is clean, and every review thread is triaged and
  resolved.
- Behaviour changes for consumers are named in the changeset.

Never merge the Version Packages PR. The maintainer merges releases by hand.
It shows `CI result`, mirrored from main's CI, and needs no admin bypass
([why](../solutions/best-practices/release-pr-mirrors-main-ci.md)).

## 9. Nothing deferred is dropped

A Minor finding in code the PR changes, meaning any file in its diff, is fixed
in that PR, not filed. Every Minor finding in a file the PR doesn't touch
becomes a Jira work item in the
**INNO** project with the **Roadie** component and the `follow-up` label,
holding the file and line, the finding, and a link to the PR thread it came
from. Add to the open `Roadie follow-ups: <area>` item before creating one,
listing findings as plain bullets (Jira shows `- [ ]` literally). Reply on the
PR thread with the Jira link before resolving it. When a later PR touches the
same code, it fixes the item there and closes it. The rest are batched by
area into follow-up PRs, or closed with a written reason.

## 10. What agents may change

- **Shared config.** CI workflows, git hooks, and `.claude/settings.json`
  change through normal PRs when a roadmap ticket needs it. Creating, changing,
  or deleting a ruleset, or changing branch protection, needs the maintainer.
- **Skills.** A skill ships v1 once it passes the trial in its ticket's "done
  when", then improves through retros. Skill PRs follow the normal merge rule.
- **Other repos.** Agents may move the prototype repo onto the Roadie plugin.
  Other repos wait until the plugin is released.
- **User settings.** For a change to someone's user-level Claude settings,
  propose the exact change and wait for their OK.
- **Sessions.** Run agents as local sessions only, never as cloud sessions
  billed on API tokens.
- **Parallel sessions.** Each session has a branch prefix and a dev server
  port range, and never touches another session's branches or worktrees: phase
  0 uses `p0/` and ports 3100 to 3199, phase 1 `p1/` and 3200 to 3299, and docs
  typeset `ts/` and 3300 to 3399. Rebase on `origin/main` before marking a PR
  ready.
