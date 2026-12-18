import { formatNumber, formatShortDate } from '@vmluis/accessible-ui'
import type { DayTotal } from '../lib/energy'
import { dayNumber } from '../lib/energy'

const DAY_MS = 86_400_000

interface DailyChartProps {
  days: readonly DayTotal[]
  /** Day number of the first slot in the window. */
  start: number
  /** Number of calendar days covered by the chart, gaps included. */
  span: number
  /** Accessible name; the chart itself is presentational. */
  label: string
}

/**
 * Bar chart built from the layout engine: one column per calendar day, height
 * proportional to consumption. Days without a reading keep their slot and stay
 * empty, so gaps are visible instead of being drawn as zero consumption.
 */
export function DailyChart({ days, start, span, label }: DailyChartProps) {
  const { max, ticks } = yAxis(peakOf(days))
  const byDay = new Map(days.map((entry) => [dayNumber(entry.date), entry]))
  const peak = days.reduce<DayTotal | null>(
    (best, entry) => (best === null || entry.kwh > best.kwh ? entry : best),
    null,
  )

  const slots = Array.from({ length: span }, (_, index) => index)
  const labelIndices = new Set(xLabelIndices(span))

  return (
    <div className="chart" role="img" aria-label={label}>
      <div className="chart__axis" aria-hidden="true">
        {ticks.map((tick) => (
          <span key={tick} className="chart__tick" style={{ bottom: `${(tick / max) * 100}%` }}>
            {formatNumber(tick)}
          </span>
        ))}
      </div>

      <div className="chart__plot">
        {ticks.map((tick) =>
          tick === 0 ? null : (
            <span
              key={tick}
              className="chart__gridline"
              style={{ bottom: `${(tick / max) * 100}%` }}
              aria-hidden="true"
            />
          ),
        )}

        <div className="chart__bars">
          {slots.map((index) => {
            const entry = byDay.get(start + index)

            if (entry === undefined || entry.readings === 0) {
              return <span key={index} className="chart__slot" aria-hidden="true" />
            }

            const height = Math.max((entry.kwh / max) * 100, 0.6)
            const isPeak = peak !== null && entry.kwh === peak.kwh && peak.kwh > 0

            return (
              <span key={index} className="chart__slot">
                <span
                  className={`chart__bar${isPeak ? ' chart__bar--peak' : ''}`}
                  style={{ height: `${height}%` }}
                  title={`${formatShortDate(entry.date)}: ${entry.kwh.toFixed(1)} kWh`}
                />
              </span>
            )
          })}
        </div>
      </div>

      <div className="chart__x" aria-hidden="true">
        {slots.map((index) => {
          if (!labelIndices.has(index)) {
            return null
          }

          const edge = index === 0 ? ' chart__x-label--start' : index === span - 1 ? ' chart__x-label--end' : ''

          return (
            <span
              key={index}
              className={`chart__x-label${edge}`}
              style={{ left: `${((index + 0.5) / span) * 100}%` }}
            >
              {formatShortDate(new Date((start + index) * DAY_MS))}
            </span>
          )
        })}
      </div>
    </div>
  )
}

function peakOf(days: readonly DayTotal[]): number {
  return days.reduce((best, entry) => Math.max(best, entry.kwh), 0)
}

/** Round the axis to a readable step with at most six gridlines. */
function yAxis(peak: number): { max: number; ticks: number[] } {
  const rough = Number.isFinite(peak) && peak > 0 ? Math.max(peak, 1) : 1
  const magnitude = 10 ** Math.floor(Math.log10(rough / 4))
  const step =
    [1, 2, 2.5, 5, 10].map((factor) => factor * magnitude).find((candidate) => rough / candidate <= 6) ??
    10 * magnitude
  const max = Math.ceil(rough / step) * step

  if (!Number.isFinite(max) || max <= 0) {
    return { max: 1, ticks: [0, 1] }
  }

  const ticks: number[] = []

  for (let value = 0; value <= max + step / 1000; value += step) {
    ticks.push(Number(value.toFixed(6)))
  }

  return { max, ticks }
}

/** Up to five evenly spread slots, always including the first and the last. */
function xLabelIndices(span: number): number[] {
  const count = Math.min(span, 5)

  if (count <= 1) {
    return [0]
  }

  return [...new Set(Array.from({ length: count }, (_, index) => Math.round((index * (span - 1)) / (count - 1))))]
}
