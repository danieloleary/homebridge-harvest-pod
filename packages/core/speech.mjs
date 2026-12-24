import { isDraw } from './flow.mjs'

export const flowIdentitySentence = "I read water flow and can't tell who's using it."

// Round only for speech. Decisions and reported measurements keep their precision.
export function quantity(value, unit, places = 0) {
  const count = places ? Number(value.toFixed(places)) : Math.round(value)
  if (value > 0 && !count) return `less than one ${unit}`
  return `${count} ${unit}${count === 1 ? '' : 's'}`
}

export function duration(seconds) {
  if (seconds < 59.5) return quantity(seconds, 'second')
  const minutes = Math.round(seconds / 60)
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  return [hours && quantity(hours, 'hour'), rest && quantity(rest, 'minute')].filter(Boolean).join(' and ')
}

export const degrees = value => Number(value.toFixed(2))

export function spokenTemperature(f, unit) {
  return unit === 'C' ? `${degrees((f - 32) * 5 / 9)} degrees Celsius` : `${degrees(f)} degrees Fahrenheit`
}

export function flowRate(value) {
  if (value > 0 && !isDraw(value)) return 'less than 0.3 gallons per minute'
  const rate = Number(value.toFixed(2))
  return `${rate} ${rate === 1 ? 'gallon' : 'gallons'} per minute`
}
