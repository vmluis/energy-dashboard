# Architecture

The dashboard is a static React application with no backend and no router. A
dataset lives in memory for the lifetime of the tab, and every view is derived
from it and the current tariff.

## Module map

- `src/App.tsx` owns the import state machine (`empty`, `loading`, `error`,
  `loaded`), the readings, the tariff and the `?sample=1` deep link. It rejects
  files over 5 MB before reading them, allows a pending import to be cancelled,
  and moves focus to the loading status, the results or the error alert.
- `src/lib/csv.ts` parses and validates the file. It returns `Reading[]` or a
  `CsvParseError` carrying the failing line. It also enforces the ten-year range
  and the per-reading consumption cap, and accepts only decimal or scientific
  consumption values rather than every string `Number` understands.
- `src/lib/energy.ts` holds the pure calculations: `summarise`,
  `monthlyTotals`, `dailyTotals`, `lastDays`, `anomalyNotes`, `periodSummary`,
  `defaultPeriods`, `costBreakdown` and the UTC day helpers. It has no React
  dependency.
- `src/lib/tariff.ts` validates the tariff draft and holds the default rates.
  Each rate is a decimal from 0 to 10 per unit with at most four decimal places;
  the same limit is the input's `max`, and the parse rejects non-decimal
  notation instead of rounding it. The `Intl` formatters live in the
  `@vmluis/accessible-ui` package, pinned to the `v0.1.0` tag; the dashboard has
  no local copy.
- `src/lib/report.ts` formats the monthly totals or a supplied daily window as
  CSV reports with consumption, energy and standing costs, total cost and a
  `TOTAL` row. Costs and quantities are plain decimals at calculation precision
  (normalised to fourteen significant digits), not rounded currency strings, so
  spreadsheet sums reconcile with the exported total. `src/lib/download.ts`
  wraps a generated text string in a Blob, clicks a temporary download link and
  revokes its object URL; no request leaves the browser.
- `src/components/Results.tsx` lays out the summary, tariff editor, daily view,
  period comparison and monthly table. `DailyView` and `DailyChart` render the
  daily section, `PeriodComparison` owns the period drafts, and `TariffEditor`
  owns the tariff draft.
- `src/data/sample.ts` generates the deterministic sample year used by the
  deep link and the "Load a sample year" button.

## Data flow

`File` → `parseReadingsCsv` → `Reading[]` in `App` state → derived views. On a
tariff change the same `Reading[]` is priced again; nothing is copied or
re-imported. `Results` passes the readings and tariff down, while each view
keeps its own interaction state (selected daily range, period draft, tariff
draft). The primary actions still live in `App`, which is why a cancelled
import cannot overwrite a newer state update: every read carries a request id.

Every cost path uses `costBreakdown` so the summary, monthly table, daily view
and comparison cannot drift apart. Energy is `kWh × rate`; standing charge is
`calendar days × daily rate`, where calendar days include gaps between the first
and last reading. Dates are bucketed by UTC day for deterministic results across
machines and time zones. The period comparison requires the previous window to
end before the current one starts, so its two columns never overlap; a draft
that breaks that contract keeps the last valid pair on screen.

CSV reports are generated on click from those same derived rows: the monthly
button uses all months and the dataset summary, while the daily button uses the
days in the selected range. Re-pricing with a new tariff therefore changes the
next download without rebuilding the readings. A missing day or month exports
zero readings and consumption plus its standing charge, which keeps it distinct
from a measured zero in a spreadsheet.

## Accessibility and quality gates

The target is WCAG 2.2 AA. The chart is one `role="img"` with a generated label
and the table is the exact-value path. Range controls are native radio inputs,
tables have captions and scoped headers, scrollable regions are focusable, and
errors are announced and associated with their fields. Update confirmations use
a polite status region. `pnpm lint` runs oxlint's correctness and suspicious
rules with the TypeScript, React, jsx-a11y, Vitest and import plugins.
`pnpm test:run` runs the axe audit against the import, loaded and failed-import
states (text colour contrast is checked manually in a browser) and builds the
production bundle into a temporary directory to enforce the 80,000-byte
JavaScript and 5,000-byte CSS gzipped budgets. Form control borders use
`--muted` so they reach 3:1 against both adjacent colours; `src/contrast.test.ts`
checks that rule and those tokens.

CI runs lint, type-checking, tests and the production build through the
reusable `ci.yml` workflow. The Pages workflow calls it as a verification job
and its build and deploy jobs cannot run unless that job succeeds. A commit
that fails any gate cannot replace the hosted demo.

## Trade-offs and limits

- No backend or persistence: a reload loses the dataset.
- No charting dependency (ADR 0001); the chart has no zoom, pan or rich
  tooltips and bars become thin at the full-year view.
- The parser and all derived totals run on the main thread. The 5 MB, ten-year
  and per-reading caps bound the work so a bad file fails with a message instead
  of hanging the tab.
- Only one dataset is loaded at a time; comparing periods means two date ranges
  inside that dataset.
- Exported CSV files are reports, not a backup format: they contain derived
  costs and a total row, and the importer still accepts only the two-column
  readings format. Their numeric cells use calculation precision rather than
  display rounding, so a spreadsheet may show more decimals than the dashboard.
- The sample year is generated in code and also shipped as a downloadable CSV,
  so the demo and the importer exercise the same format.
