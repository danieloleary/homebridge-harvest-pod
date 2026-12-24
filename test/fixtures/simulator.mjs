// Synthetic telemetry only. This is a scripted, sample-and-hold water budget,
// not a physical Pod/controller model. All timestamps are fixed UTC instants.
export const sampleMs = 300_000
export const capacity = 218.9 // 119 physical gallons × 1.84 equivalents.
export const reserve = 60
export const morning = Date.UTC(2026, 0, 5, 19) // 11:00 Pacific.
export const coastStart = Date.UTC(2026, 0, 5, 23) // 15:00 Pacific.
export const properties = {
  data: { system_type: 'OPEN', tank: { primary: { volume: 119 }, hot_water_reserve_gal: reserve } },
}

const idle = {
  tank: 145, mixed: 115, outdoor: 45, draw: 0, power: 0, call: 'off', circulation: 0,
  air: 0, cooling: 0,
}

export function sample(time, gallons, fields = {}) {
  return {
    ...idle, time, gallons, rawGallons: gallons,
    // Normal rows have a coherent reported percentage. Tests can override it.
    charge: gallons === null ? null : Math.round(100 * Math.min(gallons, capacity) / capacity), ...fields,
  }
}

// Each phase describes a number of five-minute intervals with independent
// measured flow and charging/space-use rates in 110 °F equivalent gallons.
// The rate applies until the next sample. Temperatures and calls are scripted
// inputs because a gallon budget cannot predict a plumbing probe or thermostat.
export function simulate({ start, gallons, phases, final = {} }) {
  const rows = []
  let time = start
  for (const { intervals, chargePerHour = 0, spaceUsePerHour = 0, lossPerHour = 0, ...fields } of phases) {
    for (let i = 0; i < intervals; i++) {
      const row = sample(time, gallons, fields)
      rows.push(row)
      gallons = Math.max(0, Number((gallons + (chargePerHour - spaceUsePerHour - lossPerHour) / 12 - row.draw * 5).toFixed(8)))
      time += sampleMs
    }
  }
  rows.push(sample(time, gallons, final))
  return rows
}

export function nativeSnapshot(row) {
  const inlet = 55
  // Native DF1 measures tank-side flow. Encode mixed delivery flow using the
  // inverse ratio, then exercise the real native decoder's mixing correction.
  const rawFlow = row.draw === null ? null : row.draw === 0 ? 0
    : row.draw * (row.mixed - inlet) / (row.tank - inlet)
  return {
    TS: row.time, SOC: row.gallons, T1: row.tank, T2: inlet, T3: 120, T4: row.tank, T10: row.mixed,
    OUTDOOR_TEMP: row.outdoor, DF1: rawFlow, DF2: row.circulation === null ? null : row.circulation * 64 / 60,
    P1: row.power, P2: row.air, P6: row.cooling,
    DS: row.call === null ? 0 : 1, CALL: row.call === 'off' ? 0 : 1,
    HEATER_BOOST: row.call === 'heat stage 2',
  }
}
