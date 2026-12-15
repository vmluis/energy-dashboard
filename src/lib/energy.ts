import type { Reading, Tariff } from '../types'

export interface Summary {
  totalKwh: number
  energyCost: number
  standingCost: number
  totalCost: number
  /** Every calendar day between the first and the last reading, inclusive. */
  days: number
  /** Days that actually have at least one reading. */
  readingDays: number
  averageKwhPerDay: number
  first: Date
  last: Date
}

export interface MonthTotal {
  year: number
  month: number
  kwh: number
  cost: number
  /** Days of the month inside the range, charged whether or not they have readings. */
  days: number
  readingDays: number
}

export interface DayTotal {
  /** UTC day key, `YYYY-MM-DD`. */
  day: string
  date: Date
  kwh: number
  cost: number
  readings: number
}

export interface Period {
  /** Inclusive UTC day keys, `YYYY-MM-DD`. */
  start: string
  end: string
}

export interface PeriodPair {
  current: Period
  previous: Period
}

export interface PeriodRange {
  first: string
  last: string
}

export interface CostBreakdown {
  energyCost: number
  standingCost: number
  totalCost: number
}

export interface PeriodSummary {
  start: Date
  end: Date
  /** Every calendar day in the period, gaps included. */
  days: number
  readingDays: number
  readings: number
  totalKwh: number
  energyCost: number
  standingCost: number
  totalCost: number
  /** Mean over days with readings; null when the period has none. */
  averageKwhPerDay: number | null
}

/** A day is unusual when it moves at least this fraction from its baseline. */
export const ANOMALY_THRESHOLD = 1 / 3

export interface AnomalyNote {
  /** UTC day key, `YYYY-MM-DD`. */
  day: string
  date: Date
  kwh: number
  /** Median of the days with readings in the same calendar month. */
  baseline: number
  /** Signed fraction from the baseline, e.g. `0.25` for 25% above it. */
  change: number
  direction: 'high' | 'low'
}

export function summarise(readings: readonly Reading[], tariff: Tariff): Summary | null {
  const first = readings[0]
  const last = readings[readings.length - 1]

  if (first === undefined || last === undefined) {
    return null
  }

  const days = elapsedDays(first.timestamp, last.timestamp)
  const readingDays = countDays(readings)
  const totalKwh = sum(readings.map((reading) => reading.kwh))
  const breakdown = costBreakdown(totalKwh, days, tariff)

  return {
    totalKwh,
    energyCost: breakdown.energyCost,
    standingCost: breakdown.standingCost,
    totalCost: breakdown.totalCost,
    days,
    readingDays,
    averageKwhPerDay: totalKwh / readingDays,
    first: first.timestamp,
    last: last.timestamp,
  }
}

/**
 * Totals per calendar month across the whole range. Months without readings
 * still appear: the standing charge covers every day in the range, so a gap is
 * a real cost, not a missing row.
 */
export function monthlyTotals(readings: readonly Reading[], tariff: Tariff): MonthTotal[] {
  const first = readings[0]
  const last = readings[readings.length - 1]

  if (first === undefined || last === undefined) {
    return []
  }

  const months = new Map<string, { kwh: number; readingDays: Set<string> }>()

  for (const reading of readings) {
    const key = monthKey(reading.timestamp)
    const day = utcDayKey(reading.timestamp)
    const entry = months.get(key)

    if (entry === undefined) {
      months.set(key, { kwh: reading.kwh, readingDays: new Set([day]) })
    } else {
      entry.kwh += reading.kwh
      entry.readingDays.add(day)
    }
  }

  const rangeStart = dayNumber(first.timestamp)
  const rangeEnd = dayNumber(last.timestamp)
  const totals: MonthTotal[] = []

  for (const cursor of monthRange(first.timestamp, last.timestamp)) {
    const key = monthKey(cursor)
    const entry = months.get(key)
    const monthStart = Date.UTC(cursor.getUTCFullYear(), cursor.getUTCMonth(), 1) / DAY_MS
    const monthEnd = Date.UTC(cursor.getUTCFullYear(), cursor.getUTCMonth() + 1, 0) / DAY_MS
    const days = Math.max(0, Math.min(monthEnd, rangeEnd) - Math.max(monthStart, rangeStart) + 1)
    const kwh = entry?.kwh ?? 0

    totals.push({
      year: cursor.getUTCFullYear(),
      month: cursor.getUTCMonth(),
      kwh,
      cost: costOf(kwh, days, tariff),
      days,
      readingDays: entry?.readingDays.size ?? 0,
    })
  }

  return totals
}

