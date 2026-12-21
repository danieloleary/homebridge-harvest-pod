import { duration, quantity } from '../core/speech.mjs'
import { agedReading, budgetValue, FRESHNESS_MS, temperatureDisagreementMessage } from '../core/model.mjs'
import { MAX_SAMPLE_GAP_MS } from '../core/flow.mjs'
import { heatRuntime } from '../core/history.mjs'

const day = 86_400_000
const iso = time => new Date(time).toISOString()

// Use completed UTC periods so repeated calls don't move the comparison window.
export function completedPeriod(name, now) {
  const today = new Date(now).setUTCHours(0, 0, 0, 0)
  const week = name === 'week_summary'
  const end = week ? today - ((new Date(today).getUTCDay() + 6) % 7) * day : today
  return { from: iso(end - (week ? 7 : 1) * day), to: iso(end) }
}

export function familyPlan(name, args, capacity, meta) {
  const { soc_gal, reserve_gal, reserve_source, gallons_above_reserve, confidence,
    gal_per_shower, gal_per_shared_bath } = capacity
  const guests = name === 'guests_tonight'
  const { showers, baths = 0, extraGallons = 0 } = args
  if (guests && (gal_per_shower === null || (baths > 0 && gal_per_shared_bath === null))) {
    return { soc_gal, reserve_gal, reserve_source, gallons_above_reserve, confidence, showers, baths,
      extra_gal: extraGallons, gal_per_shower, gal_per_shared_bath, planned_gal: null, enough_for_plan: null,
      availability: 'unavailable', sentence: "I need valid gallon estimates for the planned showers and baths." }
  }
  const planned_gal = guests
    ? budgetValue(showers * gal_per_shower + baths * gal_per_shared_bath + extraGallons)
    : args.hotGallons
  const enough_for_plan = gallons_above_reserve === null ? null : gallons_above_reserve >= planned_gal
  const plan = guests ? 'that guest plan' : 'that wash'
  const verdict = enough_for_plan ? "I've got enough" : "I'm short"
  const need = quantity(planned_gal, 'gallon')
  const available = gallons_above_reserve === null ? null : quantity(gallons_above_reserve, 'gallon')
  const estimate = !enough_for_plan && need === available
    ? "I'd be careful, because that would dip into the reserve."
    : `I estimate you'll need ${need}. I have ${available} above the reserve.`
  const caution = confidence === 'low' ? ' My estimate is rough.' : ''
  return {
    soc_gal, reserve_gal, reserve_source, gallons_above_reserve, confidence, planned_gal, enough_for_plan,
    ...(guests && { showers, baths, extra_gal: extraGallons, gal_per_shower, gal_per_shared_bath }),
    availability: enough_for_plan === null ? 'unavailable' : 'available',
    sentence: capacity.temperature_disagreement ? temperatureDisagreementMessage : reserve_gal === null ? "I need a valid reserve to check that plan." : enough_for_plan === null
      ? agedReading(meta, 'tank reading') ?? "I need a fresh tank reading in gallons to check that plan."
      : `${verdict} for ${plan} right now. ${estimate}${caution}`,
  }
}

// Count even trickles. Require consecutive positive samples at normal
// cadence for a span, with no extrapolation past the last positive sample.
export function flowWatch(rows) {
  let samples = 0
  let positiveSamples = 0
  let start = null
  let previous = null
  let longest = null
  for (const { time, WaterFlow } of rows) {
    if (WaterFlow.active !== null) samples++
    if (!WaterFlow.active) {
      start = null
      continue
    }
    positiveSamples++
    if (start === null || time <= previous || time - previous >= MAX_SAMPLE_GAP_MS) start = time
    previous = time
    const seconds = (time - start) / 1000
    if (!longest || seconds > longest.seconds) longest = { startedAt: iso(start), lastPositiveAt: iso(time), seconds }
  }
  if (!samples) return null
  const span = longest?.seconds ? ` The longest stretch of flow I saw was ${duration(longest.seconds)}.` : ''
  return { samples, positiveSamples, longest,
    sentence: `I saw hot water moving in ${positiveSamples} of ${samples} ${samples === 1 ? 'reading' : 'readings'}.${span} I can't confirm or rule out a leak from these readings alone.` }
}

export function periodSummary(rows, name) {
  const runtime = heatRuntime(rows)
  let gallons = 0
  let flowSeconds = 0
  // As in flow_events, hold a reading only to a known endpoint. Integrate
  // before rounding and account for pump and flow coverage independently.
  for (let i = 1; i < rows.length; i++) {
    const before = rows[i - 1]
    const after = rows[i]
    const gap = after.time - before.time
    if (gap <= 0 || gap > FRESHNESS_MS || before.WaterFlow.active === null || after.WaterFlow.active === null) continue
    flowSeconds += gap / 1000
    gallons += before.WaterFlow.gallonsPerMinute * gap / 60000
  }
  if (!flowSeconds && !runtime) return null
  const estimatedGallons = flowSeconds ? Number(gallons.toFixed(2)) : null
  const period = name === 'week_summary' ? 'last calendar week' : 'yesterday'
  const water = flowSeconds
    ? `I tracked hot water use for ${duration(flowSeconds)} and counted ${estimatedGallons >= 1 ? 'about ' : ''}${quantity(estimatedGallons, 'gallon')}.`
    : "I don't have enough readings to estimate hot water use."
  let pump = "I don't have enough readings to tell how long the heat pump ran."
  if (runtime) {
    const coverage = duration(runtime.coveredSeconds)
    pump = runtime.runtimeSeconds
      ? `I saw the heat pump run for ${duration(runtime.runtimeSeconds)} during ${coverage} of readings.`
      : `I didn't see the heat pump run during ${coverage} of readings.`
  }
  return { flowSeconds, estimatedGallons, runtime,
    sentence: `I've looked back at ${period} in UTC. ${water} ${pump} I left out gaps in the readings.` }
}
