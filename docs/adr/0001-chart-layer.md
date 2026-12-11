# 0001 — Draw the daily chart instead of adding a charting library

- Status: accepted
- Date: 2026-12-11

## Context

The daily view needs one series: consumption per day, up to a year of bars, with
a keyboard-operable range and a table of exact values. The dataset is local, the
build is static, and the dashboard has to stay light and accessible: the chart
is an aid, the table is the source of truth.

Charting libraries solve problems this screen does not have (zoom, brushing,
stacked series, tooltips with rich content). They also take over the DOM, which
makes per-bar semantics, focus handling and visual parity with the table harder,
and they add between 20 and 100 kB gzipped to a bundle that is currently 74 kB.

## Decision

The chart is a small component built on the layout engine: one flex column per
calendar day, height proportional to consumption. The axis and the labels are
plain elements, so text stays readable at any width and the whole thing is
styled with the existing tokens.

- The chart is a single `role="img"` element with a generated label that names
  the range, the dates and where to find exact values.
- Per-day values are not focusable. Keyboard interaction belongs to the range
  control (a native radio group), which is also announced through a polite live
  region that summarises the window.
- The daily table, inside a disclosure, carries every value and the total.

## Consequences

- No dependency, no lockfile change, and the chart inherits the palette,
  typography and focus rings of the rest of the page.
- Missing days keep their slot and stay empty: a gap in the data is visible
  instead of being drawn as zero consumption.
- No zoom, no pan, no brush, no rich tooltip; the native `title` attribute is
  all a bar offers. At the full-year range bars are about one pixel wide, which
  is acceptable because the table is the precise path.
- Revisit if the comparison view needs two series or range brushing. At that
  point the cost of a library is easier to justify than the cost of a chart
  engine written by hand.
