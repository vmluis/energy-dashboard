import { useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import {
  formatCurrency,
  formatDate,
  formatKwh,
  formatNumber,
  formatSignedCurrency,
  formatSignedKwh,
  formatSignedNumber,
  formatSignedPercent,
} from '@vmluis/accessible-ui'
import {
  defaultPeriods,
  parseDayKey,
  periodSummary,
  readingRange,
} from '../lib/energy'
import type { PeriodPair, PeriodRange, PeriodSummary } from '../lib/energy'
import type { Reading, Tariff } from '../types'

type PeriodField = 'currentStart' | 'currentEnd' | 'previousStart' | 'previousEnd'

type PeriodDraft = Record<PeriodField, string>

interface PeriodComparisonProps {
  readings: Reading[]
  tariff: Tariff
}

interface ComparisonRow {
  label: string
  previous: number | null
  current: number | null
  format: (value: number) => string
  signed: (value: number) => string
  missing: string
}

interface PeriodValidation {
  periods?: PeriodPair
  error?: string
  invalid?: PeriodField[]
}

export function PeriodComparison({ readings, tariff }: PeriodComparisonProps) {
  const defaults = useMemo(() => defaultPeriods(readings), [readings])
  const coverage = useMemo(() => readingRange(readings), [readings])
  const [periods, setPeriods] = useState<PeriodPair | null>(defaults)
  const [draft, setDraft] = useState<PeriodDraft | null>(() =>
    defaults === null ? null : toDraft(defaults),
  )
  const [error, setError] = useState<string | null>(null)
  const [invalid, setInvalid] = useState<PeriodField[]>([])
  const [status, setStatus] = useState('')

  if (defaults === null || draft === null || periods === null || coverage === null) {
    return (
      <section className="comparison" aria-labelledby="comparison-title">
        <p className="eyebrow">Side by side</p>
        <h3 id="comparison-title">Period comparison</h3>
        <p className="comparison__lead">
          Import readings from at least two calendar days to compare periods.
        </p>
      </section>
    )
  }

  const activeDraft: PeriodDraft = draft
  const activeCoverage: PeriodRange = coverage
  const previous = periodSummary(readings, tariff, periods.previous)
  const current = periodSummary(readings, tariff, periods.current)

  if (previous === null || current === null) {
    return null
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const result = validatePeriods(activeDraft, activeCoverage)

    if (result.periods === undefined) {
      setError(result.error ?? 'Enter a start and end date for both periods.')
      setInvalid(result.invalid ?? [])
      return
    }

    setPeriods(result.periods)
    setError(null)
    setInvalid([])
    setStatus(
      `Comparison updated: ${formatDayKey(result.periods.previous.start)} – ${formatDayKey(result.periods.previous.end)} against ${formatDayKey(result.periods.current.start)} – ${formatDayKey(result.periods.current.end)}.`,
    )
  }

  function update(field: PeriodField, value: string) {
    const nextDraft = { ...activeDraft, [field]: value }
    setDraft(nextDraft)
    setStatus('')

    if (error !== null) {
      const result = validatePeriods(nextDraft, activeCoverage)

      if (result.periods !== undefined) {
        setError(null)
        setInvalid([])
      } else {
        setError(result.error ?? 'Enter a start and end date for both periods.')
        setInvalid(result.invalid ?? [])
      }
    }
  }

  const rows = comparisonRows(previous, current)

  return (
    <section className="comparison" aria-labelledby="comparison-title">
      <p className="eyebrow">Side by side</p>
      <h3 id="comparison-title">Period comparison</h3>
      <p className="comparison__lead">
        Pick two ranges, oldest first: the previous period must end before the current period
        starts. Each period is priced with the current tariff and every calendar day it covers.
      </p>

      <form className="periods" aria-label="Periods to compare" onSubmit={handleSubmit} noValidate>
        <fieldset className="periods__group">
          <legend>Previous period</legend>
          <div className="periods__field">
            <label htmlFor="period-previous-start">Previous start</label>
            <input
              id="period-previous-start"
              type="date"
              required
              min={coverage.first}
              max={coverage.last}
              value={draft.previousStart}
              onChange={(event) => update('previousStart', event.currentTarget.value)}
              aria-invalid={invalid.includes('previousStart') ? true : undefined}
              aria-describedby={invalid.includes('previousStart') ? 'periods-error' : undefined}
            />
          </div>
          <div className="periods__field">
            <label htmlFor="period-previous-end">Previous end</label>
            <input
              id="period-previous-end"
              type="date"
              required
              min={coverage.first}
              max={coverage.last}
              value={draft.previousEnd}
              onChange={(event) => update('previousEnd', event.currentTarget.value)}
              aria-invalid={invalid.includes('previousEnd') ? true : undefined}
              aria-describedby={invalid.includes('previousEnd') ? 'periods-error' : undefined}
            />
          </div>
        </fieldset>

        <fieldset className="periods__group">
          <legend>Current period</legend>
          <div className="periods__field">
            <label htmlFor="period-current-start">Current start</label>
            <input
              id="period-current-start"
              type="date"
              required
              min={coverage.first}
              max={coverage.last}
              value={draft.currentStart}
              onChange={(event) => update('currentStart', event.currentTarget.value)}
              aria-invalid={invalid.includes('currentStart') ? true : undefined}
              aria-describedby={invalid.includes('currentStart') ? 'periods-error' : undefined}
            />
          </div>
          <div className="periods__field">
            <label htmlFor="period-current-end">Current end</label>
            <input
              id="period-current-end"
              type="date"
              required
              min={coverage.first}
              max={coverage.last}
              value={draft.currentEnd}
              onChange={(event) => update('currentEnd', event.currentTarget.value)}
              aria-invalid={invalid.includes('currentEnd') ? true : undefined}
              aria-describedby={invalid.includes('currentEnd') ? 'periods-error' : undefined}
            />
          </div>
        </fieldset>

        <button type="submit" className="button button--primary">
          Compare
        </button>
      </form>

      {error !== null && (
        <p id="periods-error" className="form-error" role="alert">
          {error}
        </p>
      )}

      <div className="table-wrap" role="region" aria-label="Period comparison table" tabIndex={0}>
        <table>
          <caption className="visually-hidden">Period comparison</caption>
          <thead>
            <tr>
              <th scope="col">Measure</th>
              <th scope="col" className="numeric">
                Previous period{' '}
                <span className="period-dates">
                  {formatDate(previous.start)} – {formatDate(previous.end)}
                </span>
              </th>
              <th scope="col" className="numeric">
                Current period{' '}
                <span className="period-dates">
                  {formatDate(current.start)} – {formatDate(current.end)}
                </span>
              </th>
              <th scope="col" className="numeric">
                Change
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.label}>
                <th scope="row">{row.label}</th>
                <td className="numeric">
                  {row.previous === null ? row.missing : row.format(row.previous)}
                </td>
                <td className="numeric">
                  {row.current === null ? row.missing : row.format(row.current)}
                </td>
                <td className="numeric">{changeText(row)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p className="form-status" role="status">
        {status}
      </p>

      <p className="comparison__note">
        Dates outside the imported readings are trimmed to its first and last day. Days without
        readings keep their standing charge; averages divide by days with readings. Changes show the
        absolute difference and, when the previous value is not zero, the percentage.
      </p>
    </section>
  )
}

function toDraft(periods: PeriodPair): PeriodDraft {
  return {
    currentStart: periods.current.start,
    currentEnd: periods.current.end,
    previousStart: periods.previous.start,
    previousEnd: periods.previous.end,
  }
}

function validatePeriods(draft: PeriodDraft, coverage: PeriodRange): PeriodValidation {
  const currentStart = parseDayKey(draft.currentStart)
  const currentEnd = parseDayKey(draft.currentEnd)
  const previousStart = parseDayKey(draft.previousStart)
  const previousEnd = parseDayKey(draft.previousEnd)
  const missing: PeriodField[] = []

  if (currentStart === null) missing.push('currentStart')
  if (currentEnd === null) missing.push('currentEnd')
  if (previousStart === null) missing.push('previousStart')
  if (previousEnd === null) missing.push('previousEnd')

  if (
    currentStart === null ||
    currentEnd === null ||
    previousStart === null ||
    previousEnd === null
  ) {
    return {
      error: 'Enter a complete start and end date for both periods.',
      invalid: missing,
    }
  }

  if (currentStart > currentEnd) {
    return {
      error: 'The current period ends before it starts.',
      invalid: ['currentStart', 'currentEnd'],
    }
  }

  if (previousStart > previousEnd) {
    return {
      error: 'The previous period ends before it starts.',
      invalid: ['previousStart', 'previousEnd'],
    }
  }

  const first = parseDayKey(coverage.first)
  const last = parseDayKey(coverage.last)

  if (first === null || last === null) {
    return { error: 'The imported readings do not have a valid date range.' }
  }

  if (currentEnd < first || currentStart > last) {
    return {
      error: 'The current period does not overlap the imported readings.',
      invalid: ['currentStart', 'currentEnd'],
    }
  }

  if (previousEnd < first || previousStart > last) {
    return {
      error: 'The previous period does not overlap the imported readings.',
      invalid: ['previousStart', 'previousEnd'],
    }
  }

  if (previousEnd >= currentStart) {
    return {
      error: 'The previous period must end before the current period starts.',
      invalid: ['previousEnd', 'currentStart'],
    }
  }

  return {
    periods: {
      current: { start: draft.currentStart, end: draft.currentEnd },
      previous: { start: draft.previousStart, end: draft.previousEnd },
    },
  }
}

function comparisonRows(
  previous: PeriodSummary,
  current: PeriodSummary,
): ComparisonRow[] {
  return [
    {
      label: 'Consumption',
      previous: previous.readingDays === 0 ? null : previous.totalKwh,
      current: current.readingDays === 0 ? null : current.totalKwh,
      format: formatKwh,
      signed: formatSignedKwh,
      missing: 'No readings',
    },
    {
      label: 'Average per reading day',
      previous: previous.averageKwhPerDay,
      current: current.averageKwhPerDay,
      format: formatKwh,
      signed: formatSignedKwh,
      missing: '—',
    },
    {
      label: 'Energy cost',
      previous: previous.energyCost,
      current: current.energyCost,
      format: formatCurrency,
      signed: formatSignedCurrency,
      missing: '—',
    },
    {
      label: 'Standing charge',
      previous: previous.standingCost,
      current: current.standingCost,
      format: formatCurrency,
      signed: formatSignedCurrency,
      missing: '—',
    },
    {
      label: 'Total cost',
      previous: previous.totalCost,
      current: current.totalCost,
      format: formatCurrency,
      signed: formatSignedCurrency,
      missing: '—',
    },
    {
      label: 'Days covered',
      previous: previous.days,
      current: current.days,
      format: formatDays,
      signed: formatSignedDays,
      missing: '—',
    },
    {
      label: 'Days with readings',
      previous: previous.readingDays,
      current: current.readingDays,
      format: formatDays,
      signed: formatSignedDays,
      missing: '—',
    },
  ]
}

function changeText(row: ComparisonRow): string {
  if (row.previous === null || row.current === null) {
    return '—'
  }

  const delta = row.current - row.previous

  if (Math.abs(delta) < 1e-9) {
    return 'No change'
  }

  if (row.previous === 0) {
    return row.signed(delta)
  }

  return `${row.signed(delta)} (${formatSignedPercent(delta / row.previous)})`
}

function formatDays(value: number): string {
  return `${formatNumber(value)} ${value === 1 ? 'day' : 'days'}`
}

function formatSignedDays(value: number): string {
  return `${formatSignedNumber(value)} ${Math.abs(value) === 1 ? 'day' : 'days'}`
}

function formatDayKey(value: string): string {
  const day = parseDayKey(value)
  return day === null ? value : formatDate(new Date(day * 86_400_000))
}
