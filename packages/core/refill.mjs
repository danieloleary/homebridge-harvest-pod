import { duration, quantity } from './speech.mjs'
import { MAX_SAMPLE_GAP_MS, MINUTE_MS } from './flow.mjs'
import { agedReading, tankCharging } from './model.mjs'

// Require two nominal logger intervals of charging so a single five-minute
// step cannot set the refill rate.
const MIN_RUN_MS = 10 * MINUTE_MS

export function measureCharging(rows, since, onRun) {
  let previous = null
  let beforeRun = null
  let first = null
  let last = null
  let elapsed = 0
  let gain = 0
  let episodes = 0

  // Keep plateaus and reversals of any size within a continuous charging run.
  // Only net gain counts. Pooling time gives longer runs proportionally more
  // weight and avoids inflating the rate by selecting only rising steps.
  function finishRun() {
    if (!first) return
    const duration = last.time - first.time
    const gallons = last.ThermalBattery.equivalentGallons - first.ThermalBattery.equivalentGallons
    if (duration >= MIN_RUN_MS && gallons > 0) {
      elapsed += duration
      gain += gallons
      episodes++
      onRun?.(first, last, beforeRun)
    }
    first = null
  }

  for (const row of rows) {
    if (row.time < since) continue
    const prior = previous
    previous = row
    if (row.estimatesPaused || !tankCharging(row) || row.ThermalBattery.equivalentGallons === null) {
      finishRun()
      continue
    }
    if (first && row.time - last.time >= MAX_SAMPLE_GAP_MS) finishRun()
    if (!first) {
      first = row
      beforeRun = prior && row.time > prior.time && row.time - prior.time < MAX_SAMPLE_GAP_MS &&
        prior.HeatPump.running === false ? prior : null
    }
    last = row
  }
  finishRun()
  return elapsed ? { episodes, rate: gain * 60 * MINUTE_MS / elapsed } : null
}

export function refillAnswer(observation, meta, window, measurement, historyUnavailable) {
  const fresh = meta.status === 'fresh'
  const tank = fresh ? observation.ThermalBattery : null
  const percent = tank?.exactPercent ?? null
  const gallons = tank?.equivalentGallons ?? null
  const hasPumpReading = fresh && observation.HeatPump.running !== null
  const charging = hasPumpReading ? tankCharging(observation) : null
  const result = {
    availability: 'unavailable', charge_percent: tank?.percent ?? null, soc_gal: gallons, charging,
    gallons_to_full: null, minutes_to_full: null, charge_gal_per_hour: null, charging_episodes: 0,
    assumed_rate_plan: 'PG&E EV2-A', cheap_window_open: window.open,
    cheap_window_starts_at: new Date(window.start).toISOString(),
  }
  const age = agedReading(meta, 'tank reading')
  if (age) {
    return { ...result, reason: meta.status, sentence: age + " I can't estimate refill time." }
  }
  if (meta.status === 'unavailable') {
    return { ...result, reason: 'capacity_unavailable',
      sentence: "I can't see a current tank reading to estimate refill time." }
  }
  if (observation.estimatesPaused) {
    return { ...result, reason: 'reading_disagreement', sentence: observation.thermalNotice }
  }
  // Treat the last two percentage points as full to avoid promising a
  // precise finish time for a tiny gap, even with no charging history.
  if (percent >= 98) {
    return { ...result, availability: 'available', reason: 'already_full', gallons_to_full: 0, minutes_to_full: 0,
      sentence: `I'm already comfortably full at ${Math.round(tank.percent)} percent. I've got nothing to refill.` }
  }
  const capacity = tank?.capacityEquivalentGallons
  if (!(capacity > 0) || gallons === null) {
    return { ...result, reason: 'capacity_unavailable',
      sentence: "I can't tell how much water is missing from the current tank readings." }
  }
  // Keep the full capacity difference when estimating time.
  const missing = capacity - gallons
  result.gallons_to_full = Number(missing.toFixed(2))
  if (!hasPumpReading) {
    return { ...result, reason: 'charging_unknown',
      sentence: "I can't estimate refill time without a current heat pump power reading." }
  }
  if (historyUnavailable) {
    return { ...result, reason: 'history_unavailable', sentence: "I can't read my local Pod history to make that estimate." }
  }
  // Avoid extrapolating beyond the seven-day history window. Reject jumps
  // faster than two entire nominal tanks per hour, even across a long run.
  const rate = measurement?.rate
  const minutes = Number.isFinite(rate) && rate > 0 ? Math.ceil(60 * missing / rate) : null
  if (!Number.isSafeInteger(minutes) || minutes < 1 || minutes > 7 * 24 * 60 || rate > 2 * capacity) {
    return { ...result, reason: 'insufficient_charging_history',
      sentence: "I need more recent charging history to measure my refill rate." }
  }
  if (charging === null) {
    return { ...result, reason: 'charging_unknown', sentence: "I don't have enough readings to tell whether I'm charging right now." }
  }

  // Count active charging minutes only. The tariff window cannot tell us
  // when charging will actually start.
  const wait = `about ${duration(minutes * 60)}`
  const speed = `${quantity(rate, 'gallon')} per hour`
  const timing = window.open ? 'already applies' : 'starts at midnight Pacific'
  const sentence = charging
    ? `I'm charging away at an estimated ${speed}. I should be full in ${wait}.`
    : `On the EV2-A plan I'm assuming, the lower rate ${timing}. I should fill up in ${wait} once charging starts at ${speed}.`
  return { ...result, availability: 'available', reason: null, minutes_to_full: minutes,
    charge_gal_per_hour: rate, charging_episodes: measurement.episodes, sentence }
}
