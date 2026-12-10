import { describe, expect, it } from 'vitest'
import type { Reading, Tariff } from '../types'
import { costOf, monthlyTotals, summarise } from './energy'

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
    expect(summary?.averageKwhPerDay).toBe(2)
  })

  it('counts a calendar day once for the standing charge', () => {
    const summary = summarise(
      [reading('2025-01-01T08:00:00Z', 1), reading('2025-01-01T18:00:00Z', 1)],
      tariff,
    )

    expect(summary?.days).toBe(1)
    expect(summary?.standingCost).toBe(1)
  })

  it('returns null for an empty dataset', () => {
    expect(summarise([], tariff)).toBeNull()
  })

  it('computes cost from consumption, days and tariff', () => {
    expect(costOf(4, 2, tariff)).toBe(3)
  })
})

describe('monthlyTotals', () => {
  it('groups readings by month in order', () => {
    const months = monthlyTotals(
      [
        reading('2025-02-01T00:00:00Z', 5),
        reading('2025-01-10T00:00:00Z', 3),
        reading('2025-01-20T00:00:00Z', 4),
      ],
      tariff,
    )

    expect(months).toHaveLength(2)
    expect(months[0]).toMatchObject({ year: 2025, month: 0, kwh: 7, days: 2 })
    expect(months[0]?.cost).toBe(7 * 0.25 + 2)
    expect(months[1]).toMatchObject({ year: 2025, month: 1, kwh: 5, days: 1 })
  })
})
