import { useState } from 'react'
import type { FormEvent } from 'react'
import { formatRate } from '@vmluis/accessible-ui'
import { DEFAULT_TARIFF, MAX_TARIFF_RATE, parseTariff, tariffDraft } from '../lib/tariff'
import type { TariffDraft, TariffField } from '../lib/tariff'
import type { Tariff } from '../types'

interface TariffEditorProps {
  tariff: Tariff
  onChange: (tariff: Tariff) => void
}

export function TariffEditor({ tariff, onChange }: TariffEditorProps) {
  const [draft, setDraft] = useState<TariffDraft>(() => tariffDraft(tariff))
  const [errors, setErrors] = useState<Partial<Record<TariffField, string>>>({})
  const [status, setStatus] = useState('')

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const result = parseTariff(draft)

    if (!result.ok) {
      setErrors(result.errors)
      setStatus('')
      return
    }

    setErrors({})
    setStatus(
      `Tariff applied: ${formatRate(result.tariff.energyPerKwh)} per kWh and ${formatRate(result.tariff.standingChargePerDay)} per day.`,
    )
    onChange(result.tariff)
  }

  function restoreDefault() {
    setDraft(tariffDraft(DEFAULT_TARIFF))
    setErrors({})
    setStatus('Default tariff restored.')
    onChange(DEFAULT_TARIFF)
  }

  function update(field: TariffField, value: string) {
    setDraft((current) => ({ ...current, [field]: value }))
    setStatus('')
    setErrors((current) => {
      if (current[field] === undefined) {
        return current
      }

      const next = { ...current }
      delete next[field]
      return next
    })
  }

  return (
    <details className="tariff" open>
      <summary>Edit tariff</summary>
      <form className="tariff__form" aria-label="Tariff" onSubmit={handleSubmit} noValidate>
        <div className="tariff__field">
          <label htmlFor="tariff-energy">Energy rate (€ per kWh)</label>
          <input
            id="tariff-energy"
            type="number"
            inputMode="decimal"
            min="0"
            max={MAX_TARIFF_RATE}
            step="any"
            required
            value={draft.energyPerKwh}
            onChange={(event) => update('energyPerKwh', event.currentTarget.value)}
            aria-invalid={errors.energyPerKwh !== undefined ? true : undefined}
            aria-describedby={errors.energyPerKwh !== undefined ? 'tariff-energy-error' : undefined}
          />
          {errors.energyPerKwh !== undefined && (
            <p id="tariff-energy-error" className="field-error" role="alert">
              {errors.energyPerKwh}
            </p>
          )}
        </div>

        <div className="tariff__field">
          <label htmlFor="tariff-standing">Standing charge (€ per day)</label>
          <input
            id="tariff-standing"
            type="number"
            inputMode="decimal"
            min="0"
            max={MAX_TARIFF_RATE}
            step="any"
            required
            value={draft.standingChargePerDay}
            onChange={(event) => update('standingChargePerDay', event.currentTarget.value)}
            aria-invalid={errors.standingChargePerDay !== undefined ? true : undefined}
            aria-describedby={
              errors.standingChargePerDay !== undefined ? 'tariff-standing-error' : undefined
            }
          />
          {errors.standingChargePerDay !== undefined && (
            <p id="tariff-standing-error" className="field-error" role="alert">
              {errors.standingChargePerDay}
            </p>
          )}
        </div>

        <div className="tariff__actions">
          <button type="submit" className="button button--primary">
            Apply tariff
          </button>
          <button type="button" className="button button--ghost" onClick={restoreDefault}>
            Restore default
          </button>
        </div>
        <p className="form-status" role="status">
          {status}
        </p>
      </form>
    </details>
  )
}
