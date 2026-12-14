import type { Tariff } from '../types'

export const DEFAULT_TARIFF: Tariff = {
  energyPerKwh: 0.2486,
  standingChargePerDay: 0.328,
}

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
    errors.energyPerKwh = 'Enter an energy rate of zero or more.'
  }

  if (standing === null) {
    errors.standingChargePerDay = 'Enter a standing charge of zero or more.'
  }

  if (energy === null || standing === null) {
    return { ok: false, errors }
  }

  return { ok: true, tariff: { energyPerKwh: energy, standingChargePerDay: standing } }
}

function parseRate(value: string): number | null {
  const trimmed = value.trim()

  if (trimmed === '') {
    return null
  }

  const parsed = Number(trimmed)

  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null
}
