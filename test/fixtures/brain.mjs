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

export const familyTime = Date.UTC(2026, 0, 5, 2) // January 4 at 6 p.m. Pacific.
const day = 24 * 60 * minute
const familyMidnight = familyTime + 6 * 60 * minute

export function sampledEvening(daysAgo, gallons) {
  const start = familyMidnight - daysAgo * day - 8 * 60 * minute
  return Array.from({ length: 97 }, (_, index) => ({
    ...midCharge,
    time: start + index * 5 * minute,
    // Put a large early draw before the current charge reading's matching time.
    draw: index === 12 ? 10 : index === 36 ? gallons / 5 : 0,
  }))
}

export const familyRows = [
  ...sampledEvening(3, 35), ...sampledEvening(2, 30), ...sampledEvening(1, 40),
  { ...midCharge, time: familyTime - 15 * minute, draw: 0 },
  { ...midCharge, time: familyTime - 10 * minute, draw: 3 },
  { ...midCharge, time: familyTime - 5 * minute, draw: 3 },
  { ...midCharge, time: familyTime, draw: 3 },
]

export const familyCapacitySentence = "I'd budget for an estimated 5 showers or 1 shared bath. After one shared bath, I'd have room for an estimated 2 showers. I've got about 50 gallons above the 60-gallon estimated default reserve. I use estimates of 10 gallons per shower and 30 gallons per shared bath. I'm less certain because I'm assuming the reserve."
export const familyForecastSentence = "Yes, I estimate we'll have our reserve tucked away when the assumed EV2-A cheap window opens at midnight Pacific. I've got 110 gallons in the tank and a 60-gallon estimated default reserve. From 3 sampled evenings, I'd expect up to 40 gallons of hot water use, assuming similar use and no space heating or standby losses."
