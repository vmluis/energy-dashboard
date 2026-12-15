import { describe, expect, it } from 'vitest'
import {
  formatCurrency,
  formatDate,
  formatKwh,
  formatMonth,
  formatNumber,
  formatPercent,
  formatRate,
  formatShortDate,
  formatSignedCurrency,
  formatSignedKwh,
  formatSignedNumber,
  formatSignedPercent,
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

  it('formats signed changes', () => {
    expect(formatPercent(0.084)).toBe('8.4%')
    expect(formatSignedKwh(2.4)).toBe('+2.4 kWh')
    expect(formatSignedKwh(-2.4)).toBe('−2.4 kWh')
    expect(formatSignedCurrency(3.2)).toBe('+€3.20')
    expect(formatSignedCurrency(-3.2)).toBe('−€3.20')
    expect(formatSignedPercent(0.084)).toBe('+8.4%')
    expect(formatSignedPercent(-0.084)).toBe('−8.4%')
    expect(formatSignedNumber(3)).toBe('+3')
    expect(formatSignedNumber(-3)).toBe('−3')
  })
})
