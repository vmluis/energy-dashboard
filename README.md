# energy-dashboard

Household electricity data is easy to collect and hard to read. Bills arrive
monthly, meters record hourly, and the questions that matter sit in between:
what did last month cost, which days moved the total, and what happened on the
afternoon consumption doubled.

This is a client-side dashboard for that data. The current slice imports a CSV
of meter readings, validates it, and summarises consumption and estimated cost
by calendar month. The daily view, period comparison and editable tariff come
next.

## Status

Early. Import, validation and the monthly summary are in place; the daily view,
period comparison, anomaly notes and the editable tariff are next. The
[development log](DEVELOPMENT_LOG.md) records decisions and what comes after.

## What it does today

- Imports a CSV of meter readings and validates it line by line, reporting the
  failing row instead of discarding the file.
- Summarises consumption, estimated cost (energy plus standing charge), average
  day and days covered.
- Breaks the same numbers down by calendar month.
- Keeps the file in the tab: no account, no upload, no backend.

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
the same way on every machine.

## Stack

TypeScript, React and Vite. No backend: the dataset is local, a static build
keeps deployment simple, and consumption data never leaves the browser. The
CSV parser is a small hand-written module with its own tests, because the
diagnostics (line numbers, specific reasons) are part of the product.

## Development

Requires Node 22 and pnpm 12.

```sh
pnpm install
pnpm dev
```

| Command | What it does |
| --- | --- |
| `pnpm dev` | Start the Vite dev server |
| `pnpm typecheck` | Type-check without emitting |
| `pnpm test` | Run the test suite in watch mode |
| `pnpm test:run` | Run the test suite once (CI) |
| `pnpm build` | Type-check and produce a static build in `dist/` |

CI runs the type check, the tests and the production build on every pull
request and on `main`.

## Accessibility

The target is WCAG 2.2 AA. The import flow is keyboard-operable, focus moves to
the result or the error after an import, errors are announced, the monthly data
is a real table with row and column headers, and the scrollable table region is
focusable. Chart controls will follow the same rules when the daily view lands.

## License

MIT, see [LICENSE](LICENSE).
