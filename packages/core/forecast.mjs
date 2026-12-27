import { completeScheduleDays, observeComfort } from './comfort.mjs'
import { quantity } from './speech.mjs'
import { agedReading } from './model.mjs'
import { measureCharging } from './refill.mjs'
import { MAX_SAMPLE_GAP_MS, MINUTE_MS } from './flow.mjs'

const HOUR_MS = 60 * MINUTE_MS
const DAY_MS = 24 * HOUR_MS
const EVENING_MS = 9 * HOUR_MS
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
const forecastDate = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/Los_Angeles', weekday: 'long', month: 'long', day: 'numeric', year: 'numeric',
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

export function forecastHorizonSentence(date, now) {
  const day = Date.parse(`${date}T00:00:00Z`)
  const today = pacificDate(now).date
  if (day === today) return null
  const requested = forecastDate.format(day + 12 * HOUR_MS)
  if (day < today) return `${requested} is in the past in Pacific time. I can only forecast through the next assumed low-rate window.`
  return `I can't estimate whether the hot water will last on ${requested} in Pacific time. My outlook only reaches the next assumed low-rate window. I would watch tank charge, water flow and whether the pump starts overnight. I can't promise a recharge from an assumed rate.`
}

// Assume EV2-A off-peak from midnight to 3 pm Pacific. This is a price
// window, independent of whether the controller elects to run the pump.
export function ev2aWindow(time) {
  const { date, hour } = pacificDate(time)
  const open = hour < 15
  return { start: pacificMidnight(open ? date : date + DAY_MS), open }
}

// One history read serves completed Pacific days and evenings, plus the
// rolling seven days ending at the observation for the refill rate.
export async function recentHistory(history, observation, historyFloor = -Infinity) {
  const { date, hour } = pacificDate(observation.time)
  const ends = Array.from({ length: HISTORY_EVENINGS }, (_, index) => pacificMidnight(date - index * DAY_MS))
  const dayStarts = [...ends, pacificMidnight(date - HISTORY_EVENINGS * DAY_MS)]
  const morningStart = ends[0]
  // Resolve local noon independently across spring/fall clock changes.
  const noonAnchor = date + 20 * HOUR_MS
  const noon = noonAnchor + (12 - pacificDate(noonAnchor).hour) * HOUR_MS
  const morningEnd = Math.max(morningStart, Math.min(noon, observation.time))
  const weekStart = observation.time - 7 * DAY_MS
  const start = Math.max(historyFloor, Math.min(weekStart, dayStarts.at(-1) - MAX_SAMPLE_GAP_MS))
  const end = observation.time + 1
  // Keep the forecast inside the verified clock span and the latest accepted sample.
  const rows = start < end ? await history(new Date(start).toISOString(), new Date(end).toISOString()) : []
  const evenings = ends.map((end) => eveningIntervals(rows, end)).filter(Boolean)
  const days = completeScheduleDays(rows, dayStarts, time => pacificDate(time).hour)
  // Publish the last 72 hours of recharge evidence with the same head as
  // the forecast. A worker may already be reading a newer logger snapshot.
  let latestRun = null
  measureCharging(rows, observation.time - 72 * HOUR_MS, (first, _last, idle) => {
    latestRun = { first: first.observedAt, idle: idle?.observedAt ?? null }
  })
  const charging = measureCharging(rows, weekStart)
  const starts = []
  measureCharging(rows, dayStarts.at(-1), first => starts.push(first.time))
  // Today's peak can be complete before the full day is eligible.
  const peakEnds = hour >= 21 ? [pacificMidnight(date + DAY_MS), ...ends.slice(0, -1)] : ends
  return { evenings, charging, latestRun, learnedSchedule: learnSchedule(rows, days, peakEnds, starts),
    comfort: observeComfort(rows, { days, morningStart, morningEnd,
      peakStart: noon + 4 * HOUR_MS, peakEnd: Math.min(noon + 9 * HOUR_MS, observation.time) }) }
}

