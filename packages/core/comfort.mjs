import { MAX_SAMPLE_GAP_MS, MINUTE_MS } from './flow.mjs'
import { agedReading, tankCharging } from './model.mjs'

const HOUR = 60 * MINUTE_MS
const MIN_DAYS = 3
const MIN_COVERAGE = 0.85
const round = value => Number(value.toFixed(2))
const median = values => {
  const sorted = [...values].sort((a, b) => a - b)
  const middle = Math.floor(sorted.length / 2)
  return (sorted[middle] + sorted[Math.floor((sorted.length - 1) / 2)]) / 2
}

// Integrate only intervals bracketed by measurements at the logger cadence.
// Morning energy uses pump watts; the schedule also needs charge endpoints
// and evidence distinguishing tank charging from concurrent heating/draws.
function intervals(rows, from, to) {
  let covered = 0
  let energy = 0
  let runtime = 0
  let scheduleCovered = 0
  let charging = 0
  let idle = 0
  let gain = 0
  let charge = 0
  for (let index = 1; index < rows.length; index++) {
    const before = rows[index - 1]
    const after = rows[index]
    const gap = after.time - before.time
    if (after.time <= from) continue
    if (before.time >= to) break
    const span = Math.min(to, after.time) - Math.max(from, before.time)
    if (span <= 0 || gap >= MAX_SAMPLE_GAP_MS || before.HeatPump.watts === null || after.HeatPump.watts === null) continue
    covered += span
    if (before.HeatPump.running) runtime += span
    energy += before.HeatPump.watts * span / HOUR / 1000
    const first = before.ThermalBattery
    const last = after.ThermalBattery
    const refill = tankCharging(before)
    if (before.estimatesPaused || after.estimatesPaused || first.exactPercent === null || last.exactPercent === null ||
        first.equivalentGallons === null || last.equivalentGallons === null ||
        refill === null || tankCharging(after) === null) continue
    scheduleCovered += span
    charge += first.exactPercent * span
    gain += (last.equivalentGallons - first.equivalentGallons) * span / gap
    if (refill) charging += span
    if (!before.HeatPump.running) idle += span
  }
  return { covered, energy, runtime, scheduleCovered, charging, idle, gain, charge }
}

function longestWindow(hours, qualifies) {
  let best = null
  let run = null
  for (const hour of hours) {
    if (!qualifies(hour)) {
      run = null
      continue
    }
    run ??= { start_hour: hour, end_hour: hour }
    run.end_hour = hour + 1
    if (!best || run.end_hour - run.start_hour > best.end_hour - best.start_hour) best = { ...run }
  }
  return best
}

export const emptySchedule = () => ({
  time_zone: 'America/Los_Angeles', lookback_days: 7, minimum_days: MIN_DAYS,
  complete_days: 0, from: null, to: null, refill_window: null, trough: null, peak_coast: null,
})

// Both schedule learners use the same completed Pacific days. Check each
// elapsed hour separately, then pool a repeated clock hour into one vote.
// A skipped clock hour has no measurement and contributes no vote.
export function completeScheduleDays(rows, dayStarts, hourAt) {
  const days = []
  day: for (let index = 1; index < dayStarts.length; index++) {
    const start = dayStarts[index]
    const end = dayStarts[index - 1]
    const measurements = []
    for (let from = start; from < end; from += HOUR) {
      const value = intervals(rows, from, from + HOUR)
      if (value.scheduleCovered < HOUR * MIN_COVERAGE) continue day
      const hour = hourAt(from)
      const earlier = measurements[hour]
      if (earlier) {
        for (const field of ['scheduleCovered', 'charging', 'idle', 'gain', 'charge']) {
          value[field] += earlier[field]
        }
      }
      measurements[hour] = value
    }
    days.push({ start, end, measurements })
  }
  return days
}

