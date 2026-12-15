import { describe, expect, it } from 'vitest'
import type { Reading, Tariff } from '../types'
import {
  anomalyNotes,
  costBreakdown,
  costOf,
  dailyTotals,
  defaultPeriods,
  lastDays,
  monthlyTotals,
  parseDayKey,
  periodSummary,
  summarise,
} from './energy'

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

  it('breaks cost into energy and standing charge', () => {
    expect(costBreakdown(4, 2, tariff)).toEqual({
      energyCost: 1,
      standingCost: 2,
      totalCost: 3,
    })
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

  it('fills calendar gaps and charges the standing charge on every elapsed day', () => {
    const readings = [
      reading('2025-01-01T00:00:00Z', 2),
      reading('2025-01-04T00:00:00Z', 4),
    ]
    const days = dailyTotals(readings, tariff)

    expect(days.map((day) => day.day)).toEqual([
      '2025-01-01',
      '2025-01-02',
      '2025-01-03',
      '2025-01-04',
    ])
    expect(days[1]).toMatchObject({ kwh: 0, readings: 0 })
    expect(days[1]?.cost).toBe(1)
    expect(days.reduce((total, day) => total + day.cost, 0)).toBe(5.5)
    expect(days.reduce((total, day) => total + day.cost, 0)).toBe(
      summarise(readings, tariff)?.totalCost,
    )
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
    expect(lastDays(days, 7).map((day) => day.day)).toEqual([
      '2025-01-14',
      '2025-01-15',
      '2025-01-16',
      '2025-01-17',
      '2025-01-18',
      '2025-01-19',
      '2025-01-20',
    ])
    expect(lastDays(days, 11).map((day) => day.day)).toEqual([
      '2025-01-10',
      '2025-01-11',
      '2025-01-12',
      '2025-01-13',
      '2025-01-14',
      '2025-01-15',
      '2025-01-16',
      '2025-01-17',
      '2025-01-18',
      '2025-01-19',
      '2025-01-20',
    ])
  })

  it('returns everything for the full range or a window wider than the data', () => {
    expect(lastDays(days, 'all')).toHaveLength(20)
    expect(lastDays(days, 400)).toHaveLength(20)
  })
})

describe('anomalyNotes', () => {
  it('flags days a third above or below their monthly median', () => {
    const readings = [
      reading('2025-01-01T00:00:00Z', 10),
      reading('2025-01-02T00:00:00Z', 10),
      reading('2025-01-03T00:00:00Z', 10),
      reading('2025-01-04T00:00:00Z', 20),
      reading('2025-01-05T00:00:00Z', 4),
      reading('2025-02-01T00:00:00Z', 20),
      reading('2025-02-02T00:00:00Z', 20),
      reading('2025-02-03T00:00:00Z', 20),
    ]
    const notes = anomalyNotes(dailyTotals(readings, tariff))

    expect(notes.map((note) => note.day)).toEqual(['2025-01-04', '2025-01-05'])
    expect(notes[0]).toMatchObject({ kwh: 20, baseline: 10, direction: 'high', change: 1 })
    expect(notes[1]).toMatchObject({ kwh: 4, baseline: 10, direction: 'low', change: -0.6 })
  })

  it('ignores gap days and months whose median is zero', () => {
    const empty = dailyTotals(
      [
        reading('2025-01-01T00:00:00Z', 0),
        reading('2025-01-03T00:00:00Z', 0),
      ],
      tariff,
    )

    expect(anomalyNotes(empty)).toEqual([])
    expect(anomalyNotes([])).toEqual([])
  })
})

describe('periodSummary', () => {
  const readings = [
    reading('2025-01-01T08:00:00Z', 2),
    reading('2025-01-02T08:00:00Z', 3),
    reading('2025-01-04T08:00:00Z', 5),
  ]

  it('prices a period with the same cost model as the summary', () => {
    const summary = periodSummary(readings, tariff, { start: '2025-01-01', end: '2025-01-03' })

    expect(summary).not.toBeNull()
    expect(summary?.totalKwh).toBe(5)
    expect(summary?.energyCost).toBe(1.25)
    expect(summary?.standingCost).toBe(3)
    expect(summary?.totalCost).toBe(4.25)
    expect(summary?.days).toBe(3)
    expect(summary?.readingDays).toBe(2)
    expect(summary?.averageKwhPerDay).toBe(2.5)
  })

  it('clips the period to the readings coverage', () => {
    const summary = periodSummary(readings, tariff, {
      start: '2024-12-25',
      end: '2025-01-02',
    })

    expect(summary?.start.toISOString().slice(0, 10)).toBe('2025-01-01')
    expect(summary?.end.toISOString().slice(0, 10)).toBe('2025-01-02')
    expect(summary?.days).toBe(2)
    expect(summary?.totalKwh).toBe(5)
  })

  it('keeps a gap inside the period for the standing charge', () => {
    const summary = periodSummary(readings, tariff, { start: '2025-01-02', end: '2025-01-04' })

    expect(summary?.days).toBe(3)
    expect(summary?.readingDays).toBe(2)
    expect(summary?.standingCost).toBe(3)
  })

  it('handles a period inside coverage with no readings', () => {
    const summary = periodSummary(readings, tariff, { start: '2025-01-03', end: '2025-01-03' })

    expect(summary?.totalKwh).toBe(0)
    expect(summary?.readingDays).toBe(0)
    expect(summary?.averageKwhPerDay).toBeNull()
    expect(summary?.standingCost).toBe(1)
  })

  it('returns null for reversed, outside or empty periods', () => {
    expect(periodSummary(readings, tariff, { start: '2025-01-03', end: '2025-01-02' })).toBeNull()
    expect(periodSummary(readings, tariff, { start: '2024-01-01', end: '2024-01-31' })).toBeNull()
    expect(periodSummary([], tariff, { start: '2025-01-01', end: '2025-01-02' })).toBeNull()
  })
})

describe('defaultPeriods', () => {
  it('uses the latest 30 days and the 30 before them', () => {
    const periods = defaultPeriods([
      reading('2025-01-01T00:00:00Z', 1),
      reading('2025-03-01T00:00:00Z', 1),
    ])

    expect(periods).toEqual({
      current: { start: '2025-01-31', end: '2025-03-01' },
      previous: { start: '2025-01-01', end: '2025-01-30' },
    })
  })

  it('splits a shorter range into two equal windows', () => {
    const periods = defaultPeriods([
      reading('2025-01-01T00:00:00Z', 1),
      reading('2025-01-05T00:00:00Z', 1),
    ])

    expect(periods).toEqual({
      current: { start: '2025-01-04', end: '2025-01-05' },
      previous: { start: '2025-01-02', end: '2025-01-03' },
    })
  })

  it('returns null when there is only one day or no data', () => {
    expect(defaultPeriods([reading('2025-01-01T00:00:00Z', 1)])).toBeNull()
    expect(defaultPeriods([])).toBeNull()
  })
})

describe('parseDayKey', () => {
  it('accepts real dates and rejects impossible or malformed ones', () => {
    expect(parseDayKey('2025-01-31')).toBeTypeOf('number')
    expect(parseDayKey('2024-02-29')).toBeTypeOf('number')
    expect(parseDayKey('2025-02-29')).toBeNull()
    expect(parseDayKey('31/01/2025')).toBeNull()
    expect(parseDayKey('')).toBeNull()
  })
})
