import { describe, expect, it } from 'vitest'
import type { Reading, Tariff } from '../types'
import { costOf, dailyTotals, lastDays, monthlyTotals, summarise } from './energy'

const tariff: Tariff = { energyPerKwh: 0.25, standingChargePerDay: 1 }

function reading(iso: string, kwh: number): Reading {
  return { timestamp: new Date(iso), kwh }
}

describe('summarise', () => {
  it('totals consumption, energy cost and standing charge per day', () => {
    const summary = summarise(
      [reading('2025-01-01T00:00:00Z', 2), reading('2025-01-02T00:00:00Z', 2)],
      tariff,
    )

    expect(summary).not.toBeNull()
    expect(summary?.totalKwh).toBe(4)
    expect(summary?.energyCost).toBe(1)
    expect(summary?.standingCost).toBe(2)
    expect(summary?.totalCost).toBe(3)
    expect(summary?.days).toBe(2)
    expect(summary?.readingDays).toBe(2)
    expect(summary?.averageKwhPerDay).toBe(2)
  })

  it('counts a calendar day once for the standing charge', () => {
    const summary = summarise(
      [reading('2025-01-01T08:00:00Z', 1), reading('2025-01-01T18:00:00Z', 1)],
      tariff,
    )

    expect(summary?.days).toBe(1)
    expect(summary?.readingDays).toBe(1)
    expect(summary?.standingCost).toBe(1)
  })

  it('charges every elapsed day when readings are sparse', () => {
    const summary = summarise(
      [reading('2025-01-01T00:00:00Z', 2), reading('2025-01-05T00:00:00Z', 2)],
      tariff,
    )

    expect(summary?.days).toBe(5)
    expect(summary?.readingDays).toBe(2)
    expect(summary?.standingCost).toBe(5)
    expect(summary?.averageKwhPerDay).toBe(2)
  })

  it('returns null for an empty dataset', () => {
    expect(summarise([], tariff)).toBeNull()
  })

  it('computes cost from consumption, days and tariff', () => {
    expect(costOf(4, 2, tariff)).toBe(3)
  })
})

describe('monthlyTotals', () => {
  it('groups readings by month and prices elapsed days', () => {
    const months = monthlyTotals(
      [
        reading('2025-01-10T00:00:00Z', 3),
        reading('2025-01-20T00:00:00Z', 4),
        reading('2025-02-01T00:00:00Z', 5),
      ],
      tariff,
    )

    expect(months).toHaveLength(2)
    expect(months[0]).toMatchObject({ year: 2025, month: 0, kwh: 7, days: 22, readingDays: 2 })
    expect(months[0]?.cost).toBe(7 * 0.25 + 22)
    expect(months[1]).toMatchObject({ year: 2025, month: 1, kwh: 5, days: 1, readingDays: 1 })
  })

  it('keeps a month without readings for its standing charge', () => {
    const months = monthlyTotals(
      [reading('2025-01-31T00:00:00Z', 1), reading('2025-03-01T00:00:00Z', 1)],
      tariff,
    )

    expect(months).toHaveLength(3)
    expect(months[1]).toMatchObject({ year: 2025, month: 1, kwh: 0, days: 28, readingDays: 0 })
    expect(months[1]?.cost).toBe(28)
  })
})

describe('dailyTotals', () => {
  it('aggregates readings on the same day and sorts by date', () => {
    const days = dailyTotals(
      [
        reading('2025-01-02T08:00:00Z', 1.5),
        reading('2025-01-01T00:00:00Z', 3),
        reading('2025-01-02T20:00:00Z', 2.5),
      ],
      tariff,
    )

    expect(days.map((day) => day.day)).toEqual(['2025-01-01', '2025-01-02'])
    expect(days[1]).toMatchObject({ kwh: 4, readings: 2 })
    expect(days[1]?.cost).toBe(4 * 0.25 + 1)
  })
})

describe('lastDays', () => {
  const days = dailyTotals(
    [
      reading('2025-01-01T00:00:00Z', 1),
      reading('2025-01-10T00:00:00Z', 1),
      reading('2025-01-20T00:00:00Z', 1),
    ],
    tariff,
  )

  it('keeps the last N calendar days, gaps included', () => {
    expect(lastDays(days, 7).map((day) => day.day)).toEqual(['2025-01-20'])
    expect(lastDays(days, 11).map((day) => day.day)).toEqual(['2025-01-10', '2025-01-20'])
  })

  it('returns everything for the full range or a window wider than the data', () => {
    expect(lastDays(days, 'all')).toHaveLength(3)
    expect(lastDays(days, 400)).toHaveLength(3)
  })
})
