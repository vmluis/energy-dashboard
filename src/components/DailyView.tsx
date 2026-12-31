import { useMemo, useState } from 'react'
import {
  formatCurrency,
  formatDate,
  formatKwh,
  formatMonth,
  formatNumber,
  formatPercent,
} from '@vmluis/accessible-ui'
import { downloadCsv } from '../lib/download'
import { anomalyNotes, dailyTotals, dayNumber, lastDays } from '../lib/energy'
import { DAILY_CSV_FILENAME, dailyReportCsv } from '../lib/report'
import type { Reading, Tariff } from '../types'
import { DailyChart } from './DailyChart'

const RANGES = [
  { value: '7', days: 7, label: 'Last 7 days' },
  { value: '30', days: 30, label: 'Last 30 days' },
  { value: '90', days: 90, label: 'Last 90 days' },
  { value: 'all', days: 'all', label: 'Full range' },
] as const

type RangeValue = (typeof RANGES)[number]['value']

interface DailyViewProps {
  readings: Reading[]
  tariff: Tariff
}

export function DailyView({ readings, tariff }: DailyViewProps) {
  const [range, setRange] = useState<RangeValue>('30')
  const daily = useMemo(() => dailyTotals(readings, tariff), [readings, tariff])
  const notes = useMemo(() => anomalyNotes(daily), [daily])

  const first = daily[0]
  const last = daily[daily.length - 1]
  const selected = RANGES.find((option) => option.value === range) ?? RANGES[1]

  if (first === undefined || last === undefined) {
    return null
  }

  const windowDays = lastDays(daily, selected.days)
  const rangeStart = dayNumber(first.date)
  const rangeEnd = dayNumber(last.date)
  const start = selected.days === 'all' ? rangeStart : Math.max(rangeStart, rangeEnd - (selected.days - 1))
  const span = rangeEnd - start + 1
  const totalKwh = windowDays.reduce((total, day) => total + day.kwh, 0)
  const totalCost = windowDays.reduce((total, day) => total + day.cost, 0)
  const readingDays = windowDays.filter((day) => day.readings > 0).length
  const coverage =
    readingDays === windowDays.length
      ? `${formatNumber(windowDays.length)} ${windowDays.length === 1 ? 'day' : 'days'} with readings`
      : `${formatNumber(readingDays)} of ${formatNumber(windowDays.length)} ${windowDays.length === 1 ? 'day' : 'days'} with readings`
  const windowNotes = notes.filter((note) => {
    const day = dayNumber(note.date)
    return day >= start && day <= rangeEnd
  })
  const peak = windowDays.reduce<(typeof windowDays)[number] | null>(
    (best, day) => (best === null || day.kwh > best.kwh ? day : best),
    null,
  )

  const chartLabel = [
    `Bar chart of daily consumption for the ${selected.label.toLowerCase()},`,
    `${formatDate(windowDays[0]?.date ?? first.date)} to ${formatDate(last.date)},`,
    `${coverage}.`,
    'Exact values in the daily table.',
  ].join(' ')

  return (
    <section className="daily" aria-labelledby="daily-title">
      <div className="daily__header">
        <div>
          <p className="eyebrow">Day by day</p>
          <h3 id="daily-title">Daily consumption</h3>
          <p className="daily__summary" aria-live="polite">
            {selected.label}: {coverage} · {formatKwh(totalKwh)} · {formatCurrency(totalCost)}
          </p>
        </div>

        <fieldset className="range">
          <legend className="visually-hidden">Daily range</legend>
          <div className="range__options">
            {RANGES.map((option) => (
              <label key={option.value} className="range__option">
                <input
                  type="radio"
                  name="daily-range"
                  value={option.value}
                  checked={range === option.value}
                  onChange={() => setRange(option.value)}
                  className="visually-hidden"
                />
                <span>{option.label}</span>
              </label>
            ))}
          </div>
        </fieldset>
      </div>

      <DailyChart days={windowDays} start={start} span={span} label={chartLabel} />

      {peak !== null && peak.kwh > 0 && (
        <p className="daily__peak">
          Peak {formatKwh(peak.kwh)} on {formatDate(peak.date)}.
        </p>
      )}

      <section className="anomalies" aria-labelledby="anomalies-title">
        <h4 id="anomalies-title">Anomaly notes</h4>
        <p className="anomalies__lead">
          A day is unusual when it is at least a third above or below the median of days with
          readings in the same calendar month.
        </p>
        {windowNotes.length === 0 ? (
          <p className="anomalies__none">No unusual days in this range.</p>
        ) : (
          <>
            <p className="anomalies__summary">
              {formatNumber(windowNotes.length)}{' '}
              {windowNotes.length === 1 ? 'day stands' : 'days stand'} out in this range.
            </p>
            <ul className="anomalies__list">
              {windowNotes.map((note) => (
                <li key={note.day}>
                  <strong>{formatDate(note.date)}</strong>: {formatKwh(note.kwh)},{' '}
                  {formatPercent(Math.abs(note.change))}{' '}
                  {note.direction === 'high' ? 'above' : 'below'} the{' '}
                  {formatMonth(note.date.getUTCFullYear(), note.date.getUTCMonth())} baseline of{' '}
                  {formatKwh(note.baseline)}.
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      <div className="daily-table">
        <details>
          <summary>Daily values ({formatNumber(windowDays.length)} rows)</summary>
          <div className="table-wrap" role="region" aria-label="Daily values table" tabIndex={0}>
            <table>
              <caption className="visually-hidden">Daily values</caption>
              <thead>
                <tr>
                  <th scope="col">Day</th>
                  <th scope="col" className="numeric">
                    Consumption
                  </th>
                  <th scope="col" className="numeric">
                    Cost
                  </th>
                </tr>
              </thead>
              <tbody>
                {windowDays.map((day) => (
                  <tr key={day.day}>
                    <th scope="row">{formatDate(day.date)}</th>
                    <td className="numeric">
                      {day.readings === 0 ? (
                        <span className="table__empty">No readings</span>
                      ) : (
                        formatKwh(day.kwh)
                      )}
                    </td>
                    <td className="numeric">{formatCurrency(day.cost)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <th scope="row">Total</th>
                  <td className="numeric">{formatKwh(totalKwh)}</td>
                  <td className="numeric">{formatCurrency(totalCost)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </details>
        <button
          type="button"
          className="button button--ghost"
          onClick={() => downloadCsv(DAILY_CSV_FILENAME, dailyReportCsv(windowDays, tariff))}
        >
          Download daily CSV
        </button>
      </div>

      {readingDays < windowDays.length && (
        <p className="daily__note">
          Days without readings keep their place and carry the standing charge only.
        </p>
      )}
    </section>
  )
}
