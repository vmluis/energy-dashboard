import { describe, expect, it } from 'vitest'
import {
  formatCurrency,
  formatDate,
  formatKwh,
  formatMonth,
  formatNumber,
  formatRate,
  formatShortDate,
} from './format'

describe('formatting', () => {
  it('formats consumption with one decimal and a unit', () => {
    expect(formatKwh(1234.56)).toBe('1,234.6 kWh')
  })

  it('formats currency in euros', () => {
    expect(formatCurrency(12.5)).toBe('€12.50')
  })

  it('formats counts without decimals', () => {
    expect(formatNumber(1234.6)).toBe('1,235')
  })

  it('keeps the precision of tariff rates', () => {
    expect(formatRate(0.2486)).toBe('€0.2486')
    expect(formatRate(0.328)).toBe('€0.328')
  })

  it('formats dates and months in English', () => {
    expect(formatDate(new Date('2025-01-01T12:00:00Z'))).toBe('1 Jan 2025')
    expect(formatMonth(2025, 6)).toBe('July 2025')
    expect(formatShortDate(new Date('2025-01-01T12:00:00Z'))).toBe('1 Jan')
  })
})
