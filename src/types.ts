export interface Reading {
  timestamp: Date
  kwh: number
}

export interface Tariff {
  energyPerKwh: number
  standingChargePerDay: number
}
