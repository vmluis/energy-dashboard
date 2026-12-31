# Development log

Dated notes on what changed, why, and what comes next. Newest entries at the
bottom; history is appended, not rewritten.

## 2026-12-10 — Bootstrap and import foundation

The repository started with the docs, the licence and a CI job that only checked
the docs. The first real slice followed the same day: read meter readings,
validate them, and price the period.

- CSV import accepts ISO 8601 timestamps and kWh, comma or semicolon separated,
  with comma decimals in semicolon files. Errors name the failing line and the
  reason, because a silently repaired export is worse than a rejected one.
- Summary covers consumption, energy cost, standing charge, average day and
  days covered. A monthly table repeats the calculation in calendar groups and
  doubles as the accessible baseline for the charts that come later.
- Empty, loading, error and loaded are separate states. Focus moves to the
  result or the alert after an import, and back to the file input after
  clearing.
- A deterministic sample year (winter-heavy, weekend bump, January cold snap)
  makes the dashboard explorable without handing over a real file.

Decisions:

- Fixed tariff for this slice (0.2486 €/kWh, 0.328 €/day). The editor belongs
  with the comparison view, where changing it affects two periods at once and
  the interaction is worth designing properly.
- No charting dependency yet. The monthly table is the accessible baseline; the
  choice of chart layer waits for the daily view and will be recorded in an ADR.
- The parser rejects out-of-order rows. Sorting silently would hide a broken
  export, and the fix on the user's side is trivial.

Next: daily view with a chart, keyboard-operable range controls and a table
fallback, then period comparison and the editable tariff.

## 2026-12-10 — Review follow-up

A review of the merged slice found three defects worth fixing before the daily
view builds on them.

- A timestamp without an offset was parsed in the host timezone, so a reading
  near midnight could land in a different month on a different machine.
  Wall-clock timestamps are now read as UTC, which keeps the stamped date and
  the bucket aligned; the README says so.
- Duplicate timestamps were accepted and double counted. The parser now rejects
  them with the failing line.
- Cost and day-key logic lived in two places. Summary and monthly table both go
  through `costOf` and `utcDayKey`, so a tariff change cannot make the footer
  disagree with the rows.

The review also found parser gaps: cells beyond the header were silently
dropped, so a comma-decimal file read as 9 instead of 9.4, and an unclosed
quote was accepted. Both are line-numbered errors now. Long file names could
push the 360px layout sideways, so they wrap, and the tariff note keeps four
decimals so the stated rates reproduce the total.

Still open: the standing charge counts days with readings, not elapsed days, so
a sparse export undercharges the fixed term. Fixing it means deciding whether
months without readings appear in the table with their standing charge; that
lands with the daily view, which makes gaps visible.

Deferred on purpose: splitting `App.tsx` before the daily view exists (the next
slice will show where the boundary belongs), scoping the table CSS to a
data-table class (comes with the comparison table), and automated axe or bundle
budgets (both add dependencies and a lockfile update; queued with the chart).
App tests now assert focus movement after a successful import, after an error
and after clearing the dataset.

## 2026-12-11 — Daily view and the standing charge decision

The daily view arrived with the two decisions it was blocking: how the fixed
term is charged and where `App.tsx` splits.

- The daily series groups readings by UTC day, with gaps kept as gaps. The view
  offers the last 7, 30 or 90 days and the full range; the range is a native
  radio group, so arrow keys switch it, and a polite live region summarises the
  window after each change.
- The chart is drawn with the layout engine: one column per calendar day, the
  peak in accent, and dashed gridlines at a rounded step. A day without a
  reading keeps its slot and stays empty, so a gap never reads as zero
  consumption. See `docs/adr/0001-chart-layer.md` for why there is no charting
  dependency.
- The exact values sit in a daily table inside a disclosure, with the window
  total. The chart itself is a single `role="img"` with a generated label, so it
  is one announcement instead of 365 focus stops.
- `App.tsx` keeps the import state machine. Results, the daily view and the
  chart are separate components; that boundary is now obvious, which is why it
  waited until the second view existed.

