import { describe, expect, it } from 'vitest'
import type { Reading, Tariff } from '../types'
import { dailyTotals, monthlyTotals, summarise } from './energy'
import { dailyReportCsv, monthlyReportCsv } from './report'
import { DEFAULT_TARIFF } from './tariff'

const tariff: Tariff = { energyPerKwh: 0.25, standingChargePerDay: 1 }

function reading(iso: string, kwh: number): Reading {
  return { timestamp: new Date(iso), kwh }
}

describe('monthlyReportCsv', () => {
  it('exports every elapsed month, its cost breakdown and the dataset total', () => {
    const readings = [
      reading('2025-01-01T00:00:00Z', 10),
      reading('2025-01-02T00:00:00Z', 20),
      reading('2025-03-01T00:00:00Z', 5),
    ]
    const summary = summarise(readings, tariff)
    expect(summary).not.toBeNull()

    const csv = monthlyReportCsv(monthlyTotals(readings, tariff), summary!, tariff)

    expect(csv).toBe(
      [
        'month,days,days_with_readings,consumption_kwh,energy_cost_eur,standing_charge_eur,total_cost_eur',
        '2025-01,31,2,30,7.5,31,38.5',
        '2025-02,28,0,0,0,28,28',
        '2025-03,1,1,5,1.25,1,2.25',
        'TOTAL,60,3,35,8.75,60,68.75',
        '',
      ].join('\r\n'),
    )
  })

  it('writes decimal quantities without binary floating-point tails', () => {
    const readings = [
      reading('2025-01-01T00:00:00Z', 0.1),
      reading('2025-01-02T00:00:00Z', 0.2),
    ]
    const summary = summarise(readings, tariff)
    expect(summary).not.toBeNull()

    const csv = monthlyReportCsv(monthlyTotals(readings, tariff), summary!, tariff)

    expect(csv).toContain('2025-01,2,2,0.3,0.075,2,2.075')
  })
})

describe('dailyReportCsv', () => {
  it('distinguishes a measured zero from a gap and charges standing on both', () => {
    const readings = [
      reading('2025-01-01T00:00:00Z', 0),
      reading('2025-01-03T00:00:00Z', 4),
    ]
    const csv = dailyReportCsv(dailyTotals(readings, tariff), tariff)

    expect(csv).toBe(
      [
        'date,readings,consumption_kwh,energy_cost_eur,standing_charge_eur,total_cost_eur',
        '2025-01-01,1,0,0,1,1',
        '2025-01-02,0,0,0,1,1',
        '2025-01-03,1,4,1,1,2',
        'TOTAL,2,4,1,3,4',
        '',
      ].join('\r\n'),
    )
  })

  it('prices only the days in the supplied window', () => {
    const days = dailyTotals(
      [reading('2025-01-01T00:00:00Z', 2), reading('2025-01-05T00:00:00Z', 2)],
      tariff,
    )
    const csv = dailyReportCsv(days.slice(-2), tariff)

    expect(csv).toBe(
      [
        'date,readings,consumption_kwh,energy_cost_eur,standing_charge_eur,total_cost_eur',
        '2025-01-04,0,0,0,1,1',
        '2025-01-05,1,2,0.5,1,1.5',
        'TOTAL,1,2,0.5,2,2.5',
        '',
      ].join('\r\n'),
    )
  })

  it('exports just the header when there are no days', () => {
    expect(dailyReportCsv([], tariff)).toBe(
      'date,readings,consumption_kwh,energy_cost_eur,standing_charge_eur,total_cost_eur\r\n',
    )
  })

  it('keeps enough precision for the daily costs to reconcile with the total', () => {
    const readings = Array.from({ length: 30 }, (_, index) =>
      reading(`2025-01-${String(index + 1).padStart(2, '0')}T00:00:00Z`, 10),
    )
    const rows = dailyReportCsv(dailyTotals(readings, DEFAULT_TARIFF), DEFAULT_TARIFF)
      .trimEnd()
      .split('\r\n')
      .slice(1)
      .map((row) => row.split(','))
    const total = rows.pop()

    expect(total).toEqual(['TOTAL', '30', '300', '74.58', '9.84', '84.42'])
    const standing = rows.reduce((sum, row) => sum + Number(row[4]), 0)
    const cost = rows.reduce((sum, row) => sum + Number(row[5]), 0)
    expect(standing).toBeCloseTo(9.84, 10)
    expect(cost).toBeCloseTo(84.42, 10)
  })
})
