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
