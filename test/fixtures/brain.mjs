import { fixtureTime } from '../support.mjs'

export const minute = 60_000

export const midCharge = { charge: 50, gallons: 110, tank: 140, mixed: 118 }

export const sustainedDrawRows = [
  { ...midCharge, time: fixtureTime - 15 * minute, draw: 0 },
  { ...midCharge, time: fixtureTime - 10 * minute, draw: 0.5 },
  { ...midCharge, time: fixtureTime - 5 * minute, draw: 1.5 },
  { ...midCharge, time: fixtureTime, draw: 2 },
]

export const midChargeSnapshot = { TS: fixtureTime, SOC: 110, T1: 140, T2: 96, T10: 118, DF1: 0 }

export const openTankProperties = {
  data: {
    system_type: 'OPEN',
    tank: {
      primary: { volume: 119 },
      secondary: { volume: 0 },
      hot_water_reserve_gal: 64,
    },
  },
}
