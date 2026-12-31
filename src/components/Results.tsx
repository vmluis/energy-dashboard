import type { RefObject } from 'react'
import {
  formatCurrency,
  formatDate,
  formatKwh,
  formatMonth,
  formatNumber,
  formatRate,
} from '@vmluis/accessible-ui'
import { downloadCsv } from '../lib/download'
import { monthlyTotals, summarise } from '../lib/energy'
import { MONTHLY_CSV_FILENAME, monthlyReportCsv } from '../lib/report'
import type { Reading, Tariff } from '../types'
import { DailyView } from './DailyView'
import { PeriodComparison } from './PeriodComparison'
import { TariffEditor } from './TariffEditor'

interface ResultsProps {
  readings: Reading[]
  source: string
  tariff: Tariff
  sectionRef: RefObject<HTMLElement | null>
  onTariffChange: (tariff: Tariff) => void
  onReset: () => void
}

export function Results({
  readings,
  source,
  tariff,
  sectionRef,
  onTariffChange,
  onReset,
}: ResultsProps) {
  const summary = summarise(readings, tariff)
  const months = monthlyTotals(readings, tariff)

  if (summary === null) {
    return null
  }

  const hasGaps = summary.readingDays < summary.days

  return (
    <section className="results" aria-labelledby="results-title" tabIndex={-1} ref={sectionRef}>
      <header className="results__header">
        <div>
          <p className="eyebrow">Imported</p>
          <h2 id="results-title">{source}</h2>
          <p className="results__meta">
            {formatNumber(readings.length)} {readings.length === 1 ? 'reading' : 'readings'} ·{' '}
            {formatDate(summary.first)} – {formatDate(summary.last)}
          </p>
        </div>
        <button type="button" className="button button--ghost" onClick={onReset}>
          Import another file
        </button>
      </header>

      <dl className="stats">
        <div className="stat">
          <dt>Consumption</dt>
          <dd>{formatKwh(summary.totalKwh)}</dd>
        </div>
        <div className="stat">
          <dt>Estimated cost</dt>
          <dd>{formatCurrency(summary.totalCost)}</dd>
        </div>
        <div className="stat">
          <dt>Average day</dt>
          <dd>{formatKwh(summary.averageKwhPerDay)}</dd>
        </div>
        <div className="stat">
          <dt>Days with readings</dt>
          <dd>{formatNumber(summary.readingDays)}</dd>
        </div>
      </dl>

      <p className="results__note">
        Cost estimated at {formatRate(tariff.energyPerKwh)} per kWh plus{' '}
        {formatRate(tariff.standingChargePerDay)} for every day between the first and last reading.
        {hasGaps && (
          <>
            {' '}
            Readings cover {formatNumber(summary.readingDays)} of {formatNumber(summary.days)} days;
            the rest carry the standing charge only.
          </>
        )}
      </p>

      <TariffEditor tariff={tariff} onChange={onTariffChange} />

      <DailyView readings={readings} tariff={tariff} />

      <PeriodComparison readings={readings} tariff={tariff} />

      <section className="monthly" aria-labelledby="monthly-title">
        <div className="monthly__header">
          <div>
            <p className="eyebrow">Calendar view</p>
            <h3 id="monthly-title">Monthly totals</h3>
          </div>
          <button
            type="button"
            className="button button--ghost"
            onClick={() =>
              downloadCsv(MONTHLY_CSV_FILENAME, monthlyReportCsv(months, summary, tariff))
            }
          >
            Download monthly CSV
          </button>
        </div>

        <div className="table-wrap" role="region" aria-label="Monthly totals table" tabIndex={0}>
          <table>
            <caption className="visually-hidden">Monthly totals</caption>
            <thead>
              <tr>
                <th scope="col">Month</th>
                <th scope="col" className="numeric">
                  Days
                </th>
                <th scope="col" className="numeric">
                  Consumption
                </th>
                <th scope="col" className="numeric">
                  Cost
                </th>
              </tr>
            </thead>
            <tbody>
              {months.map((month) => (
                <tr key={`${month.year}-${month.month}`}>
                  <th scope="row">{formatMonth(month.year, month.month)}</th>
                  <td className="numeric">{formatNumber(month.days)}</td>
                  <td className="numeric">
                    {month.readingDays === 0 ? (
                      <span className="table__empty">No readings</span>
                    ) : (
                      formatKwh(month.kwh)
                    )}
                  </td>
                  <td className="numeric">{formatCurrency(month.cost)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row">Total</th>
                <td className="numeric">{formatNumber(summary.days)}</td>
                <td className="numeric">{formatKwh(summary.totalKwh)}</td>
                <td className="numeric">{formatCurrency(summary.totalCost)}</td>
              </tr>
            </tfoot>
          </table>
        </div>

        <p className="monthly__note">
          Days counts every calendar day in the range. A month without readings still carries the
          standing charge.
        </p>
      </section>
    </section>
  )
}
