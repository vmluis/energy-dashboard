import type { Reading, Tariff } from '../types'

export interface Summary {
  totalKwh: number
  energyCost: number
  standingCost: number
  totalCost: number
  days: number
  averageKwhPerDay: number
  first: Date
  last: Date
}

export interface MonthTotal {
  year: number
  month: number
  kwh: number
  cost: number
  days: number
}

export function summarise(readings: readonly Reading[], tariff: Tariff): Summary | null {
  const first = readings[0]
  const last = readings[readings.length - 1]

  if (first === undefined || last === undefined) {
    return null
  }

  const days = countDays(readings)
  const totalKwh = sum(readings.map((reading) => reading.kwh))
  const energyCost = totalKwh * tariff.energyPerKwh
  const standingCost = days * tariff.standingChargePerDay

  return {
    totalKwh,
    energyCost,
    standingCost,
    totalCost: costOf(totalKwh, days, tariff),
    days,
    averageKwhPerDay: totalKwh / days,
    first: first.timestamp,
    last: last.timestamp,
  }
}

export function monthlyTotals(readings: readonly Reading[], tariff: Tariff): MonthTotal[] {
  const months = new Map<string, { year: number; month: number; kwh: number; days: Set<string> }>()

  for (const reading of readings) {
    const year = reading.timestamp.getUTCFullYear()
    const month = reading.timestamp.getUTCMonth()
    const key = `${year}-${String(month).padStart(2, '0')}`
    const day = utcDayKey(reading.timestamp)
    const entry = months.get(key)

    if (entry === undefined) {
      months.set(key, { year, month, kwh: reading.kwh, days: new Set([day]) })
    } else {
      entry.kwh += reading.kwh
      entry.days.add(day)
    }
  }

  return [...months.values()]
    .sort((a, b) => a.year - b.year || a.month - b.month)
    .map((entry) => ({
      year: entry.year,
      month: entry.month,
      kwh: entry.kwh,
      cost: costOf(entry.kwh, entry.days.size, tariff),
      days: entry.days.size,
    }))
}

export function costOf(kwh: number, days: number, tariff: Tariff): number {
  return kwh * tariff.energyPerKwh + days * tariff.standingChargePerDay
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