/**
 * Totals per UTC day, oldest first. Every calendar day between the first and
 * last reading appears; days without readings keep the standing charge only.
 */
export function dailyTotals(readings: readonly Reading[], tariff: Tariff): DayTotal[] {
  const days = new Map<string, { kwh: number; readings: number }>()
  let start = Infinity
  let end = -Infinity

  for (const reading of readings) {
    const key = utcDayKey(reading.timestamp)
    const entry = days.get(key)
    const day = dayNumber(reading.timestamp)
    start = Math.min(start, day)
    end = Math.max(end, day)

    if (entry === undefined) {
      days.set(key, { kwh: reading.kwh, readings: 1 })
    } else {
      entry.kwh += reading.kwh
      entry.readings += 1
    }
  }

  if (days.size === 0) {
    return []
  }

  const totals: DayTotal[] = []

  for (let cursor = start; cursor <= end; cursor += 1) {
    const day = dayKeyOf(cursor)
    const entry = days.get(day)
    const kwh = entry?.kwh ?? 0

    totals.push({
      day,
      date: new Date(cursor * DAY_MS),
      kwh,
      cost: costOf(kwh, 1, tariff),
      readings: entry?.readings ?? 0,
    })
  }

  return totals
}

/** The last `count` calendar days of the series, or the whole series. */
export function lastDays(days: readonly DayTotal[], count: number | 'all'): DayTotal[] {
  const last = days[days.length - 1]

  if (last === undefined || count === 'all') {
    return [...days]
  }

  const cutoff = dayNumber(last.date) - (count - 1)
  return days.filter((entry) => dayNumber(entry.date) >= cutoff)
}

/**
 * Days whose consumption is at least a third above or below the median of the
 * days with readings in their calendar month. That monthly baseline keeps
 * seasonal swings from reading as anomalies; gap days are ignored and a month
 * with a zero median cannot produce a relative deviation.
 */
export function anomalyNotes(days: readonly DayTotal[]): AnomalyNote[] {
  const monthValues = new Map<string, number[]>()

  for (const day of days) {
    if (day.readings === 0) {
      continue
    }

    const month = day.day.slice(0, 7)
    const values = monthValues.get(month)

    if (values === undefined) {
      monthValues.set(month, [day.kwh])
    } else {
      values.push(day.kwh)
    }
  }

  const baselines = new Map<string, number>()

  for (const [month, values] of monthValues) {
    const median = medianOf(values)

    if (median > 0) {
      baselines.set(month, median)
    }
  }

  const notes: AnomalyNote[] = []

  for (const day of days) {
    if (day.readings === 0) {
      continue
    }

    const baseline = baselines.get(day.day.slice(0, 7))

    if (baseline === undefined) {
      continue
    }

    const change = (day.kwh - baseline) / baseline

    if (Math.abs(change) < ANOMALY_THRESHOLD - 1e-9) {
      continue
    }

    notes.push({
      day: day.day,
      date: day.date,
      kwh: day.kwh,
      baseline,
      change,
      direction: change > 0 ? 'high' : 'low',
    })
  }

  return notes
}

/**
 * Totals for an inclusive range of UTC days, priced with the same cost model
 * as the summary. The range is clipped to the dataset's coverage; days without
 * readings inside that coverage still carry the standing charge.
 */
