import { MAX_SAMPLE_GAP_MS, MINUTE_MS } from './flow.mjs'
import { readingAge, tankCharging } from './model.mjs'

const MIN_RUN_MS = 10 * MINUTE_MS

export function measureCharging(rows, since) {
  let first = null
  let last = null
  let elapsed = 0
  let gain = 0
  let episodes = 0

  // Keep plateaus and small reversals within a run. Counting only positive
  // steps would inflate the rate when the logger rounds or fluctuates.
  function finishRun() {
    if (!first) return
    const duration = last.time - first.time
    const gallons = last.ThermalBattery.equivalentGallons - first.ThermalBattery.equivalentGallons
    if (duration >= MIN_RUN_MS && gallons > 0) {
      elapsed += duration
      gain += gallons
      episodes++
    }
    first = null
  }

  for (const row of rows) {
    if (row.time < since) continue
    if (!tankCharging(row) || row.ThermalBattery.equivalentGallons === null) {
      finishRun()
      continue
    }
    if (first && row.time - last.time >= MAX_SAMPLE_GAP_MS) finishRun()
    first ??= row
    last = row
  }
  finishRun()
  return elapsed ? { episodes, rate: gain * 60 * MINUTE_MS / elapsed } : null
}

export function refillAnswer(observation, meta, window, measurement) {
  const fresh = meta.status === 'fresh'
  const tank = fresh ? observation.ThermalBattery : null
  const percent = tank?.percent ?? null
  const gallons = tank?.equivalentGallons ?? null
  const charging = fresh ? tankCharging(observation) : null
  const result = {
    availability: 'unavailable', charge_percent: percent, soc_gal: gallons, charging,
    gallons_to_full: null, minutes_to_full: null, charge_gal_per_hour: null, charging_episodes: 0,
    assumed_rate_plan: 'PG&E EV2-A', cheap_window_open: window.open,
    cheap_window_starts_at: new Date(window.start).toISOString(),
  }
  if (meta.status === 'stale') {
    return { ...result, reason: 'stale',
      sentence: `My last tank reading is ${readingAge(meta.ageSeconds)} old, so it's stale. I can't estimate refill time.` }
  }
  if (meta.status === 'unavailable') {
    return { ...result, reason: 'capacity_unavailable',
      sentence: "I can't see a current tank reading to estimate refill time." }
  }
  if (percent >= 98) {
    return { ...result, availability: 'available', reason: 'already_full', gallons_to_full: 0, minutes_to_full: 0,
      sentence: `At ${percent} percent the tank is already full, so there's nothing to refill.` }
  }
  // Logger snapshots have no capacity field. A zero reading cannot establish
  // the scale between percent and equivalent gallons.
  if (!(percent > 0 && gallons > 0)) {
    return { ...result, reason: 'capacity_unavailable',
      sentence: "I can't tell how much water is missing from the current tank readings." }
  }
  const missing = gallons * (100 - percent) / percent
  result.gallons_to_full = Number(missing.toFixed(2))
  if (!measurement) {
    return { ...result, reason: 'insufficient_charging_history',
      sentence: "I don't have enough recent charging history to measure the refill rate." }
  }
  if (charging === null) {
    return { ...result, reason: 'charging_unknown', sentence: "I can't tell whether the tank is charging right now." }
  }

  const { rate, episodes } = measurement
  const minutes = Math.ceil(60 * missing / rate)
  const duration = `about ${minutes} ${minutes === 1 ? 'minute' : 'minutes'}`
  const speed = `${Number(rate.toPrecision(3))} equivalent gallons per hour`
  const timing = window.open ? 'is already open' : 'starts at midnight Pacific'
  const sentence = charging
    ? `The tank is charging at an estimated ${speed} and should be full in ${duration}.`
    : `The assumed EV2-A cheap window ${timing}, and refilling should take ${duration} once charging starts at ${speed}.`
  return { ...result, availability: 'available', reason: null, minutes_to_full: minutes,
    charge_gal_per_hour: rate, charging_episodes: episodes, sentence }
}
