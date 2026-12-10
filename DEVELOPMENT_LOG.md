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