export function observeComfort(rows, { days, morningStart, morningEnd, peakStart, peakEnd }) {
  const morning = intervals(rows, morningStart, morningEnd)
  const morningReport = {
    from: new Date(morningStart).toISOString(), to: new Date(morningEnd).toISOString(),
    requested_minutes: (morningEnd - morningStart) / MINUTE_MS,
    covered_minutes: morning.covered / MINUTE_MS,
    pump_kwh: morning.covered ? round(morning.energy) : null,
  }
  const peak = peakEnd > peakStart ? intervals(rows, peakStart, peakEnd) : null
  const peakReport = peak && {
    from: new Date(peakStart).toISOString(), to: new Date(peakEnd).toISOString(),
    requested_minutes: (peakEnd - peakStart) / MINUTE_MS, covered_minutes: peak.covered / MINUTE_MS,
    pump_runtime_minutes: peak.covered ? peak.runtime / MINUTE_MS : null,
    net_charge_change_gal: peak.scheduleCovered === peakEnd - peakStart ? round(peak.gain) : null,
  }
  const schedule = emptySchedule()
  const hours = Array.from({ length: 24 }, (_, hour) => hour)
  schedule.complete_days = days.length
  if (days.length) {
    schedule.from = new Date(days.at(-1).start).toISOString()
    schedule.to = new Date(days[0].end).toISOString()
  }
  if (days.length < MIN_DAYS) return { morning: morningReport, peak: peakReport, schedule }

  const votes = (hour, predicate) => days.filter(day => day.measurements[hour] && predicate(day.measurements[hour])).length
  const recurring = count => count >= MIN_DAYS && count > days.length / 2
  const refilling = hour => {
    const count = votes(hour, value => value.gain > 0 && value.charging >= value.scheduleCovered / 2)
    return recurring(count)
  }
  const coasting = hour => {
    const count = votes(hour, value => value.gain <= 0 && value.charge > 0 && value.idle >= value.scheduleCovered * 0.9)
    return recurring(count)
  }
  schedule.refill_window = longestWindow(hours, refilling)
  // EV2-A peak is an assumed price window. The idle/falling pattern inside
  // it is measured, and can be absent even when the tariff window exists.
  schedule.peak_coast = longestWindow(hours.slice(16, 21), coasting)
  const typicalCharge = hours.map(hour => {
    const readings = days.map(day => day.measurements[hour]).filter(Boolean)
    return median(readings.map(value => value.charge / value.scheduleCovered))
  })
  const low = Math.min(...typicalCharge)
  if (Math.max(...typicalCharge) - low >= 1) {
    schedule.trough = { hour: typicalCharge.indexOf(low), charge_percent: round(Math.max(0, Math.min(100, low))) }
  }
  return { morning: morningReport, peak: peakReport, schedule }
}

const hourLabel = hour => hour === 24 ? 'midnight' : `${hour % 12 || 12} ${hour < 12 ? 'am' : 'pm'}`
const windowLabel = window => `${hourLabel(window.start_hour)}–${hourLabel(window.end_hour)} Pacific`

export function learnedSentence(schedule) {
  const coverage = `I have enough tank and pump readings across ${schedule.complete_days} of the last ${schedule.lookback_days} midnight-to-midnight Pacific days.`
  if (schedule.complete_days < MIN_DAYS) {
    return `${coverage} I need at least ${MIN_DAYS} such days to learn the daily pattern.`
  }
  const refill = schedule.refill_window ? `I usually see a sustained refill window around ${windowLabel(schedule.refill_window)}.` : "I haven’t seen a recurring sustained refill window yet."
  const trough = schedule.trough
  const low = trough ? `I see the lowest median hourly charge around ${hourLabel(trough.hour)} Pacific, at ${Math.round(trough.charge_percent)} percent.` : "I haven’t seen a distinct trough yet."
  const coast = schedule.peak_coast ? `I usually see a peak coast around ${windowLabel(schedule.peak_coast)} on assumed EV2-A.` : "I haven’t seen a recurring peak coast yet."
  return `${coverage} ${refill} ${low} ${coast}`
}

