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

  it('round-trips the default tariff through the draft', () => {
    expect(parseTariff(tariffDraft(DEFAULT_TARIFF))).toEqual({
      ok: true,
      tariff: DEFAULT_TARIFF,
    })
  })
})
