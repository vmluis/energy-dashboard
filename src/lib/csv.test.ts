import { describe, expect, it } from 'vitest'
import { CsvParseError, parseReadingsCsv } from './csv'

describe('parseReadingsCsv', () => {
  it('parses an ISO timestamp header with decimal consumption', () => {
    const readings = parseReadingsCsv(
      ['timestamp,kwh', '2025-01-01T00:00:00Z,9.4', '2025-01-02T00:00:00Z,10.1'].join('\n'),
    )

    expect(readings).toHaveLength(2)
    expect(readings[0]?.kwh).toBe(9.4)
    expect(readings[0]?.timestamp.toISOString()).toBe('2025-01-01T00:00:00.000Z')
  })

  it('accepts semicolon separators with comma decimals', () => {
    const readings = parseReadingsCsv(
      ['date;consumption', '2025-02-01;12,5', '2025-02-02;8,25'].join('\n'),
    )

    expect(readings.map((reading) => reading.kwh)).toEqual([12.5, 8.25])
  })

  it('ignores blank lines, comments and a byte order mark', () => {
    const readings = parseReadingsCsv(
      ['\uFEFFtimestamp,kwh', '', '# exported from the meter', '2025-03-01,4'].join('\n'),
    )

    expect(readings).toHaveLength(1)
  })

  it('reports a missing column with the header line', () => {
    expect(() => parseReadingsCsv('when,value\n2025-01-01,3')).toThrow(
      /Line 1: The header needs a timestamp column/,
    )
  })

  it('reports the line of a non-numeric reading', () => {
    expect(() => parseReadingsCsv('timestamp,kwh\n2025-01-01,oops')).toThrow(
      /Line 2: "oops" is not a number/,
    )
  })

  it('rejects negative consumption', () => {
    expect(() => parseReadingsCsv('timestamp,kwh\n2025-01-01,-2')).toThrow(/cannot be negative/)
  })

  it('reads a wall-clock timestamp without an offset as UTC', () => {
    const readings = parseReadingsCsv('timestamp,kwh\n2025-03-31T23:30:00,1')

    expect(readings[0]?.timestamp.toISOString()).toBe('2025-03-31T23:30:00.000Z')
  })

  it('rejects a row with more cells than the header', () => {
    expect(() => parseReadingsCsv('timestamp,kwh\n2025-01-01,9,4')).toThrow(
      /more cells than the header/,
    )
  })

  it('rejects an unclosed quoted field', () => {
    expect(() => parseReadingsCsv('timestamp,kwh\n2025-01-01,"9.4')).toThrow(
      /quoted field is not closed/,
    )
  })

  it('accepts an epoch timestamp as the first reading', () => {
    const readings = parseReadingsCsv('timestamp,kwh\n1970-01-01T00:00:00Z,1')

    expect(readings[0]?.kwh).toBe(1)
  })

  it('rejects a repeated timestamp', () => {
    expect(() => parseReadingsCsv('timestamp,kwh\n2025-01-01,1\n2025-01-01,2')).toThrow(
      /Line 3: This timestamp is repeated/,
    )
  })

  it('rejects readings that are out of order', () => {
    expect(() =>
      parseReadingsCsv('timestamp,kwh\n2025-01-02,9\n2025-01-01,8'),
    ).toThrow(/oldest to newest/)
  })

  it('rejects impossible calendar dates', () => {
    expect(() => parseReadingsCsv('timestamp,kwh\n2025-02-30,9')).toThrow(/not a real calendar date/)
  })

  it('rejects an empty file and a header without readings', () => {
    expect(() => parseReadingsCsv('   ')).toThrow(CsvParseError)
    expect(() => parseReadingsCsv('timestamp,kwh')).toThrow(/header but no readings/)
  })

  it('rejects conversational dates that are not ISO 8601', () => {
    expect(() => parseReadingsCsv('timestamp,kwh\n01/02/2025,9')).toThrow(/ISO 8601/)
  })

  it('rejects readings that span more than ten years', () => {
    expect(() =>
      parseReadingsCsv('timestamp,kwh\n2000-01-01,1\n2020-01-01,1'),
    ).toThrow(/covers up to 10 years/)
  })

  it('rejects consumption above the supported range or too small to represent', () => {
    expect(() => parseReadingsCsv('timestamp,kwh\n2025-01-01,1000001')).toThrow(
      /Line 2: Consumption above 1,000,000 kWh/,
    )
    expect(() => parseReadingsCsv('timestamp,kwh\n2025-01-01,1e-399')).toThrow(
      /Line 2: "1e-399" is too small to represent\./,
    )
    expect(parseReadingsCsv('timestamp,kwh\n2025-01-01,0e-399')[0]?.kwh).toBe(0)
  })

  it('accepts decimal and scientific consumption values', () => {
    const readings = parseReadingsCsv(
      ['timestamp,kwh', '2025-01-01,1e3', '2025-01-02,.5', '2025-01-03,5.'].join('\n'),
    )

    expect(readings.map((reading) => reading.kwh)).toEqual([1000, 0.5, 5])
  })

  it('rejects radix-prefixed literals that Number would otherwise accept', () => {
    for (const raw of ['0x10', '0b10', '0o10']) {
      expect(() => parseReadingsCsv(`timestamp,kwh\n2025-01-01,${raw}`)).toThrow(
        new RegExp(`Line 2: "${raw}" is not a number\\.`),
      )
    }
  })
})
