const STORAGE_FLOOR_F = 140
const DELIVERY_CEILING_F = 120

// Storage and mixed delivery are different measurements. These thresholds
// flag observations for review. A probe reading cannot verify a setpoint,
// a fixture's temperature, or Legionella control throughout the system.
export function temperatureSafety(meta, tankF, mixedF) {
  const compareReading = (reading, compare) =>
    meta.status === 'fresh' && Number.isFinite(reading) ? compare(reading) : null
  const tankAtOrBelowFloor = compareReading(tankF, (value) => value <= STORAGE_FLOOR_F)
  const mixedAboveCeiling = compareReading(mixedF, (value) => value > DELIVERY_CEILING_F)
  const notes = []
  if (tankAtOrBelowFloor) notes.push(`My tank reading is at or below ${STORAGE_FLOOR_F} degrees Fahrenheit.`)
  if (mixedAboveCeiling) notes.push(`My mixed-water reading is above ${DELIVERY_CEILING_F} degrees Fahrenheit.`)
  notes.push(`To help control Legionella, stored water should stay above ${STORAGE_FLOOR_F} degrees Fahrenheit.`,
    `To reduce the risk of scalding, water at the tap should be no hotter than ${DELIVERY_CEILING_F} degrees Fahrenheit. Water can still burn at that temperature.`)
  return {
    storage_floor_f: STORAGE_FLOOR_F,
    delivery_ceiling_f: DELIVERY_CEILING_F,
    tank_at_or_below_floor: tankAtOrBelowFloor,
    mixed_above_ceiling: mixedAboveCeiling,
    sentence: notes.join(' '),
  }
}
