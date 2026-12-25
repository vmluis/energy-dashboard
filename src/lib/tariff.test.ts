import { describe, expect, it } from 'vitest'
import { DEFAULT_TARIFF, parseTariff, tariffDraft } from './tariff'

describe('parseTariff', () => {
  it('accepts non-negative rates and trims whitespace', () => {
    expect(parseTariff({ energyPerKwh: ' 0.25 ', standingChargePerDay: '0' })).toEqual({
      ok: true,
      tariff: { energyPerKwh: 0.25, standingChargePerDay: 0 },
    })
  })

  it('rejects empty, negative and non-numeric values', () => {
    expect(
      parseTariff({ energyPerKwh: '', standingChargePerDay: '0.3' }),
    ).toMatchObject({ ok: false, errors: { energyPerKwh: expect.any(String) } })
    expect(
      parseTariff({ energyPerKwh: '-1', standingChargePerDay: '0.3' }),
    ).toMatchObject({ ok: false, errors: { energyPerKwh: expect.any(String) } })
    expect(
      parseTariff({ energyPerKwh: '0.2', standingChargePerDay: 'abc' }),
    ).toMatchObject({ ok: false, errors: { standingChargePerDay: expect.any(String) } })
  })

  it('accepts zero, the upper bound and four decimal places', () => {
    expect(parseTariff({ energyPerKwh: '10', standingChargePerDay: '0.0001' })).toEqual({
      ok: true,
      tariff: { energyPerKwh: 10, standingChargePerDay: 0.0001 },
    })
    expect(parseTariff({ energyPerKwh: '.5', standingChargePerDay: '10.0000' })).toEqual({
      ok: true,
      tariff: { energyPerKwh: 0.5, standingChargePerDay: 10 },
    })
  })

  it('rejects rates with more than four decimals or values outside the range', () => {
    for (const value of ['0.12345', '10.0001', '11', '999999999999999999999', '1e-2', '1e1']) {
      const result = parseTariff({ energyPerKwh: value, standingChargePerDay: '0.3' })
      expect(result).toMatchObject({
        ok: false,
        errors: { energyPerKwh: 'Enter an energy rate from 0 to 10 with up to 4 decimal places.' },
      })
      expect(result).not.toHaveProperty('tariff')
    }

    expect(parseTariff({ energyPerKwh: '0.25', standingChargePerDay: '10.00001' })).toMatchObject({
      ok: false,
      errors: {
        standingChargePerDay: 'Enter a standing charge from 0 to 10 with up to 4 decimal places.',
      },
    })
  })

  it('round-trips the default tariff through the draft', () => {
    expect(parseTariff(tariffDraft(DEFAULT_TARIFF))).toEqual({
      ok: true,
      tariff: DEFAULT_TARIFF,
    })
  })
})