export function periodSummary(
  readings: readonly Reading[],
  tariff: Tariff,
  period: Period,
): PeriodSummary | null {
  const range = readingRange(readings)

  if (range === null) {
    return null
  }

  const start = parseDayKey(period.start)
  const end = parseDayKey(period.end)
  const first = parseDayKey(range.first)
  const last = parseDayKey(range.last)

  if (start === null || end === null || first === null || last === null || start > end) {
    return null
  }

  const clippedStart = Math.max(start, first)
  const clippedEnd = Math.min(end, last)

  if (clippedStart > clippedEnd) {
    return null
  }

  const inPeriod = readings.filter((reading) => {
    const day = dayNumber(reading.timestamp)
    return day >= clippedStart && day <= clippedEnd
  })
  const totalKwh = sum(inPeriod.map((reading) => reading.kwh))
  const days = clippedEnd - clippedStart + 1
  const readingDays = countDays(inPeriod)
  const breakdown = costBreakdown(totalKwh, days, tariff)

  return {
    start: new Date(clippedStart * DAY_MS),
    end: new Date(clippedEnd * DAY_MS),
    days,
    readingDays,
    readings: inPeriod.length,
    totalKwh,
    energyCost: breakdown.energyCost,
    standingCost: breakdown.standingCost,
    totalCost: breakdown.totalCost,
    averageKwhPerDay: readingDays === 0 ? null : totalKwh / readingDays,
  }
}

/**
 * Two windows at the end of the dataset: the most recent days and the same
 * number of days before them. Windows are capped at 30 days and split shorter
 * datasets evenly; a single-day dataset cannot be compared.
 */
export function defaultPeriods(readings: readonly Reading[]): PeriodPair | null {
  const range = readingRange(readings)

  if (range === null) {
    return null
  }

  const first = parseDayKey(range.first)
  const last = parseDayKey(range.last)

  if (first === null || last === null) {
    return null
  }

  const span = last - first + 1

  if (span < 2) {
    return null
  }

  const window = Math.min(30, Math.floor(span / 2))
  const currentStart = last - window + 1
  const previousEnd = currentStart - 1
  const previousStart = previousEnd - window + 1

  return {
    current: { start: dayKeyOf(currentStart), end: dayKeyOf(last) },
    previous: { start: dayKeyOf(previousStart), end: dayKeyOf(previousEnd) },
  }
}

export function readingRange(readings: readonly Reading[]): PeriodRange | null {
  const first = readings[0]
  const last = readings[readings.length - 1]

  if (first === undefined || last === undefined) {
    return null
  }

  return { first: utcDayKey(first.timestamp), last: utcDayKey(last.timestamp) }
}

/** Days since the Unix epoch for a valid `YYYY-MM-DD` key, or null. */
export function parseDayKey(value: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return null
  }

  const time = Date.parse(`${value}T00:00:00Z`)

  if (Number.isNaN(time)) {
    return null
  }

  return new Date(time).toISOString().slice(0, 10) === value ? time / DAY_MS : null
}

export function costBreakdown(kwh: number, days: number, tariff: Tariff): CostBreakdown {
  const energyCost = kwh * tariff.energyPerKwh
  const standingCost = days * tariff.standingChargePerDay

  return { energyCost, standingCost, totalCost: energyCost + standingCost }
}

export function costOf(kwh: number, days: number, tariff: Tariff): number {
  return costBreakdown(kwh, days, tariff).totalCost
}

/** Days since the Unix epoch for the UTC calendar date of `date`. */
export function dayNumber(date: Date): number {
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()) / DAY_MS
}

const DAY_MS = 86_400_000

function elapsedDays(first: Date, last: Date): number {
  return dayNumber(last) - dayNumber(first) + 1
}

function sum(values: readonly number[]): number {
  return values.reduce((total, value) => total + value, 0)
}

function countDays(readings: readonly Reading[]): number {
  return new Set(readings.map((reading) => utcDayKey(reading.timestamp))).size
}

function medianOf(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b)
  const middle = Math.floor(sorted.length / 2)
  const upper = sorted[middle] ?? 0

  if (sorted.length % 2 === 0) {
    return ((sorted[middle - 1] ?? upper) + upper) / 2
  }

  return upper
}

export function utcDayKey(date: Date): string {
  return date.toISOString().slice(0, 10)
}

function dayKeyOf(day: number): string {
  return new Date(day * DAY_MS).toISOString().slice(0, 10)
}

function monthKey(date: Date): string {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth()).padStart(2, '0')}`
}

function* monthRange(first: Date, last: Date): Generator<Date> {
  const cursor = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth(), 1))

  while (cursor.getUTCFullYear() < last.getUTCFullYear() || (
    cursor.getUTCFullYear() === last.getUTCFullYear() &&
    cursor.getUTCMonth() <= last.getUTCMonth()
  )) {
    yield cursor
    cursor.setUTCMonth(cursor.getUTCMonth() + 1)
  }
}