Standing charge: the fixed term now covers every calendar day between the
first and the last reading, inclusive, instead of only the days with a reading.
Sparse exports were undercharged, and the daily view is exactly where those
gaps became visible. Months without readings appear in the monthly table with
no consumption and their days of standing charge; the table note says so. The
summary stat is now "Days with readings", and the average still divides by days
with readings so a gap does not flatter it.

Verified locally: `pnpm typecheck` clean, 36 tests passing, `pnpm build` clean
at 74.23 kB gzipped JS, and a headless browser pass at 1280 and 360 px with no
page-level horizontal scrolling and no console errors. In that pass, arrow keys
moved the range from 7 to 90 days, the chart label followed and the table grew
to 90 rows.

Still open: an axe gate and a bundle budget in CI (both need a dependency or a
lockfile change), a screen-reader pass over the chart label and the live
region, and the comparison view. Next: period comparison with the editable
tariff, which is the interaction the fixed constant has been waiting for.

Follow-up, same day: the x-axis labels every slot from its date instead of from
the reading on that day, so a sparse dataset keeps the ticks that land on empty
days. The chart label also states how many days have readings, which the range
alone cannot tell when the dataset is shorter than the window. A test builds a
five-day window from two readings to cover the edge case.

## 2026-12-13 — Maintenance: an automated accessibility audit

Sunday maintenance. The axe gate was the item in the debt list that needed a
dependency, so it went ahead of the bundle budget.

- `axe-core` is now a dev dependency and `src/a11y.test.tsx` audits three
  states: the import screen, the dashboard with the sample year and the alert
  left by a rejected file. It runs inside `pnpm test:run`, so CI enforces it
  without a new job or workflow step.
- The default rule set is narrowed to the WCAG 2.2 A/AA tags. Colour contrast is
  disabled because jsdom does not lay anything out and axe cannot solve it; that
  check stays in the manual browser pass.
- The current tree has no violations. To make sure the gate is not decorative I
  confirmed axe flags a form input without a label, then removed the fixture.

Verified: `pnpm typecheck` clean, 40 tests passing (37 existing, 3 new),
`pnpm build` clean at 74.34 kB gzipped JS.

Next: the bundle budget for the same test run, then the comparison view with the
editable tariff.

## 2026-12-14 — Period comparison and an editable tariff

Period comparison landed with the editable tariff it was waiting for: the fixed
constant in `App.tsx` is now state, and every view prices from the same model.

- The tariff editor sits under the summary with the energy rate and the daily
  standing charge. `Apply tariff` validates both values (zero or more) and
  re-prices the summary, the daily view, the comparison and the monthly table;
  `Restore default` brings back 0.2486 €/kWh and 0.328 €/day. An invalid draft
  keeps the current tariff and announces the field error.
- The comparison section takes two inclusive date ranges, defaulting to the
  latest 30 days and the 30 days before them (evenly split for shorter ranges).
  Periods are clipped to the readings' coverage; periods that do not overlap
  are rejected with a message and the last valid comparison stays on screen.
- The table shows consumption, average per reading day, energy cost, standing
  charge, total cost, days covered and days with readings, with absolute and
  percentage changes. A day inside coverage without readings shows "No
  readings" instead of zero consumption, and still carries the standing charge.
- `costBreakdown` is the single place that adds energy and standing charge;
  `summarise` and `periodSummary` both use it, and `costOf` wraps it for the
  monthly and daily totals.

Verified: `pnpm typecheck` clean, 58 tests passing (40 existing, 18 new across
the energy, tariff, formatting and UI tests, including the axe audit with the
new sections), `pnpm build` clean at 76.92 kB gzipped JS. Headless Chrome at
1280 and 360 px: no horizontal overflow, no runtime exceptions, and changing
the tariff through the form updated both the summary cost and the comparison
table.

Next: anomaly notes, the bundle-budget gate, and the remaining polish before
tagging the MVP.

## 2026-12-15 — Daily standing charge on elapsed days

The daily view now uses the same elapsed-day cost model as the summary, the
monthly table and the period comparison.

