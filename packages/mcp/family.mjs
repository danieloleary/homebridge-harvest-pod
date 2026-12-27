import { duration, quantity } from '../core/speech.mjs'
import { agedReading, budgetValue } from '../core/model.mjs'
import { MAX_SAMPLE_GAP_MS } from '../core/flow.mjs'
import { heatRuntime, SAMPLE_GAP_MS } from '../core/history.mjs'

const day = 86_400_000
const HOUR_MS = 3_600_000
const iso = time => new Date(time).toISOString()

// Periods are Pacific calendar periods: the household lives in
// America/Los_Angeles, and a "yesterday" computed in UTC hands the family
// the wrong day's numbers, not just the wrong label. Midnights are resolved
// one at a time so a DST change cannot shift a window by an hour.
const pacificClock = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/Los_Angeles', year: 'numeric', month: 'numeric', day: 'numeric',
  hour: 'numeric', hourCycle: 'h23',
})
export function pacificDate(time) {
  const { year, month, day: d, hour } = Object.fromEntries(
    pacificClock.formatToParts(time).map(({ type, value }) => [type, Number(value)]))
  return { date: Date.UTC(year, month - 1, d), hour }
}
export function pacificMidnight(date) {
  const anchor = date + 8 * HOUR_MS
  return anchor - pacificDate(anchor).hour * HOUR_MS
}

// Use completed Pacific periods so repeated calls don't move the window.
export function completedPeriod(name, now) {
  const { date } = pacificDate(now)
  if (name === 'week_summary') {
    const daysSinceMonday = (new Date(date).getUTCDay() + 6) % 7
    const thisMonday = date - daysSinceMonday * day
    return { from: iso(pacificMidnight(thisMonday - 7 * day)), to: iso(pacificMidnight(thisMonday)) }
  }
  return { from: iso(pacificMidnight(date - day)), to: iso(pacificMidnight(date)) }
}

export function familyPlan(name, args, capacity, meta) {
  const { soc_gal, reserve_gal, reserve_source, gallons_above_reserve, confidence,
    gal_per_shower, gal_per_shared_bath } = capacity
  const guests = name === 'guests_tonight'
  const { showers = null, baths = 0, extraGallons = 0 } = args
  if (guests ? showers === null : args.hotGallons == null) {
    return { soc_gal, reserve_gal, reserve_source, gallons_above_reserve, confidence,
      ...(guests && { showers, baths, extra_gal: extraGallons, gal_per_shower, gal_per_shared_bath }),
      planned_gal: null, enough_for_plan: null, availability: 'unavailable', reason: 'input_needed',
      sentence: guests ? 'How many showers should I plan for?' : 'How many gallons of hot water should I plan for that wash?' }
  }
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
  const need = quantity(planned_gal, 'gallon', 1)
  const available = gallons_above_reserve === null ? null : quantity(gallons_above_reserve, 'gallon', 1)
  const estimate = !enough_for_plan && need === available
    ? "I'd be careful, because that would dip into the reserve."
    : `I estimate you'll need ${need}. I have ${available} above the reserve.`
  const caution = confidence === 'low' ? ' My estimate is rough.' : ''
  return {
    soc_gal, reserve_gal, reserve_source, gallons_above_reserve, confidence, planned_gal, enough_for_plan,
    ...(guests && { showers, baths, extra_gal: extraGallons, gal_per_shower, gal_per_shared_bath }),
    availability: enough_for_plan === null ? 'unavailable' : 'available',
    sentence: reserve_gal === null ? "I need a valid reserve to check that plan." : enough_for_plan === null
      ? agedReading(meta, 'tank reading') ?? (meta.estimatesPaused ? meta.thermalNotice : "I need a fresh tank reading in gallons to check that plan.")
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
    if (gap <= 0 || gap > SAMPLE_GAP_MS || before.WaterFlow.active === null || after.WaterFlow.active === null) continue
    flowSeconds += gap / 1000
    gallons += before.WaterFlow.gallonsPerMinute * gap / 60000
  }
  if (!flowSeconds && !runtime) return null
  const estimatedGallons = flowSeconds ? Number(gallons.toFixed(2)) : null
  const period = name === 'week_summary' ? 'last calendar week, Monday to Sunday here' : 'yesterday here'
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
    sentence: `I've looked back at ${period}. ${water} ${pump} I left out gaps in the readings.` }
}
