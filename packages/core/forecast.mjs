import { quantity } from './speech.mjs'
import { agedReading } from './model.mjs'
import { measureCharging } from './refill.mjs'
import { MAX_SAMPLE_GAP_MS, MINUTE_MS } from './flow.mjs'

const HOUR_MS = 60 * MINUTE_MS
const DAY_MS = 24 * HOUR_MS
const EVENING_MS = 8 * HOUR_MS
const HISTORY_EVENINGS = 7
const MIN_EVENINGS = 3
// Allow routine logger misses (up to 15% of the evening), but a single
// outage over 45 minutes could hide an entire stretch of evening use.
const MIN_COVERAGE = 0.85
const MAX_UNCOVERED_MS = 45 * MINUTE_MS
const pacificClock = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/Los_Angeles', year: 'numeric', month: 'numeric', day: 'numeric',
  hour: 'numeric', hourCycle: 'h23',
})

function pacificDate(time) {
  const { year, month, day, hour } = Object.fromEntries(
    pacificClock.formatToParts(time).map(({ type, value }) => [type, Number(value)]),
  )
  return { date: Date.UTC(year, month - 1, day), hour }
}

function pacificMidnight(date) {
  // At 08:00 UTC the Pacific date is the same and the local clock is at 00:00 or 01:00.
  // Resolve each midnight independently so a DST change cannot shift the window by an hour.
  const anchor = date + 8 * HOUR_MS
  return anchor - pacificDate(anchor).hour * HOUR_MS
}

// Assume EV2-A off-peak from midnight to 3 pm Pacific. This is a price
// window, independent of whether the controller elects to run the pump.
export function ev2aWindow(time) {
  const { date, hour } = pacificDate(time)
  const open = hour < 15
  return { start: pacificMidnight(open ? date : date + DAY_MS), open }
}

// One history read serves two clocks. Demand needs at least three of seven
// completed Pacific evenings (4 pm to midnight) to avoid relying on one or
// two nights. Refill uses a rolling seven days ending at the observation.
export async function recentHistory(history, observation, historyFloor = -Infinity) {
  const { date } = pacificDate(observation.time)
  const ends = Array.from({ length: HISTORY_EVENINGS }, (_, index) => pacificMidnight(date - index * DAY_MS))
  const weekStart = observation.time - 7 * DAY_MS
  const start = Math.max(historyFloor, Math.min(weekStart, ends.at(-1) - EVENING_MS - MAX_SAMPLE_GAP_MS))
  const end = observation.time + 1
  // Keep the forecast inside the verified clock span and the latest accepted sample.
  const rows = start < end ? await history(new Date(start).toISOString(), new Date(end).toISOString()) : []
  const evenings = ends.map((end) => eveningIntervals(rows, end)).filter(Boolean)
  return { evenings, charging: measureCharging(rows, weekStart) }
}

function eveningIntervals(rows, end) {
  const start = end - EVENING_MS
  const intervals = []
  let covered = 0
  let lastCovered = start
  for (let index = 1; index < rows.length; index++) {
    const before = rows[index - 1]
    const after = rows[index]
    const from = Math.max(before.time, start)
    const to = Math.min(after.time, end)
    if (from >= to) continue
    const rate = before.WaterFlow.gallonsPerMinute
    // Never extend a rate across a missed sample or an unknown endpoint.
    if (after.time - before.time >= MAX_SAMPLE_GAP_MS || rate === null ||
        after.WaterFlow.gallonsPerMinute === null) continue
    // Consecutive missing intervals form one gap, including at either edge.
    if (from - lastCovered > MAX_UNCOVERED_MS) return null
    lastCovered = to
    intervals.push({ from: from - end, to: to - end, rate })
    covered += to - from
  }
  const coverage = covered / EVENING_MS
  if (coverage < MIN_COVERAGE || end - lastCovered > MAX_UNCOVERED_MS) return null
  return { end, intervals, coverage }
}