// Each completed Pacific day votes at most once per pattern. Keep the
// comparison window separate from any configured tariff or controller plan.
function learnSchedule(rows, days, peakEnds, starts) {
  const refill = []
  const trough = []
  let coasts = 0
  let peaks = 0
  const gallons = row => row.estimatesPaused ? null : row.ThermalBattery.equivalentGallons
  function coveredPeak(samples, start, end) {
    return samples.length > 1 && samples[0].time - start < MAX_SAMPLE_GAP_MS &&
      end - samples.at(-1).time < MAX_SAMPLE_GAP_MS &&
      samples.every((row, i) => Number.isFinite(gallons(row)) &&
        (!i || row.time - samples[i - 1].time < MAX_SAMPLE_GAP_MS))
  }

  for (const end of peakEnds) {
    const peakStart = end - 8 * HOUR_MS
    const peakEnd = end - 3 * HOUR_MS
    const peak = rows.filter(row => row.time >= peakStart && row.time <= peakEnd)
    if (coveredPeak(peak, peakStart, peakEnd) && peak.every(row => typeof row.HeatPump.running === 'boolean')) {
      peaks++
      if (peak.every(row => !row.HeatPump.running) && gallons(peak[0]) > gallons(peak.at(-1))) coasts++
    }
  }
  for (const { start, end } of days) {
    const day = rows.filter(row => row.time >= start && row.time < end && Number.isFinite(gallons(row)))
    const first = starts.find(time => time >= start && time < end)
    if (first !== undefined) refill.push(pacificDate(first).hour)
    const low = day.reduce((a, b) => gallons(a) <= gallons(b) ? a : b)
    // A flat minimum spanning several hours has no distinct trough hour.
    const hour = pacificDate(low.time).hour
    const lastLow = day.findLast(row => gallons(row) === gallons(low))
    if (pacificDate(lastLow.time).hour === hour) trough.push(hour)
  }

  function recurring(hours) {
    for (const hour of hours) {
      const matches = hours.filter(value => value === hour).length
      if (matches >= 3 && matches > days.length / 2) return { hour, matches }
    }
    return null
  }
  const refill_window = recurring(refill)
  const daily_trough = recurring(trough)
  const peak_coast = coasts >= 3 && coasts > peaks / 2 ? { start_hour: 16, end_hour: 21, matches: coasts } : null
  if (!refill_window && !daily_trough && !peak_coast) return null
  return { time_zone: 'America/Los_Angeles', covered_days: days.length, covered_peaks: peaks,
    refill_window, daily_trough, peak_coast }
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

export function eveningCoverageSentence({ complete_evenings, lookback_evenings }) {
  return `I have enough flow readings from 3 pm to midnight Pacific on ${complete_evenings} of the last ${lookback_evenings} evenings for my hot water forecast.`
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
    return { ...result, reason: meta.status, sentence: age + " I can't estimate whether the tank will last." }
  }
  if (meta.estimatesPaused) {
    return { ...result, reason: 'reading_disagreement', sentence: meta.thermalNotice }
  }
  if (reserve === null) {
    return { ...result, reason: 'reserve_unavailable', sentence: "I need a valid reserve to estimate how long the tank will last." }
  }
  if (charge === null) {
    return { ...result, reason: 'tank_gallons_unavailable',
      sentence: "I can't estimate whether the tank will last. I don't have a current tank reading in gallons." }
  }
  if (window.open) {
    // This answers the wait until cheap charging is available, not whether the Pod will charge.
    return { ...result, reason: 'cheap_window_open', sentence: "On the EV2-A plan I'm assuming, the lower rate period is already open. I have no wait to estimate." }
  }
  if (historyUnavailable) {
    return { ...result, reason: 'history_unavailable', sentence: "I can't read my local Pod history to make that estimate." }
  }
  if (evenings.length < MIN_EVENINGS) {
    return { ...result, reason: 'insufficient_evening_history',
      sentence: `I need at least ${MIN_EVENINGS} evenings with enough flow readings to estimate whether the tank will last tonight. ${eveningCoverageSentence(result)}` }
  }

  // Align nights by time before midnight. Start at the charge sample
  // so the estimate also accounts for use since that sample.
  const from = observation.time - window.start
  if (from < -EVENING_MS) {
    return { ...result, reason: 'insufficient_evening_history',
      sentence: "I need a tank reading at or after 3 pm Pacific to estimate how much hot water will last until midnight." }
  }
  const totals = []
  for (const { intervals } of evenings) {
    let covered = 0
    let gallons = 0
    for (const interval of intervals) {
      const duration = Math.max(0, interval.to - Math.max(from, interval.from))
      covered += duration
      gallons += duration / MINUTE_MS * interval.rate
    }
    // Scale only for gaps in the matching hours. Earlier readings can't
    // establish zero use during an entirely unobserved stretch.
    if (covered) totals.push(gallons * -from / covered)
  }
  if (totals.length < MIN_EVENINGS) {
    return { ...result, reason: 'insufficient_evening_history',
      sentence: "I need flow readings for the remaining time before midnight on at least three evenings to estimate whether the tank will last." }
  }
  const caveat = result.evenings.some((evening) => evening.estimated)
    ? ' My estimate leans on partial evenings.' : ''
  // Use the largest adjusted draw and round up to whole gallons for a cautious estimate.
  const estimate = Math.ceil(Math.max(...totals))
  const lasts = charge >= reserve && estimate <= usable
  const budget = `I've got ${quantity(charge, 'gallon', 1)} in the tank, with the ${reserveLabel} reserve set at ${quantity(reserve, 'gallon', 1)}.`
  const judgment = lasts ? "I think we should still have our reserve" : 'My estimate puts us below reserve'
  return { ...result, availability: 'available', reason: null,
    lasts_to_next_charge: lasts, estimated_draw_gal: estimate,
    sentence: `${judgment} at midnight Pacific, when I expect the lower EV2-A rate to start. ${budget} I'd expect up to ${quantity(estimate, 'gallon')} of hot water use if we follow the same routine. ${eveningCoverageSentence(result)} I've left out home heating and heat lost from the tank.${caveat}` }
}
