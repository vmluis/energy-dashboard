import type { Reading } from '../types'

export class CsvParseError extends Error {
  constructor(message: string, readonly line?: number) {
    super(line === undefined ? message : `Line ${line}: ${message}`)
    this.name = 'CsvParseError'
  }
}

const ISO_DATE =
  /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})?)?$/

const DATE_HEADERS = new Set(['timestamp', 'date', 'datetime', 'time'])
const KWH_HEADERS = new Set(['kwh', 'consumption', 'energy'])
const MAX_SPAN_DAYS = 3653
const MAX_KWH = 1_000_000
const DAY_MS = 86_400_000
const DECIMAL_VALUE = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/

/**
 * Parse a CSV file of meter readings.
 *
 * Two columns are required: an ISO 8601 timestamp and a consumption value in
 * kWh. The header may name them `timestamp`/`date` and `kwh`/`consumption`.
 * Semicolon-separated files may use a comma as the decimal separator. Blank
 * lines and lines starting with `#` are ignored.
 */
export function parseReadingsCsv(text: string): Reading[] {
  const lines = text
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((line, index) => ({ number: index + 1, text: line.trim() }))
    .filter((line) => line.text.length > 0 && !line.text.startsWith('#'))

  const header = lines[0]
  if (header === undefined) {
    throw new CsvParseError('The file is empty.')
  }

  const delimiter = header.text.includes(';') ? ';' : ','
  const headerCells = splitRow(header.text, delimiter, header.number).map((cell) => cell.toLowerCase())

  const dateIndex = headerCells.findIndex((cell) => DATE_HEADERS.has(cell))
  const kwhIndex = headerCells.findIndex((cell) => KWH_HEADERS.has(cell))

  if (dateIndex === -1 || kwhIndex === -1) {
    throw new CsvParseError(
      'The header needs a timestamp column (timestamp or date) and a kWh column (kwh or consumption).',
      header.number,
    )
  }

  if (lines.length === 1) {
    throw new CsvParseError('The file has a header but no readings.')
  }

  const readings: Reading[] = []
  let previousTimestamp: number | null = null

  for (const line of lines.slice(1)) {
    const cells = splitRow(line.text, delimiter, line.number)

    if (cells.length > headerCells.length && cells.slice(headerCells.length).some((cell) => cell !== '')) {
      throw new CsvParseError(
        'This row has more cells than the header; check the separator or quote the field.',
        line.number,
      )
    }

    const rawDate = cells[dateIndex]
    const rawKwh = cells[kwhIndex]

    if (rawDate === undefined || rawDate === '') {
      throw new CsvParseError('The timestamp cell is empty.', line.number)
    }

    const timestamp = parseTimestamp(rawDate, line.number)
    const kwh = parseKwh(rawKwh, delimiter, line.number)

    if (previousTimestamp !== null && previousTimestamp === timestamp.getTime()) {
      throw new CsvParseError(
        'This timestamp is repeated; each reading needs its own timestamp.',
        line.number,
      )
    }

    if (previousTimestamp !== null && previousTimestamp > timestamp.getTime()) {
      throw new CsvParseError(
        'Readings must be ordered from oldest to newest; sort the file before importing it.',
        line.number,
      )
    }

    previousTimestamp = timestamp.getTime()

    readings.push({ timestamp, kwh })
  }

  const first = readings[0]
  const last = readings[readings.length - 1]

  if (first !== undefined && last !== undefined) {
    const span =
      Math.floor(
        Date.UTC(last.timestamp.getUTCFullYear(), last.timestamp.getUTCMonth(), last.timestamp.getUTCDate()) /
          DAY_MS,
      ) -
      Math.floor(
        Date.UTC(first.timestamp.getUTCFullYear(), first.timestamp.getUTCMonth(), first.timestamp.getUTCDate()) /
          DAY_MS,
      ) +
      1

    if (span > MAX_SPAN_DAYS) {
      throw new CsvParseError(
        `The readings span ${span} days; the dashboard covers up to 10 years.`,
      )
    }
  }

  return readings
}

function splitRow(row: string, delimiter: string, line: number): string[] {
  const cells: string[] = []
  let current = ''
  let quoted = false

  for (let index = 0; index < row.length; index += 1) {
    const char = row[index] ?? ''

    if (quoted) {
      if (char === '"') {
        if (row[index + 1] === '"') {
          current += '"'
          index += 1
        } else {
          quoted = false
        }
      } else {
        current += char
      }
    } else if (char === '"') {
      quoted = true
    } else if (char === delimiter) {
      cells.push(current.trim())
      current = ''
    } else {
      current += char
    }
  }

  if (quoted) {
    throw new CsvParseError('A quoted field is not closed.', line)
  }

  cells.push(current.trim())
  return cells
}

function parseTimestamp(raw: string, line: number): Date {
  const value = raw.trim()
  const match = ISO_DATE.exec(value)

  if (match === null) {
    throw new CsvParseError(
      `"${value}" is not an ISO 8601 date or timestamp, for example 2025-01-31 or 2025-01-31T08:00:00Z.`,
      line,
    )
  }

  const year = Number(value.slice(0, 4))
  const month = Number(value.slice(5, 7))
  const day = Number(value.slice(8, 10))
  const calendarCheck = new Date(Date.UTC(year, month - 1, day))

  if (
    calendarCheck.getUTCFullYear() !== year ||
    calendarCheck.getUTCMonth() !== month - 1 ||
    calendarCheck.getUTCDate() !== day
  ) {
    throw new CsvParseError(`"${value}" is not a real calendar date.`, line)
  }

  // Wall-clock values without an offset are read as UTC so the stamped date
  // and the calendar bucket stay aligned on every machine.
  const normalised = value.replace(' ', 'T')
  const hasTime = value.length > 10
  const hasOffset = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(value)
  const parsed = new Date(hasTime && !hasOffset ? `${normalised}Z` : normalised)

  if (Number.isNaN(parsed.getTime())) {
    throw new CsvParseError(`"${value}" could not be read as a date.`, line)
  }

  return parsed
}

function parseKwh(raw: string | undefined, delimiter: string, line: number): number {
  if (raw === undefined || raw === '') {
    throw new CsvParseError('The consumption cell is empty.', line)
  }

  const normalised = delimiter === ';' ? raw.replace(',', '.') : raw
  const kwh = DECIMAL_VALUE.test(normalised) ? Number(normalised) : Number.NaN

  if (!Number.isFinite(kwh)) {
    throw new CsvParseError(`"${raw}" is not a number.`, line)
  }

  const mantissa = normalised.split(/[eE]/)[0] ?? ''
  if (kwh === 0 && /[1-9]/.test(mantissa)) {
    throw new CsvParseError(`"${raw}" is too small to represent.`, line)
  }

  if (kwh > MAX_KWH) {
    throw new CsvParseError(
      'Consumption above 1,000,000 kWh is outside the supported range.',
      line,
    )
  }

  if (kwh < 0) {
    throw new CsvParseError('Consumption cannot be negative.', line)
  }

  return kwh
}