- `dailyTotals` fills every calendar day between the first and the last reading.
  Days without readings have no consumption and carry the standing charge only,
  so summing a window matches the cost of that window in the summary.
- The daily table lists the gap days with "No readings" in the consumption
  column, and the chart keeps drawing an empty slot for them instead of a bar.
  The summary and chart label state how many of the covered days have readings.
- `lastDays` now returns the last N calendar days of the filled series, as its
  documentation already promised; the range control therefore covers the
  selected window even when its edges have no readings.

Verified: `pnpm typecheck` clean, tests passing including the sparse-window
case (2 of 5 days with readings, total cost equal to the summary), `pnpm build`
clean.

Next: anomaly notes for the daily view.

## 2026-12-15 — Anomaly notes

The daily view now points out days that left the household's usual pattern.

- `anomalyNotes` compares each day with readings against the median of the days
  with readings in the same UTC calendar month, taken from the whole dataset.
  That monthly baseline keeps winter and summer swings from reading as
  anomalies. A day is flagged when it is at least a third above or below its
  month's median; gap days are ignored and a month with a zero median cannot
  produce a relative deviation.
- The notes sit between the chart and the daily table, inside the daily section.
  They state the rule in plain text, give a count for the selected range and
  list each unusual day with its consumption, the percentage away from the
  baseline and the baseline itself. The list follows the 7/30/90-day/full range
  control.
- `formatPercent` formats the unsigned deviation; the signed formatter stays
  for period changes.
- Tests cover the median and threshold, gap days, zero-median months, the
  monthly baseline, the rendered list text and range filtering. The axe audit
  still passes with the new section included.

Verified: `pnpm typecheck` clean, 64 tests passing (60 existing, 4 new), `pnpm
build` clean at 77.53 kB gzipped JS. Headless Chrome at 1280 and 360 px: no
page-level horizontal overflow, no runtime errors; the default 30-day window
shows no notes for the sample year, and the full range lists 14 unusual days
(the January cold snap and the July holiday days, among others), with the chart
and table showing all 365 days.

Next: the bundle-budget gate and the remaining MVP polish before tagging.

## 2026-12-16 — Bundle budget

The test run now guards the production bundle, so a new dependency or feature
cannot grow the payload unnoticed.

- `src/bundle-budget.test.ts` builds the app into a temporary directory through
  Vite's programmatic build and sums every emitted `.js` and `.css` asset after
  gzip. It fails with the current size when JavaScript passes 80 kB or CSS
  passes 5 kB.
- The test sets `NODE_ENV=production` around the build because Vitest starts
  with `NODE_ENV=test`, which pulls React's development build and measures
  about 138.6 kB instead of the shipped bundle.
- No dependency was added: Node's `zlib` covers the measurement, so the
  lockfile and the CI workflow stay unchanged and `pnpm test:run` carries the
  gate.

Verified: `pnpm typecheck` clean, 67 tests passing (64 existing, 3 new), `pnpm
build` clean. The gate measures 76.70 kB gzipped JS and 3.53 kB CSS against the
80 kB and 5 kB budgets; lowering the JavaScript limit temporarily made the test
fail as expected.

An independent review found no blocking issues. I took two follow-ups: count
`.mjs`/`.cjs` files as scripts too, and spell out the budget in decimal bytes in
the README. The gate uses Node's default gzip level, so it does not flatter the
size with maximum compression. The Pages `base` value was left alone because it
only changes the `BASE_URL` string in the bundle.

Next: the remaining MVP polish (empty and error states, README and architecture
pass) and the MVP tag.

## 2026-12-17 — MVP polish: import guards and update feedback

The remaining empty, loading and error states got a pass, along with the update
feedback and the input limits an independent review found missing.

- Imports are capped at 5 MB before the file is read, and a pending import can
  be cancelled; cancelling returns focus to the file picker and a read that
  finishes later cannot load the file. The CSV parser rejects ranges longer than
  ten years and readings above 1,000,000 kWh with a clear error, so a typo cannot
  allocate millions of daily rows or non-finite chart ticks.
