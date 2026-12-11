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

export function summarise(readings: readonly Reading[], tariff: Tariff): Summary | null {
  const first = readings[0]
  const last = readings[readings.length - 1]

  if (first === undefined || last === undefined) {
    return null
  }

  const days = elapsedDays(first.timestamp, last.timestamp)
  const readingDays = countDays(readings)
  const totalKwh = sum(readings.map((reading) => reading.kwh))
  const energyCost = totalKwh * tariff.energyPerKwh
  const standingCost = days * tariff.standingChargePerDay

  return {
    totalKwh,
    energyCost,
    standingCost,
    totalCost: costOf(totalKwh, days, tariff),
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

/** Totals per UTC day, oldest first. Only days with readings appear. */
export function dailyTotals(readings: readonly Reading[], tariff: Tariff): DayTotal[] {
  const days = new Map<string, { kwh: number; readings: number }>()

  for (const reading of readings) {
    const key = utcDayKey(reading.timestamp)
    const entry = days.get(key)

    if (entry === undefined) {
      days.set(key, { kwh: reading.kwh, readings: 1 })
    } else {
      entry.kwh += reading.kwh
      entry.readings += 1
    }
  }

  return [...days.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([day, entry]) => ({
      day,
      date: new Date(`${day}T00:00:00Z`),
      kwh: entry.kwh,
      cost: costOf(entry.kwh, 1, tariff),
      readings: entry.readings,
    }))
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

export function costOf(kwh: number, days: number, tariff: Tariff): number {
  return kwh * tariff.energyPerKwh + days * tariff.standingChargePerDay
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

function utcDayKey(date: Date): string {
  return date.toISOString().slice(0, 10)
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
