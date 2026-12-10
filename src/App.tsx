import { useEffect, useRef, useState } from 'react'
import type { ChangeEvent, DragEvent, RefObject } from 'react'
import { createSampleYear } from './data/sample'
import { CsvParseError, parseReadingsCsv } from './lib/csv'
import { monthlyTotals, summarise } from './lib/energy'
import {
  formatCurrency,
  formatDate,
  formatKwh,
  formatMonth,
  formatNumber,
  formatRate,
} from './lib/format'
import type { Reading, Tariff } from './types'

const TARIFF: Tariff = {
  energyPerKwh: 0.2486,
  standingChargePerDay: 0.328,
}

type View =
  | { status: 'empty' }
  | { status: 'loading'; fileName: string }
  | { status: 'error'; fileName: string; message: string }
  | { status: 'loaded'; readings: Reading[]; source: string }

export default function App() {
  const [view, setView] = useState<View>({ status: 'empty' })
  const [dragging, setDragging] = useState(false)
  const [returningToImport, setReturningToImport] = useState(false)

  const requestId = useRef(0)
  const summaryRef = useRef<HTMLElement>(null)
  const errorRef = useRef<HTMLDivElement>(null)
  const loadingRef = useRef<HTMLParagraphElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (view.status === 'loading') {
      loadingRef.current?.focus()
    } else if (view.status === 'loaded') {
      summaryRef.current?.focus()
    } else if (view.status === 'error') {
      errorRef.current?.focus()
    } else if (view.status === 'empty' && returningToImport) {
      fileInputRef.current?.focus()
      setReturningToImport(false)
    }
  }, [view.status, returningToImport])

  async function importFile(file: File) {
    const id = requestId.current + 1
    requestId.current = id
    setView({ status: 'loading', fileName: file.name })

    try {
      const text = await file.text()
      const readings = parseReadingsCsv(text)

      if (requestId.current === id) {
        setView({ status: 'loaded', readings, source: file.name })
      }
    } catch (error) {
      if (requestId.current !== id) {
        return
      }

      const message =
        error instanceof CsvParseError ? error.message : 'The file could not be read as text.'

      setView({ status: 'error', fileName: file.name, message })
    }
  }

  function loadSample() {
    requestId.current += 1
    setView({ status: 'loaded', readings: createSampleYear(), source: 'Sample year 2025' })
  }

  function handleInputChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0]
    event.currentTarget.value = ''

    if (file !== undefined) {
      void importFile(file)
    }
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault()
    setDragging(false)

    const file = event.dataTransfer.files[0]
    if (file !== undefined) {
      void importFile(file)
    }
  }

  function reset() {
    requestId.current += 1
    setReturningToImport(true)
    setView({ status: 'empty' })
  }

  return (
    <>
      <a className="skip-link" href="#main">
        Skip to content
      </a>

      <header className="site-header">
        <div className="shell site-header__inner">
          <span className="wordmark">
            energy<span aria-hidden="true">/</span>dashboard
          </span>
          <span className="site-header__note">Nothing leaves your browser</span>
        </div>
      </header>

      <main id="main" className="shell main">
        <div className={`intro-grid${view.status === 'loaded' ? ' intro-grid--single' : ''}`}>
          <section className="intro" aria-labelledby="intro-title">
            <p className="eyebrow">Household electricity</p>
            <h1 id="intro-title">Make sense of a year of consumption.</h1>
            <p className="lede">
              Import your meter readings to see what the period cost, how each month compares, and
              where consumption left its usual pattern.
            </p>
          </section>

          {view.status !== 'loaded' && (
            <section className="panel" aria-labelledby="import-title" aria-busy={view.status === 'loading'}>
              <h2 id="import-title">Start with your meter data</h2>
              <p className="panel__copy">
                Upload a CSV of readings. The file is read in this tab and never uploaded.
              </p>

              {view.status === 'error' && (
                <div className="alert" role="alert" tabIndex={-1} ref={errorRef}>
                  <p className="alert__title">That file could not be imported</p>
                  <p className="alert__detail">
                    <span className="alert__file">{view.fileName}</span> {view.message}
                  </p>
                </div>
              )}

              {view.status === 'loading' ? (
                <p className="loading" role="status" tabIndex={-1} ref={loadingRef}>
                  Reading {view.fileName}…
                </p>
              ) : (
                <div
                  className={`dropzone${dragging ? ' dropzone--active' : ''}`}
                  onDragOver={(event) => {
                    event.preventDefault()
                    setDragging(true)
                  }}
                  onDragLeave={(event) => {
                    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
                      setDragging(false)
                    }
                  }}
                  onDrop={handleDrop}
                >
                  <label className="button button--primary">
                    Choose a CSV file
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".csv,text/csv"
                      className="visually-hidden"
                      onChange={handleInputChange}
                    />
                  </label>
                  <span className="dropzone__hint">or drop it here</span>
                  <button type="button" className="button button--ghost" onClick={loadSample}>
                    Load a sample year
                  </button>
                </div>
              )}

              <details className="format">
                <summary>Expected format</summary>
                <pre>
                  <code>{`timestamp,kwh
2025-01-01T00:00:00Z,9.4
2025-01-02T00:00:00Z,10.1`}</code>
                </pre>
                <p>
                  One row per reading, ISO 8601 timestamps and kWh. Commas or semicolons, with the
                  header naming both columns.
                </p>
              </details>
            </section>
          )}
        </div>

        {view.status === 'loaded' && (
          <Results
            readings={view.readings}
            source={view.source}
            tariff={TARIFF}
            sectionRef={summaryRef}
            onReset={reset}
          />
        )}
      </main>

      <footer className="site-footer">
        <div className="shell site-footer__inner">
          <p>Consumption data stays in this tab. No account, no upload, no tracking.</p>
          <p>MIT licensed</p>
        </div>
      </footer>
    </>
  )
}

interface ResultsProps {
  readings: Reading[]
  source: string
  tariff: Tariff
  sectionRef: RefObject<HTMLElement | null>
  onReset: () => void
}

function Results({ readings, source, tariff, sectionRef, onReset }: ResultsProps) {
  const summary = summarise(readings, tariff)
  const months = monthlyTotals(readings, tariff)

  if (summary === null) {
    return null
  }

  return (
    <section className="results" aria-labelledby="results-title" tabIndex={-1} ref={sectionRef}>
      <header className="results__header">
        <div>
          <p className="eyebrow">Imported</p>
          <h2 id="results-title">{source}</h2>
          <p className="results__meta">
            {formatNumber(readings.length)} readings · {formatDate(summary.first)} –{' '}
            {formatDate(summary.last)}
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
          <dt>Days covered</dt>
          <dd>{formatNumber(summary.days)}</dd>
        </div>
      </dl>

      <p className="results__note">
        Cost estimated at {formatRate(tariff.energyPerKwh)} per kWh plus{' '}
        {formatRate(tariff.standingChargePerDay)} per day.
      </p>

      <div className="table-wrap" role="region" aria-label="Monthly totals table" tabIndex={0}>
        <table>
          <caption>Monthly totals</caption>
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
                <td className="numeric">{formatKwh(month.kwh)}</td>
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
    </section>
  )
}
