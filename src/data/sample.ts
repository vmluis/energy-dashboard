import type { Reading } from '../types'

/**
 * A deterministic sample year of daily readings for a two-person household.
 * Winter is heavier (heating), summer lighter, weekends slightly above weekdays,
 * with a cold snap in January and a holiday week in July.
 */
export function createSampleYear(): Reading[] {
  const random = mulberry32(20250101)
  const readings: Reading[] = []

  for (let dayIndex = 0; dayIndex < 365; dayIndex += 1) {
    const date = new Date(Date.UTC(2025, 0, 1 + dayIndex))
    const weekday = date.getUTCDay()
    const season = Math.cos((2 * Math.PI * (dayIndex - 10)) / 365)
    const weekend = weekday === 0 || weekday === 6 ? 1.4 : 0
    const noise = (random() - 0.5) * 2.2
    const coldSnap = dayIndex >= 8 && dayIndex <= 12 ? 7.5 : 0
    const holiday = dayIndex >= 186 && dayIndex <= 193 ? -2.6 : 0
    const kwh = 10.4 + 4.6 * season + weekend + noise + coldSnap + holiday

    readings.push({
      timestamp: date,
      kwh: Math.round(Math.max(3.2, kwh) * 10) / 10,
    })
  }

  return readings
}

function mulberry32(seed: number): () => number {
  let state = seed >>> 0

  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let value = state
    value = Math.imul(value ^ (value >>> 15), value | 1)
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61)
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296
  }
}
