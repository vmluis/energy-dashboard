import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { dailyTotals, dayNumber } from '../lib/energy'
import { DailyChart } from './DailyChart'

const tariff = { energyPerKwh: 0.25, standingChargePerDay: 1 }

describe('DailyChart', () => {
  it('labels every axis slot even when the edge days have no readings', () => {
    const days = dailyTotals(
      [
        { timestamp: new Date('2025-01-02T00:00:00Z'), kwh: 4 },
        { timestamp: new Date('2025-01-04T00:00:00Z'), kwh: 6 },
      ],
      tariff,
    )

    render(
      <DailyChart
        days={days}
        start={dayNumber(new Date('2025-01-01T00:00:00Z'))}
        span={5}
        label="Test chart"
      />,
    )

    screen.getByRole('img', { name: 'Test chart' })
    for (const label of ['1 Jan', '2 Jan', '3 Jan', '4 Jan', '5 Jan']) {
      screen.getByText(label)
    }
    expect(document.querySelectorAll('.chart__bar')).toHaveLength(2)
    expect(document.querySelectorAll('.chart__slot')).toHaveLength(5)
  })
})
