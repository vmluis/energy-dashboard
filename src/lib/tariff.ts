import type { Tariff } from '../types'

export const DEFAULT_TARIFF: Tariff = {
  energyPerKwh: 0.2486,
  standingChargePerDay: 0.328,
}

/** Upper bound for either tariff rate, in euros per unit (kWh or day). */
export const MAX_TARIFF_RATE = 10

/** Rates are typed as decimals with at most this many fractional digits. */
export const MAX_TARIFF_DECIMALS = 4

const DECIMAL_RATE = new RegExp(
  String.raw`^(?:\d+(?:\.\d{0,${MAX_TARIFF_DECIMALS}})?|\.\d{1,${MAX_TARIFF_DECIMALS}})$`,
)

export interface TariffDraft {
  energyPerKwh: string
  standingChargePerDay: string
}

export type TariffField = keyof TariffDraft

export type TariffValidation =
  | { ok: true; tariff: Tariff }
  | { ok: false; errors: Partial<Record<TariffField, string>> }

export function tariffDraft(tariff: Tariff): TariffDraft {
  return {
    energyPerKwh: String(tariff.energyPerKwh),
    standingChargePerDay: String(tariff.standingChargePerDay),
  }
}

export function parseTariff(draft: TariffDraft): TariffValidation {
  const errors: Partial<Record<TariffField, string>> = {}
  const energy = parseRate(draft.energyPerKwh)
  const standing = parseRate(draft.standingChargePerDay)

  if (energy === null) {
    errors.energyPerKwh = `Enter an energy rate from 0 to ${MAX_TARIFF_RATE} with up to ${MAX_TARIFF_DECIMALS} decimal places.`
  }

  if (standing === null) {
    errors.standingChargePerDay = `Enter a standing charge from 0 to ${MAX_TARIFF_RATE} with up to ${MAX_TARIFF_DECIMALS} decimal places.`
  }

  if (energy === null || standing === null) {
    return { ok: false, errors }
  }

  return { ok: true, tariff: { energyPerKwh: energy, standingChargePerDay: standing } }
}

function parseRate(value: string): number | null {
  const trimmed = value.trim()

  if (!DECIMAL_RATE.test(trimmed)) {
    return null
  }

  const parsed = Number(trimmed)

  return Number.isFinite(parsed) && parsed >= 0 && parsed <= MAX_TARIFF_RATE ? parsed : null
}
