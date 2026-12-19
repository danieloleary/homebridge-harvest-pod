// Synthetic logger observations at the usual five-minute cadence. The
// repeating charge curve has a morning refill and an evening idle coast.
export const comfortTime = Date.UTC(2026, 0, 5, 2) // 6 pm Pacific
export const comfortMidnight = Date.UTC(2026, 0, 4, 8)
const hour = 3_600_000
export const capacity = 119 * 1.84

function gallonsAt(h) {
  if (h <= 5) return 90 - 8 * h
  if (h < 6) return 50
  if (h <= 9) return 50 + (h - 6) * 50
  if (h <= 16) return 200 - (h - 9) * 10 / 7
  if (h <= 18) return 190 + (capacity * 0.79 - 190) * (h - 16) / 2
  return capacity * 0.79 + (90 - capacity * 0.79) * (h - 18) / 6
}

export function comfortRows(days = 3) {
  return Array.from({ length: days * 288 + 217 }, (_, index) => {
    const h = index % 288 / 12
    const gallons = gallonsAt(h)
    return {
      time: comfortMidnight - days * 24 * hour + index * hour / 12,
      gallons, charge: Math.round(100 * gallons / capacity),
      power: h >= 6 && h < 9 ? 1000 : 1,
      draw: h === 20 ? 4 : 0, tank: 145, mixed: 110,
      call: 'off', circulation: 0,
    }
  })
}
