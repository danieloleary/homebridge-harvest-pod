// The shared thermal decoder lives under the Pages document root so the
// static demo and the packed Homebridge plugin import the same source file.
export const REFERENCE_CAPACITY = 218.9
export const inRange = (value, min, max) => Number.isFinite(value) && value >= min && value <= max ? value : null
export const waterTemperature = value => inRange(value, -40, 250)
export const volume = value => inRange(value, 0, 2000)
export const budgetValue = value => Number(value.toPrecision(14))

export function nominalCapacity(value) {
  // Use a conservative tenth of a gallon for the charge denominator.
  // The reference tank is 119 × 1.84 = 218.96, with a display cap of 218.9.
  const capacity = volume(value)
  return capacity > 0 ? Math.floor(budgetValue(capacity * 10)) / 10 || null : null
}

export function thermalReading({ gallons, capacity, reportedPercent, tankTop, delivery, supplyProbe, pipeProbe, agreement }) {
  capacity = nominalCapacity(capacity)
  let sourceGallons = volume(gallons)
  if (capacity !== null && sourceGallons > 2 * capacity) sourceGallons = null
  // A positive SOC needs a known capacity before it can supply a capped
  // display or a spending budget. Zero is independent of tank size.
  const boundedGallons = capacity === null ? sourceGallons === 0 ? 0 : null
    : sourceGallons === null ? null : Math.min(sourceGallons, capacity)
  const exactPercent = capacity !== null && boundedGallons !== null
    ? Math.min(100, 100 * boundedGallons / capacity) : null
  const percent = exactPercent === null ? null : Number(exactPercent.toFixed(1))
  const reported = inRange(reportedPercent, 0, 100)
  const percentConflict = reported !== null && exactPercent !== null && Math.abs(reported - exactPercent) > 1
  const topF = waterTemperature(tankTop)
  const deliveryF = waterTemperature(delivery)
  const T1 = waterTemperature(supplyProbe)
  const T10 = waterTemperature(pipeProbe)
  const pipeTemperatures = [T1, T10].filter(value => value !== null)
  const spread = topF !== null && pipeTemperatures.some(value => Math.abs(topF - value) >= 30)
  // A cool pipe at rest is quite possible, but it makes a near-full claim
  // unsafe to turn into a promise of usable hot water. Keep the separate
  // measured temperatures and charge, and pause the use estimates.
  const temperatureConflict = exactPercent >= 95 &&
    ((topF !== null && topF < 110) || pipeTemperatures.some(value => value < 100))
  const notices = []
  if (agreement === 'disagree') notices.push('The stored-heat readings disagree.')
  if (reportedPercent != null && reported === null) notices.push('The reported charge percentage is invalid.')
  if (percentConflict) notices.push('Reported charge and stored heat disagree at the assumed capacity.')
  if (capacity === null && sourceGallons > 0) notices.push('Nominal capacity is unavailable. I need it to report capped stored heat and charge.')
  if (capacity !== null && sourceGallons > capacity) notices.push('Reported stored heat exceeds nominal capacity. Showing the capacity limit.')
  if (topF === null && pipeTemperatures.length) notices.push('The reading did not include the tank-top temperature.')
  if (spread) notices.push('The tank-top and pipe probe readings differ substantially.')
  if (temperatureConflict) notices.push('A nearly full charge conflicts with cool probe readings.')
  const estimatesPaused = agreement === 'disagree' || percentConflict || temperatureConflict
  if (estimatesPaused) notices.push('Hot-water estimates are paused until the readings agree.')
  return {
    percent, exactPercent, equivalentGallons: boundedGallons, capacityEquivalentGallons: capacity,
    topF, deliveryF, evidence: { socGallons: sourceGallons, T1, T10 },
    estimatesPaused, notice: notices.length ? notices.join(' ') : null,
  }
}

export function usableHeat(gallons, reserve, paused = false) {
  return paused || gallons === null || reserve === null ? null : budgetValue(Math.max(0, gallons - reserve))
}

export function fullUses(gallons, perUse) {
  const count = gallons === null || perUse === null ? null : Math.floor(budgetValue(gallons / perUse))
  return Number.isSafeInteger(count) ? count : null
}
