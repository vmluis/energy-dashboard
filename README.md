# energy-dashboard

Household electricity data is easy to collect and hard to read. Bills arrive
monthly, meters record hourly, and the questions that matter sit in between:
what did last month cost, which days moved the total, and what happened on the
afternoon consumption doubled.

This is a client-side dashboard for that data. Import a CSV of meter readings
and it validates the file line by line, summarises consumption and estimated
cost by month, and breaks the same data down day by day with a chart and a
table. Two periods can be compared side by side, the tariff is editable, and
the monthly summary or selected daily window can be downloaded as a CSV report.

[Live demo](https://vmluis.github.io/energy-dashboard/?sample=1) ·
[Sample CSV](https://vmluis.github.io/energy-dashboard/sample-year-2025.csv) ·
[ADR 0001](docs/adr/0001-chart-layer.md) ·
[Tests](https://github.com/vmluis/energy-dashboard/actions/workflows/ci.yml)

![The dashboard after importing a sample year: totals, the daily chart and the monthly table](docs/screenshot-dashboard.png)

## Status

MVP (`v1.0.0`). Import, validation, the monthly summary, the daily view, period
comparison, the editable tariff, anomaly notes, CSV reports, the accessibility
audit and the bundle budget are in place. The [development log](DEVELOPMENT_LOG.md)
records decisions and what comes after, [ADR 0001](docs/adr/0001-chart-layer.md)
explains why the chart is drawn by hand instead of pulling in a charting
library, and [docs/architecture.md](docs/architecture.md) maps the modules and
the data flow.

## What it does today

- Imports a CSV of meter readings and validates it line by line, reporting the
  failing row instead of discarding the file.
- Summarises consumption, estimated cost (energy plus standing charge), average
  day and days with readings.
- Breaks the same numbers down by calendar month, including months without
  readings, because the standing charge covers every day in the range.
- Shows a daily view with a chart, a 7/30/90-day range control and the full
  range, plus the exact daily values in a table. Days without readings keep
  their slot in the chart and table and carry the standing charge only.
- Notes unusual days in the daily view against the median of days with readings
  in the same calendar month, stating how far each one sits above or below that
  baseline.
- Compares two date ranges side by side: consumption, average per reading day,
  energy cost, standing charge, total cost and days, with absolute and
  percentage changes. The default is the latest 30 days against the 30 before
  them. The previous range must end before the current one starts; an invalid
  edit keeps the last valid comparison and marks the conflicting fields.
- Prices every view from an editable tariff (energy rate per kWh and standing
  charge per day), with a one-click restore of the default rates. Each rate is
  a decimal from 0 to 10 with up to four decimal places, so the displayed rate
  is the one used in calculations; drafts outside those limits are rejected
  without changing the current tariff.
- Exports CSV reports in the browser: `Download monthly CSV` covers every
  calendar month with days, days with readings, consumption, energy cost,
  standing charge and total cost; `Download daily CSV` covers every day in the
  selected 7/30/90-day or full daily window with readings, consumption and the
  same cost breakdown. Both end in a `TOTAL` row. Costs are plain euro decimals
  at calculation precision rather than rounded currency strings, so the rows
  reconcile with the total. A `readings` or `days_with_readings` value of zero
  marks a gap, which still carries the standing charge.
- Caps a file at 5 MB and a dataset at ten years (3,653 days), rejects a single
  reading above 1,000,000 kWh, and lets a pending import be cancelled.
- Keeps the file in the tab: no account, no upload, no backend.

## Trying it

The demo opens with a year of sample readings already loaded (`?sample=1`), and
the app ships that same dataset as
[`public/sample-year-2025.csv`](public/sample-year-2025.csv) if you want to try
the importer yourself: **Load a sample year** loads it in one click, and
**Download the sample CSV** gives you the file to drop back in.

## Data format

Two columns, ISO 8601 timestamps and kWh. Comma or semicolon separated, with a
header naming both columns:

```csv
timestamp,kwh
2025-01-01T00:00:00Z,9.4
2025-01-02T00:00:00Z,10.1
```

Semicolon files may use a comma as the decimal separator (`2025-01-01;9,4`).
The header can also use `date`, `datetime` or `time` for the first column and
`consumption` or `energy` for the second; blank lines and lines starting with
`#` are ignored.

Readings must be ordered from oldest to newest, with one timestamp per row.
Negative values, impossible dates, repeated timestamps, rows with more cells
than the header and ambiguous formats are rejected with the failing line
instead of guessed. Timestamps without an offset are read as UTC wall-clock
values, and days and months are bucketed by that UTC date, so a dataset groups
the same way on every machine. Files are limited to 5 MB, a dataset may span up
to ten years (3,653 calendar days), and a single reading above 1,000,000 kWh is
rejected as unsupported. Consumption must use decimal or scientific notation
(`9.4`, `.5`, `1e3`); JavaScript-style radix literals such as `0x10`, `0b10` and
`0o10` are rejected as not numeric.

## Stack

TypeScript, React and Vite. No backend: the dataset is local, a static build
keeps deployment simple, and consumption data never leaves the browser. The
CSV parser is a small hand-written module with its own tests, because the
diagnostics (line numbers, specific reasons) are part of the product. The daily
chart is built from the layout engine rather than a charting dependency; the
trade-off is recorded in [ADR 0001](docs/adr/0001-chart-layer.md). The module
map, state ownership and data flow are in
[docs/architecture.md](docs/architecture.md).
The `Intl` formatting helpers come from
[accessible-ui](https://github.com/vmluis/accessible-ui), pinned to the
`v0.1.0` tag, instead of a local copy.

## Development

Requires Node 22 and pnpm 12.11.2, declared in `packageManager`.

```sh
pnpm install
pnpm dev
```

| Command | What it does |
| --- | --- |
| `pnpm dev` | Start the Vite dev server |
| `pnpm lint` | Lint source, tests and Vite config with oxlint |
| `pnpm typecheck` | Type-check without emitting |
| `pnpm test` | Run the test suite in watch mode |
| `pnpm test:run` | Run the test suite once (CI) |
| `pnpm build` | Type-check and produce a static build in `dist/` |

CI runs the lint check, the type check, the tests and the production build on
every pull request and on `main`. The Pages workflow calls that same workflow
as its verification job and only builds and deploys the demo after it succeeds,
both on a push to `main` and on a manual run. `pnpm test:run` also builds the
production bundle into a temporary directory and fails if its gzipped
JavaScript exceeds 80 kB (80,000 bytes) or its gzipped CSS exceeds 5 kB
(5,000 bytes); the budgets live in
[`src/bundle-budget.test.ts`](src/bundle-budget.test.ts).

## Accessibility

The target is WCAG 2.2 AA. The import flow is keyboard-operable, focus moves to
the result or the error after an import, and errors are announced. The daily
range is a native radio group, so arrow keys switch it, the chart exposes a
description of the window it draws, and the daily table holds the exact values
behind a disclosure. Anomaly notes are a plain list of dates, values and
baselines, so the explanation does not depend on the chart. All three data
tables are real tables with row and column headers, and their scrollable regions
are focusable. The tariff editor and the period controls are labelled forms; an
invalid draft keeps the previous values and announces the error, and a valid
change is confirmed in a polite status region. A pending import can be
cancelled and returns focus to the file picker. The two CSV export controls are
named native buttons placed beside their tables.

`pnpm test:run` also audits the import screen, the loaded dashboard and a failed
import with axe against the WCAG 2.2 A/AA rules. Colour contrast is not part of
that pass: jsdom lays nothing out, so text contrast stays a manual browser
check. The non-text contrast of form control borders against their adjacent
colours is guarded by `src/contrast.test.ts`, which reads the style tokens.

## License

AGPL-3.0, see [LICENSE](LICENSE).