export function comfortLedger(meta, comfort, forecast, observation) {
  const fresh = meta.status === 'fresh'
  // The previous day's morning and peak cannot become today's when a fresh
  // observation ages across Pacific midnight.
  const sameDay = !forecast.cheap_window_open || !comfort?.morning ||
    Date.parse(comfort.morning.from) >= Date.parse(forecast.cheap_window_starts_at)
  const morning = fresh && sameDay ? comfort?.morning ?? null : null
  const schedule = fresh ? comfort?.schedule ?? emptySchedule() : emptySchedule()
  const morningHeadline = morning?.pump_kwh != null
    ? `I estimate the heat pump used ${morning.pump_kwh} kWh this morning.`
    : 'I need covered morning power readings to estimate the warmth bought.'
  const warmth = morning?.pump_kwh != null
    ? `${morningHeadline} I had readings for ${round(morning.covered_minutes)} of ${round(morning.requested_minutes)} morning minutes through my last sample or noon Pacific. I can't establish the cost or room comfort from pump power.`
    : morningHeadline
  const peak = fresh && sameDay ? comfort?.peak ?? null : null
  const peakSentence = peak?.pump_runtime_minutes != null
    ? ` I saw the heat pump run for ${round(peak.pump_runtime_minutes)} of ${round(peak.covered_minutes)} observed peak minutes. My readings cover ${round(peak.covered_minutes)} of ${round(peak.requested_minutes)} elapsed peak minutes on assumed EV2-A.`
    : ''
  const needFresh = "I need a fresh tank reading to estimate tonight's hot water."
  const coast = fresh ? forecast.sentence + peakSentence : needFresh
  const vacationObservations = {
    heat_pump_running: fresh ? observation.HeatPump.running : null,
    heat_requested: fresh ? observation.HeatCall.active : null,
    tank_delivering_heat: fresh ? observation.tankDeliveringHeat : null,
  }
  const pump = vacationObservations.heat_pump_running
  const call = vacationObservations.heat_requested
  const vacation = "I can't read a vacation hold or tell whether the house is occupied." +
    (pump === null ? '' : pump ? ' I see the heat pump running.' : ' I see the heat pump resting.') +
    (call === null ? '' : call ? ' I see a call for heat.' : " I don't see a call for heat.")
  const age = agedReading(meta, 'Pod reading')
  let outlook = "I can't estimate tonight's hot water yet."
  if (!fresh) outlook = needFresh
  else if (forecast.lasts_to_next_charge === true) outlook = 'I expect to have enough hot water to stay at or above reserve at midnight Pacific.'
  else if (forecast.lasts_to_next_charge === false) outlook = 'My estimate puts us below reserve at midnight Pacific.'
  else if (forecast.reason === 'cheap_window_open') outlook = "I see the lower-rate window on my assumed rate plan is already open."
  const sentence = `${outlook} ${age ?? morningHeadline} I can't read a vacation hold.`
  return {
    availability: fresh && (morning?.pump_kwh != null || forecast.lasts_to_next_charge !== null || peak?.pump_runtime_minutes != null ||
      Object.values(vacationObservations).some(value => value !== null) || schedule.trough || schedule.refill_window || schedule.peak_coast)
      ? 'partial' : 'unavailable',
    warmth_bought_morning: morning, coast_tonight: {
      availability: forecast.availability, reason: forecast.reason,
      assumed_rate_plan: forecast.assumed_rate_plan, cheap_window_starts_at: forecast.cheap_window_starts_at,
      reserve_gal: fresh ? forecast.reserve_gal : null, reserve_source: forecast.reserve_source,
      lasts_to_next_charge: fresh ? forecast.lasts_to_next_charge : null,
      estimated_draw_gal: fresh ? forecast.estimated_draw_gal : null,
      gallons_above_reserve: fresh ? forecast.gallons_above_reserve : null,
      complete_evenings: fresh ? forecast.complete_evenings : 0, observed_peak: peak,
      sentence: coast,
    },
    vacation_hold: null, vacation_observations: vacationObservations, learned_schedule: schedule, morning_sentence: warmth,
    vacation_sentence: vacation, schedule_sentence: fresh ? learnedSentence(schedule) : 'I need a fresh reading to show the learned schedule.', sentence,
  }
}