export function forecastAnswer({ capacity, reserveLabel, meta, window, observation, evenings, historyUnavailable }) {
  // Compare the draw with a read-only reserve budget. This is not advice to
  // change reserve, setpoints, or schedules, and must never initiate control.
  const { soc_gal: charge, reserve_gal: reserve, gallons_above_reserve: usable } = capacity
  const result = {
    availability: 'unavailable', lasts_to_next_charge: null, estimated_draw_gal: null,
    soc_gal: charge, reserve_gal: reserve, reserve_source: capacity.reserve_source, gallons_above_reserve: usable,
    cheap_window_starts_at: new Date(window.start).toISOString(), cheap_window_open: window.open,
    complete_evenings: evenings.length, lookback_evenings: HISTORY_EVENINGS, minimum_evenings: MIN_EVENINGS,
    evenings: evenings.map(({ end, coverage }) => ({
      ends_at: new Date(end).toISOString(), coverage_percent: coverage * 100, estimated: coverage < 1,
    })),
    assumed_rate_plan: 'PG&E EV2-A',
  }

  const age = agedReading(meta, 'tank reading')
  if (age) {
    return { ...result, reason: meta.status, sentence: "I can't estimate whether the tank will last. " + age }
  }
  if (reserve === null) {
    return { ...result, reason: 'reserve_unavailable', sentence: "I can't estimate whether the tank will last without a valid reserve." }
  }
  if (charge === null) {
    return { ...result, reason: 'tank_gallons_unavailable',
      sentence: "I can't estimate whether the tank will last. I don't have a current tank reading in gallons." }
  }
  if (window.open) {
    // This answers the wait until cheap charging is available, not whether the Pod will charge.
    return { ...result, reason: 'cheap_window_open', sentence: "Good news, the lower rate is already open on the EV2-A plan I'm assuming. I have no wait to estimate." }
  }
  if (historyUnavailable) {
    return { ...result, reason: 'history_unavailable', sentence: "I can't estimate whether the tank will last. I can't read my local Pod history." }
  }
  if (evenings.length < MIN_EVENINGS) {
    return { ...result, reason: 'insufficient_evening_history',
      sentence: `I can't yet estimate whether we'll keep our reserve until midnight Pacific. I have ${evenings.length} of the last ${HISTORY_EVENINGS} evenings with enough readings and need at least ${MIN_EVENINGS}.` }
  }

  // Align nights by time before midnight. Start at the charge sample, not
  // the time of the question, to include use since the sample. Between 3 and
  // 4 pm the history still starts at 4 pm, leaving that first hour unmodeled.
  const from = observation.time - window.start
  const totals = evenings.map(({ intervals, coverage }) => {
    const observed = intervals.reduce((sum, interval) =>
      sum + Math.max(0, interval.to - Math.max(from, interval.from)) / MINUTE_MS * interval.rate, 0)
    // Scale by whole-evening coverage, assuming missed time had similar use.
    // Treating gaps as zero would make the remaining budget look safer.
    return observed / coverage
  })
  // Use the largest adjusted draw and round up to whole gallons for a cautious estimate.
  const estimate = Math.ceil(Math.max(...totals))
  const lasts = charge >= reserve && estimate <= usable
  const judgment = !lasts ? "I'm afraid my estimate puts us below reserve at midnight Pacific."
    : estimate === usable ? "I estimate we'll just keep our reserve until midnight Pacific."
    : "Good news, I estimate we'll keep our reserve with hot water to spare until midnight Pacific."

  // These are spoken equivalents of the forecast draw, using the same
  // validated household sizes as showers_available. The verdict still uses gallons.
  const equivalents = [
    ['shower', capacity.gal_per_shower],
    ['shared bath', capacity.gal_per_shared_bath],
  ].filter(([, size]) => Number.isFinite(size) && size > 0)
    .map(([unit, size]) => quantity(estimate / size, unit))
  const scale = estimate > 0 && equivalents.length ? ` That's roughly ${equivalents.join(' or ')} at my estimated sizes.` : ''
  const gallons = value => `${Number.isInteger(value) || value < 0.5 ? '' : 'about '}${quantity(value, 'gallon')}`
  const budget = `I've got the equivalent of ${gallons(charge)} of hot water at 110 degrees Fahrenheit, with ${gallons(reserve)} as my ${reserveLabel} reserve target.`
  const demand = `Based on ${evenings.length} of the last ${HISTORY_EVENINGS} evenings, I'd budget for up to an estimated ${quantity(estimate, 'gallon')} of hot water if tonight follows a similar routine.`
  const partial = result.evenings.some((evening) => evening.estimated)
    ? ' My estimate leans on partial evenings.' : ''
  const early = from < -EVENING_MS ? ' My evening history starts at 4 p.m.' : ''
  return { ...result, availability: 'available', reason: null,
    lasts_to_next_charge: lasts, estimated_draw_gal: estimate,
    sentence: `${judgment} That's when the lower rate starts on the EV2-A plan I'm assuming. ${budget} ${demand}${scale} I've left out home heating and tank heat loss. I don't know when charging will start.${early}${partial}` }
}