- The tariff editor and the period comparison announce applied changes in a
  polite status region. Editing a period with a visible error now revalidates
  the draft, so fixed fields lose `aria-invalid` immediately instead of waiting
  for the next submit.
- The daily live summary includes the selected range label, so switching range
  on a short dataset still changes the announcement. Single readings and days
  are singularised in the results and daily summary.
- The bundle budget still passes at 78.04 kB gzipped JavaScript and 3.58 kB
  gzipped CSS.

Verified: `pnpm typecheck` clean, 72 tests passing (67 existing, 5 new across
CSV parsing, the import state machine and period validation), `pnpm build`
clean.

## 2026-12-17 — MVP documentation pass and tag

The README now states the MVP status and the import limits, and
`docs/architecture.md` records the module map, state ownership, data flow, cost
model, accessibility approach, quality gates and accepted limits in one place.
The architecture pass confirmed the boundaries already in the code: `lib/`
holds pure parsing, calculation, tariff and formatting modules, `App` owns the
dataset and import state, and the views own only their interaction state.

With the test run green, the MVP is tagged `v1.0.0`. Next: start the
`accessible-ui` extraction with the formatting module, keeping the dashboard as
the first consumer.

## 2026-12-18 — Formatting helpers come from accessible-ui

The local `src/lib/format.ts` copy is gone. The dashboard now imports the
`Intl` formatting helpers from
[accessible-ui](https://github.com/vmluis/accessible-ui), pinned to tag
`v0.1.0` (`github:vmluis/accessible-ui#v0.1.0`). The lockfile records the tag's
commit and CI installs it from GitHub, so there is no copy of the module left
to drift.

The format tests moved with the module to the library. The dashboard suite
keeps the assertions that go through the UI and energy calculations, and the
axe audit and bundle budget run against the package-backed build. The module
map and README name the package and the tag.

Verified with the pinned dependency before publishing: `pnpm typecheck` clean,
66 tests passing (72 before the move, minus the 6 format tests that went with
the module), `pnpm build` clean at 78.04 kB gzipped JS and 3.58 kB gzipped CSS.
The bundle budget gate still passes.

Next: the browser pass over the import cancel and validation feedback, then
consider moving the chart shell once a second consumer needs it.

## 2026-12-20 — Dashboard dev dependencies refreshed

Sunday maintenance. `pnpm outdated` found five stale dev dependencies in
`energy-dashboard`, all old enough to pass pnpm 12's release-age policy:
`@testing-library/user-event` 14.6.14 → 14.6.15, `@types/react` 19.3.3 →
19.3.4, `jsdom` 31.0.1 → 31.3.0, `typescript` 7.0.2 → 7.1.2 and `vite` 8.4.2
→ 8.4.4. `pnpm update --latest` refreshed the manifest and re-resolved the
lockfile; the newer Vite, Rolldown and jsdom releases brought their own
transitive updates. `accessible-ui` was already current and is unchanged.

Verified from a clean copy with `pnpm install --frozen-lockfile`: typecheck
clean, 66 tests passing (including the axe audit and the bundle-budget gate),
`pnpm build` clean at 77.66 kB gzipped JS and 3.58 kB gzipped CSS. `pnpm audit
--audit-level high` reports no known vulnerabilities and `pnpm outdated` is
clean in both repositories. Headless Chrome rendered the production
`?sample=1` demo with its sample-year results.

Next: the manual screen-reader pass is still pending. No application code or
behaviour changed here.

## 2026-12-23 — Lint gate with oxlint

CI now runs a lint check before type-checking. typescript-eslint 8.77 does not
support the repository's TypeScript 7.1 yet (its parser peer stops below 6.1),
so the gate uses oxlint 1.99.0 instead. It parses TypeScript and TSX directly,
and the version is pinned in `package.json` and the lockfile.

- `.oxlintrc.json` enables the correctness and suspicious categories as errors
  with the TypeScript, unicorn, oxc, React, jsx-a11y, Vitest and import plugins.
  The react-in-jsx-scope rule is off for the automatic JSX runtime. The CSS
  side-effect imports, ARIA roles and tabbable scrollable regions are deliberate
  accessibility choices. `unicorn/no-array-sort` asks for `toSorted`, which the
  ES2022 target lacks, and the two Vitest rules do not recognise the custom
  `expect` message or the axe helper. The function-scoping suggestion for the
  slow-file resolver in a test was also left off.
- Lint found one real state issue: `App.tsx` cleared the returning-to-import
  flag with `setState` inside its focus effect, causing an extra render. The
  flag is now a ref cleared after focus returns, so the effect only synchronises
  focus with the DOM.

Verified with a frozen lockfile: `pnpm lint` clean (20 files, 223 rules),
`pnpm typecheck` clean, 66 tests passing and `pnpm build` clean at 77.67 kB
gzipped JS and 3.58 kB gzipped CSS. A temporary `debugger` statement made lint
fail. Headless Chrome against the production build confirmed arrow keys move
the daily range from 30 to 90 days and update the summary and chart label;
clearing and cancelling a pending import both return focus to the file picker,
a late read resolution is ignored, and there are no console or runtime errors.

Next: keep the manual screen-reader pass on the list, then decide whether a
formatting check is worth adding now that lint is covered.

## 2026-12-24 — Dependency refresh and form-border contrast

Refreshed the two dev dependencies flagged in the previous session with
`pnpm update --latest`: `vite` 8.4.4 → 8.4.5 and `@vitejs/plugin-react` 6.3.1 →
6.4.0. The lockfile also moved transitive `lru-cache` 11.6.3 → 11.6.6,
`magic-string` 1.5.1 → 1.5.3, `tinybench` 6.2.5 → 6.2.6, `tinyexec` 1.5.1 →
1.6.0 and `tldts`/`tldts-core` 7.6.9 → 7.6.10. `pnpm outdated` is clear in both
repositories.

Raised the border of the tariff and period inputs from `--line-strong` to
`--muted`. The old outline measured 1.97:1 against the paper input fill and
2.17:1 against the tariff surface, below the 3:1 WCAG 2.2 non-text contrast
requirement (1.4.11). The new border measures 5.04:1 on paper and 5.55:1 on
surface; the invalid-state accent border and the focus outlines also exceed
3:1. Added `src/contrast.test.ts`, which reads the real token and input rule
and fails if the border token changes or either ratio drops below 3:1.

Verified with frozen lockfiles: dashboard lint clean (21 files, 223 rules),
typecheck clean, 67 tests passing (66 existing plus the contrast regression),
build clean at 77.67 kB gzipped JS and 3.58 kB gzipped CSS, with the bundle
budget gate passing. `accessible-ui` is unchanged and still passes lint (3
files, 154 rules), typecheck, 6 tests and build. `pnpm audit --audit-level high`
reports no known vulnerabilities in either repository. Headless Chrome 159
against the production `?sample=1` build confirmed the computed border on all
six inputs; axe WCAG 2.0–2.2 A/AA passed 29 rules with no violations; there was
no horizontal overflow at 1280 or 360 px and no runtime exception.

Next: the manual screen-reader pass is still pending and browser automation does
not replace it. Review also found that `PeriodComparison` accepts a Previous
range later than Current despite its "oldest first" copy; that tariff input
accepts more than the four displayed decimals and large enough to make costs
infinite; that the Pages workflow deploys without waiting for CI; and that CSV
kWh values accept radix-prefixed literals such as `0x10`. None of those is
addressed here.

## 2026-12-25 — Validation boundaries for periods, tariff and CSV

The comparison now enforces the order its copy promised: the previous window
must end before the current window starts. A reversed or overlapping pair is
rejected with an alert, `previousEnd` and `currentStart` are marked invalid,
and the last valid table stays on screen. Editing a field after the error
revalidates the draft and clears the alert once the pair is ordered again. The
lead text states the rule, and README and architecture record it.

Tariff rates are now decimal input limited to four fractional digits and the
range 0–10 per unit (kWh or day), with matching `max` attributes on the number
inputs. Validation rejects a fifth decimal, exponent notation and values above
the bound instead of silently rounding or accepting a rate that could turn
costs into `€∞`. With at most four decimals, the rate shown in the note is the
rate used in calculations.

The CSV kWh parser now checks a decimal/scientific grammar before converting.
Decimal forms such as `9.4`, `.5`, `5.` and `1e3` still parse, while the
JavaScript radix literals `0x10`, `0b10` and `0o10` are rejected as
non-numeric with their line number. A nonzero value that underflows to zero is
rejected as too small to represent instead of being stored as a reading of 0.

Added unit cases for tariff bounds and precision, CSV grammars, and UI tests
for reversed and overlapping comparison ranges plus invalid tariff drafts. The
decimal limit in the tariff pattern is built from `MAX_TARIFF_DECIMALS` so the
validation and the error message cannot drift. Verified locally: `pnpm lint`
clean (21 files, 223 rules), `pnpm typecheck` clean, 73 tests passing (67
existing plus six new: two tariff, two CSV, two UI), `pnpm build` clean at 77.85
kB gzipped JS and 3.58 kB gzipped CSS, with the bundle-budget and axe audits
passing. `accessible-ui` is unchanged.

## 2026-12-27 — Pages waits for CI verification

The demo now has to pass the same checks as any other change. `ci.yml` also
accepts `workflow_call`, and `pages.yml` calls it as a `verify` job. `build`
needs that job and `deploy` already needs `build`, so a failing lint, type
check, test (including axe and the bundle budget) or production build stops
the workflow before an artifact or deployment exists. The gate applies to
pushes to `main` and to manual dispatches. The check list lives once, in the
CI workflow, instead of being copied into Pages.

Verified locally before publishing: actionlint 1.7.12 accepts both workflow
files. The dashboard passes `pnpm install --frozen-lockfile`, `pnpm lint` (21
files, 223 rules), `pnpm typecheck`, `pnpm test:run` (73 tests across 8 files)
and `VITE_BASE=/energy-dashboard/ pnpm build`, at 77.85 kB gzipped JS and
3.58 kB gzipped CSS. `pnpm audit --audit-level high` reports no known
vulnerabilities. `accessible-ui` is unchanged at `d572cc9` and still passes
lint (3 files, 154 rules), typecheck, 6 tests, build and the same audit. No
application source changed.

Also restored two historical transcription slips in this log: the missing
"axe" in the 2026-12-18 entry and the stray leading space before "the energy"
in the 2026-12-14 entry. Next: the manual screen-reader pass is still pending,
and `pnpm outdated` flags dashboard `vite` 8.4.5 → 8.4.6; the library is
current.

## 2026-12-28 — Vite patch refresh and pnpm version pinned

`pnpm update --latest vite` refreshed the one stale direct dependency:
`vite` `^8.4.5` → `^8.4.6`. The re-resolved lockfile moved transitive
`rolldown` 1.5.1 → 1.6.0 and `@oxc-project/types` 0.163.0 → 0.164.0. No
application source changed, and `pnpm outdated` is now clear.

`package.json` now declares `"packageManager": "pnpm@12.11.2"`, the version
previously repeated in the workflow files and documented in the README. The
`pnpm/action-setup` steps in `ci.yml` and `pages.yml` now omit `version` and
read the manifest, so there is one place to update. pnpm recorded itself under
`packageManagerDependencies` in the lockfile, with its optional platform
binaries; no application dependency was added.

Before deciding on formatting, Prettier 3.10.3 was run from a temporary install
with `--no-semi --single-quote` to match the existing style. The library sources
pass, but 20 dashboard files would change; adding a formatter gate would mean a
broad rewrite unrelated to this maintenance, so no dependency or check was
added.

Verified from the frozen lockfile on the final tree: `pnpm lint` clean (21
files, 223 rules), `pnpm typecheck` clean, 73 tests passing across 8 files
(including axe, contrast and the bundle budget) and the production build with
`VITE_BASE=/energy-dashboard/` clean under Vite 8.4.6 at 78.04 kB gzipped JS
and 3.58 kB gzipped CSS. `pnpm audit --audit-level high` reports no known
vulnerabilities. actionlint 1.7.12 accepts both workflows, and a fresh copy
installed from the frozen lockfile passed every gate. Headless Chrome 159
rendered the local production `?sample=1` demo with 365 readings, 3,969.6 kWh
and €1,106.56 estimated cost.

Next: the manual screen-reader pass is still pending; the formatting check is
not worth adding while the dashboard would need a repository-wide reformat.

## 2026-12-31 — CSV reports for monthly and daily results

The dashboard can now export the tables it computes. `Download monthly CSV` in
the monthly section writes `energy-monthly.csv` with one row per elapsed
calendar month and a dataset `TOTAL`; `Download daily CSV` beside the daily
disclosure writes `energy-daily.csv` with one row per day in the selected
7/30/90-day or full-range window and a window `TOTAL`. Every row carries
consumption, energy cost, standing charge and total cost. Monthly rows also
include days and days with readings; daily rows include the number of readings.
A month or day without readings keeps zero consumption and its standing charge,
and its zero count distinguishes it from a measured zero.

Costs are plain euro decimals at calculation precision, normalised to fourteen
significant digits, rather than currency-rounded strings. That choice came from
reconciling real downloads: the first version wrote cents per row, so 30 days
of a €0.328 standing charge became 30 × €0.33 = €9.90 while the total stayed
€9.84. Keeping calculation precision makes every numeric column reconcile with
the exported total and still removes binary floating-point tails such as
`3969.599999999998`. The trade-off is that a spreadsheet can display more
decimals than the dashboard's currency and kWh formatters.

`src/lib/report.ts` contains the pure CSV formatters and filename constants;
`src/lib/download.ts` creates the Blob and a temporary download link, clicks it
and revokes the object URL. Both exports are generated on click from the
current derived rows, so a tariff change re-prices the next download and the
daily file follows the selected range. No dependency, manifest or lockfile
changed. The daily download sits at the top right of its disclosure on desktop
and mobile; the summary reserves space for it so opening a 365-row table never
pushes the action away or overlaps its label.

Verified on the final tree:

- `pnpm install --frozen-lockfile` confirmed the lockfile against the
  supply-chain policy; `pnpm lint` is clean (25 files, 223 rules), `pnpm
  typecheck` is clean and `pnpm test:run` passes 82 tests across 10 files (nine
  new: six formatter cases, one download lifecycle, two UI integration cases),
  including axe and the bundle budget.
- Production build with `VITE_BASE=/energy-dashboard/` passes. Vite reports
  78.53 kB gzipped JavaScript and 3.63 kB gzipped CSS; Node's default gzip sums
  the emitted assets to 77,704 bytes of JavaScript and 3,615 bytes of CSS,
  inside the 80,000 and 5,000 byte budgets. `pnpm audit --audit-level high`
  reports no known vulnerabilities.
- Headless Chrome 159 against that production build, served under its Pages
  base, downloaded both files through real mouse clicks. The default monthly
  report has 12 month rows plus `TOTAL` totalling 3,969.6 kWh, €986.84256 energy,
  €119.72 standing and €1,106.56256 overall; the default daily report has 30
  day rows plus its total. After applying 0.25 €/kWh and 1 €/day in the form,
  the dashboard showed €1,357.40 and fresh downloads repriced to €992.40 energy,
  €365 standing and €1,357.40 overall. Selecting the full daily range produced
  365 day rows plus `TOTAL`. All four downloaded files used CRLF, every row had
  the expected column count and every numeric column summed to its total row
  (largest floating-point difference about 2.3e-12).
- Axe with the WCAG 2.0–2.2 A/AA tags, colour contrast included, found zero
  violations on the final desktop and mobile layouts. At 360 px the daily
  button stayed visible and separate from the summary with the disclosure both
  closed and open; at 320 px it did not overlap or cause horizontal overflow.
  There were no console or runtime errors. `accessible-ui` was unchanged at
  `89a865b`.

Next: the manual real-screen-reader pass is still pending; automated axe and
layout checks do not replace it. The CSV exports are reports, not a format the
importer accepts back.
