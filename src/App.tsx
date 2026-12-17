import { useEffect, useRef, useState } from 'react'
import type { ChangeEvent, DragEvent } from 'react'
import { Results } from './components/Results'
import { createSampleYear } from './data/sample'
import { CsvParseError, parseReadingsCsv } from './lib/csv'
import { DEFAULT_TARIFF } from './lib/tariff'
import type { Reading, Tariff } from './types'

type View =
  | { status: 'empty' }
  | { status: 'loading'; fileName: string }
  | { status: 'error'; fileName: string; message: string }
  | { status: 'loaded'; readings: Reading[]; source: string }

const MAX_FILE_BYTES = 5_000_000

export default function App() {
  const [view, setView] = useState<View>(() =>
    new URLSearchParams(window.location.search).has('sample')
      ? { status: 'loaded', readings: createSampleYear(), source: 'Sample year 2025' }
      : { status: 'empty' },
  )
  const [dragging, setDragging] = useState(false)
  const [returningToImport, setReturningToImport] = useState(false)
  const [tariff, setTariff] = useState<Tariff>(DEFAULT_TARIFF)

  const requestId = useRef(0)
  const summaryRef = useRef<HTMLElement>(null)
  const errorRef = useRef<HTMLDivElement>(null)
  const loadingRef = useRef<HTMLDivElement>(null)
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

    if (file.size > MAX_FILE_BYTES) {
      setView({
        status: 'error',
        fileName: file.name,
        message: `This file is ${formatFileSize(file.size)}; the import accepts files up to 5 MB.`,
      })
      return
    }

    setView({ status: 'loading', fileName: file.name })

    try {
      const text = await file.text()

      if (requestId.current !== id) {
        return
      }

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

  function cancelImport() {
    requestId.current += 1
    setReturningToImport(true)
    setView({ status: 'empty' })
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
                <div className="loading" role="status" tabIndex={-1} ref={loadingRef}>
                  <p className="loading__text">Reading {view.fileName}…</p>
                  <button type="button" className="button button--ghost" onClick={cancelImport}>
                    Cancel import
                  </button>
                </div>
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
                  <a
                    className="dropzone__hint"
                    href={`${import.meta.env.BASE_URL}sample-year-2025.csv`}
                    download
                  >
                    Download the sample CSV
                  </a>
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
            tariff={tariff}
            sectionRef={summaryRef}
            onTariffChange={setTariff}
            onReset={reset}
          />
        )}
      </main>

      <footer className="site-footer">
        <div className="shell site-footer__inner">
          <p>Consumption data stays in this tab. No account, no upload, no tracking.</p>
          <p>AGPL-3.0 licensed</p>
        </div>
      </footer>
    </>
  )
}

function formatFileSize(bytes: number): string {
  if (bytes >= 1_000_000) {
    return `${(bytes / 1_000_000).toFixed(1)} MB`
  }

  if (bytes >= 1_000) {
    return `${Math.round(bytes / 1_000)} kB`
  }

  return `${bytes} bytes`
}
