const kwhFormatter = new Intl.NumberFormat('en-GB', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
})

const wholeNumberFormatter = new Intl.NumberFormat('en-GB', {
  maximumFractionDigits: 0,
})

const currencyFormatter = new Intl.NumberFormat('en-IE', {
  style: 'currency',
  currency: 'EUR',
})

const rateFormatter = new Intl.NumberFormat('en-IE', {
  style: 'currency',
  currency: 'EUR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 4,
})

const dateFormatter = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
})

const monthFormatter = new Intl.DateTimeFormat('en-GB', {
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
})

const shortDateFormatter = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
})

export function formatKwh(value: number): string {
  return `${kwhFormatter.format(value)} kWh`
}

export function formatNumber(value: number): string {
  return wholeNumberFormatter.format(value)
}

export function formatCurrency(value: number): string {
  return currencyFormatter.format(value)
}

export function formatRate(value: number): string {
  return rateFormatter.format(value)
}

export function formatDate(value: Date): string {
  return dateFormatter.format(value)
}

export function formatShortDate(value: Date): string {
  return shortDateFormatter.format(value)
}

export function formatMonth(year: number, month: number): string {
  return monthFormatter.format(new Date(Date.UTC(year, month, 1, 12)))
}
