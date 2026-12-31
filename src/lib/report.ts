import type { Tariff } from '../types'
import { costBreakdown } from './energy'
import type { DayTotal, MonthTotal, Summary } from './energy'

export const MONTHLY_CSV_FILENAME = 'energy-monthly.csv'
export const DAILY_CSV_FILENAME = 'energy-daily.csv'

const MONTHLY_COLUMNS = [
  'month',
  'days',
  'days_with_readings',
  'consumption_kwh',
  'energy_cost_eur',
  'standing_charge_eur',
  'total_cost_eur',
] as const

const DAILY_COLUMNS = [
  'date',
  'readings',
  'consumption_kwh',
  'energy_cost_eur',
  'standing_charge_eur',
  'total_cost_eur',
] as const

/**
 * One row per calendar month plus the dataset total. Costs are ordinary
 * decimals in euros at calculation precision, so a spreadsheet can add the
 * rows without parsing currency symbols or inheriting per-row rounding drift.
 * Empty months keep zero consumption and their standing charge.
 */
export function monthlyReportCsv(
  months: readonly MonthTotal[],
  summary: Summary,
  tariff: Tariff,
): string {
  const rows = months.map((month) => {
    const costs = costBreakdown(month.kwh, month.days, tariff)

    return [
      `${month.year}-${String(month.month + 1).padStart(2, '0')}`,
      String(month.days),
      String(month.readingDays),
      formatQuantity(month.kwh),
      formatQuantity(costs.energyCost),
      formatQuantity(costs.standingCost),
      formatQuantity(costs.totalCost),
    ]
  })

  rows.push([
    'TOTAL',
    String(summary.days),
    String(summary.readingDays),
    formatQuantity(summary.totalKwh),
    formatQuantity(summary.energyCost),
    formatQuantity(summary.standingCost),
    formatQuantity(summary.totalCost),
  ])

  return toCsv([MONTHLY_COLUMNS, ...rows])
}

/**
 * One row per calendar day in the supplied window plus its total. Gap days
 * carry `readings = 0`, zero consumption and their standing charge, while a
 * measured zero has one or more readings. Costs are decimals in euros at
 * calculation precision, so the rows add up to the exported total.
 */
export function dailyReportCsv(days: readonly DayTotal[], tariff: Tariff): string {
  if (days.length === 0) {
    return toCsv([DAILY_COLUMNS])
  }

  const rows = days.map((day) => {
    const costs = costBreakdown(day.kwh, 1, tariff)

    return [
      day.day,
      String(day.readings),
      formatQuantity(day.kwh),
      formatQuantity(costs.energyCost),
      formatQuantity(costs.standingCost),
      formatQuantity(costs.totalCost),
    ]
  })

  const totalKwh = days.reduce((total, day) => total + day.kwh, 0)
  const totalReadings = days.reduce((total, day) => total + day.readings, 0)
  const totals = costBreakdown(totalKwh, days.length, tariff)

  rows.push([
    'TOTAL',
    String(totalReadings),
    formatQuantity(totalKwh),
    formatQuantity(totals.energyCost),
    formatQuantity(totals.standingCost),
    formatQuantity(totals.totalCost),
  ])

  return toCsv([DAILY_COLUMNS, ...rows])
}

function formatQuantity(value: number): string {
  // Fourteen significant digits drop binary floating-point tails such as
  // 3969.599999999998 while keeping tiny positive readings representable.
  const rounded = Number(value.toPrecision(14))
  return String(Object.is(rounded, -0) ? 0 : rounded)
}

function toCsv(rows: readonly (readonly string[])[]): string {
  return `${rows.map((row) => row.map(escapeCell).join(',')).join('\r\n')}\r\n`
}

function escapeCell(value: string): string {
  if (!/[",\r\n]/.test(value)) {
    return value
  }

  return `"${value.replaceAll('"', '""')}"`
}
