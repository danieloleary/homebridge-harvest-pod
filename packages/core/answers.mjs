import { duration, flowRate, quantity } from './speech.mjs'
import { temperatureSafety } from './temperature-safety.mjs'
import { refillAnswer } from './refill.mjs'
import { comfortLedger } from './comfort.mjs'
import { forecastAnswer } from './forecast.mjs'
import { agedReading, budgetValue, describeTank, readiness } from './model.mjs'
import { classifyDraw, GALLONS_PER_SHARED_BATH, isDraw, joinDraws, LOGGER_SAMPLE_MINUTES,
  MINUTE_MS, sampleDraw } from './flow.mjs'

const DEFAULT_GALLONS_PER_SHOWER = 10

const round = (value, places) => Number(value.toFixed(places))
// Display equivalents only. Safety and budget comparisons use the original readings.
export const liters = gallons => Number.isFinite(gallons) ? round(gallons * 3.785411784, 3) : null
export const celsius = degreesF => Number.isFinite(degreesF) ? round((degreesF - 32) * 5 / 9, 3) : null
const clock = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'UTC', timeZoneName: 'short' })
const availability = (value) => value === null ? 'unavailable' : 'available'

// A native run can only reach back to samples this process saw. The logger
// can reconstruct a run across restarts by walking backward to the first break.
export function currentDraw(observation, earlierDraw, flowBefore, historyFloor = -Infinity) {
  const sample = sampleDraw(observation.time, observation.WaterFlow.gallonsPerMinute)
  if (!sample) return null
  // Below a clock reset boundary only successive accepted samples establish continuity.
  if (!flowBefore || observation.time <= historyFloor) return joinDraws(earlierDraw, sample) ?? sample

  let draw = sample
  try {
    for (const { time, gpm } of flowBefore(observation.observedAt)) {
      if (time < historyFloor) break
      if (time === draw.start) continue
      const joined = joinDraws(sampleDraw(time, gpm), draw)
      if (!joined) break
      draw = joined
    }
  } catch {
    // The latest rate still supports a point-in-time answer when history is unreadable.
    return sample
  }
  return draw
}

// One whole household use must fit within the supported volume range.
function drawSize(value, fallback) {
  if (value == null) return fallback
  return Number.isFinite(value) && value >= 1 && value <= 2000 ? value : null
}

function fullUses(gallons, perUse) {
  const count = gallons === null || perUse === null ? null : Math.floor(budgetValue(gallons / perUse))
  return Number.isSafeInteger(count) ? count : null
}

const uses = (count, unit) => count === 1 ? unit : unit + 's'

// The reserve is a read-only estimate of volume available for household use.
// Shower and bath counts are alternatives. Only the mixed count spends
// a bath first. Household sizes do not change the flow classifier.
function hotWaterCapacity(meta, plan, { galPerShower, galPerBath }) {
  const { reserve_gal: reserve, gallons_above_reserve: aboveReserve } = plan.budget
  const perBath = drawSize(galPerBath, GALLONS_PER_SHARED_BATH)
  const perShower = drawSize(galPerShower, DEFAULT_GALLONS_PER_SHOWER)
  const baths = fullUses(aboveReserve, perBath)
  const showers = fullUses(aboveReserve, perShower)
  const afterBath = baths > 0 ? fullUses(budgetValue(aboveReserve - perBath), perShower) : null
  let sentence = "I can't count showers or baths without a tank reading in gallons."
  const age = agedReading(meta, 'tank reading')
  if (age) {
    sentence = age + ' I need a fresh reading to count showers and baths.'
  } else if (reserve === null) {
    sentence = "I need a valid reserve to count showers and baths."
  } else if (baths !== null || showers !== null) {
    const counts = []
    if (showers !== null) counts.push(`${showers} ${uses(showers, 'shower')}`)
    if (baths !== null) counts.push(`${baths} shared ${uses(baths, 'bath')}`)
    const capacity = showers === 0 && baths === 0
      ? "I'd be careful here. I don't have enough above the reserve for a full shower or a shared bath."
      : `I'd budget for an estimated ${counts.join(' or ')}.`
    const together = afterBath === null ? '' : afterBath === 0
      ? " After one shared bath, I'd be short of a full shower."
      : ` After one shared bath, I'd have room for an estimated ${afterBath} ${uses(afterBath, 'shower')}.`
    const sizes = [
      perShower === null ? null : `${quantity(perShower, 'gallon')} per shower`,
      perBath === null ? null : `${quantity(perBath, 'gallon')} per shared bath`,
    ].filter(Boolean)
    sentence = `${capacity}${together} I've got ${quantity(aboveReserve, 'gallon')} above the ${plan.label} reserve of ${quantity(reserve, 'gallon')}. I use estimates of ${sizes.join(' and ')}.${plan.caution}`
  } else if (aboveReserve !== null) {
    sentence = "I need valid gallon estimates per shower and shared bath."
  }
  return { availability: availability(baths ?? showers), showers_available: showers, baths_available: baths,
    showers_after_one_bath: afterBath, ...plan.budget,
    gal_per_shower: perShower, gal_per_shared_bath: perBath, sentence }
}

function drawAnswers(observation, meta, draw) {
  const gpm = meta.status === 'fresh' ? observation.WaterFlow.gallonsPerMinute : null
  const inUse = gpm === null ? null : isDraw(gpm)
  const flowing = meta.status === 'fresh' ? observation.WaterFlow.active : null
  const current = { measured_flow: flowing, availability: availability(inUse), in_use: inUse, hot_water_gpm: gpm }
  // Keep tiny positive rates distinct from zero and from a qualifying draw.
  const missing = agedReading(meta, 'flow reading') ?? "I don't have a flow reading."
  const trickle = flowing && !inUse ? "I see a trickle of hot water." : null
  const verdict = trickle ?? (inUse ? "I see hot water flowing." : "I don't see hot water flowing.")
  const runningSentence = inUse === null ? `I can't tell if the hot water is running. ${missing}`
    : `${verdict} My latest hot water flow reading is ${flowRate(gpm)}.`
  const run = inUse ? draw : null
  const minutes = run ? (run.through - run.start) / MINUTE_MS : null
  const sustained = inUse === null ? null : (run?.sampleCount ?? 0) > 1
  const classification = classifyDraw(run)
  const likelyShower = inUse === null ? null : classification === 'likely_shower'
  const likelyBath = inUse === null ? null : classification === 'likely_bath'
  const gallons = sustained ? round(run.gallons, 2) : null
  const loggerSampling = meta.source === 'logger-db'
  let showerSentence = inUse === null ? `I can't tell if someone is in the shower. ${missing}`
    : trickle ?? "I don't see hot water flowing in my latest reading."
  if (run) {
    const firstSeen = `I first saw flow at ${clock.format(run.start)}.`
    const estimate = sustained
      ? `I've counted about ${duration(minutes * 60)} and ${quantity(gallons, 'gallon')} so far.`
      : 'I need another reading while the water is flowing to estimate the time and gallons.'
    const cadence = loggerSampling ? `I get a flow reading from the logger about every ${LOGGER_SAMPLE_MINUTES} minutes.` : 'I get flow readings periodically.'
    const activity = likelyBath ? "From my readings, that's likely a bath fill." : likelyShower ? "From my readings, that's likely a shower." : 'I can see hot water flowing.'
    showerSentence = `${activity} ${firstSeen} ${estimate} ${cadence}`
  }
  return {
    hot_water_running: { ...current, sentence: runningSentence },
    shower_in_progress: {
      ...current, sustained, likely_shower: likelyShower, likely_bath: likelyBath,
      draw_started_at: run ? new Date(run.start).toISOString() : null,
      minutes_so_far: minutes === null ? null : round(minutes, 2), approximate_gallons: gallons,
      flow_samples: run?.sampleCount ?? 0, nominal_sample_minutes: loggerSampling ? LOGGER_SAMPLE_MINUTES : null,
      sentence: showerSentence,
    },
  }
}

// Power can show operation or idle. Loss of a reading cannot identify an
// equipment outage, and a readable logger cannot prove the pump is online.
function heatPumpAnswer(observation, meta, failure) {
  const pump = observation?.HeatPump
  const age = agedReading(meta, pump?.running == null ? 'Pod reading' : 'heat pump reading')
  if (age) {
    const evidence = meta.status === 'stale' && pump?.running == null ? age + ' I had no heat pump power reading then.' : age
    return { pump_status: 'stale', sentence: evidence + " I can't tell if the heat pump is running now." }
  }
  if (pump?.running == null) {
    let why = "I don't have a current power reading."
    if (failure && failure.code !== 'poll_callback_failed') {
      if (meta.source === 'logger-db') why = "I can't read the logger to check."
      else why = failure.code === 'network_error' ? "I can't reach the Pod to check." : "I can't get a usable reading from the Pod."
    }
    return { pump_status: 'unavailable', sentence: `I can't tell if the heat pump is running. ${why}` }
  }
  const power = quantity(pump.watts, 'watt')
  return pump.running
    ? { pump_status: 'running', sentence: `My heat pump is running, drawing ${power}.` }
    : { pump_status: 'idle', sentence: `My heat pump is resting, and I'm seeing ${power}.` }
}

// A stale tank can still describe the past. Current activity and remaining
// uses require fresh evidence. Keep each judgment with its sentence so Siri
// and agents report the same limits as the dashboard.
export function ownerAnswers(observation, meta, draw, measuredTrend, options, failure) {
  const reading = meta.status === 'unavailable' ? null : observation
  const tank = reading?.ThermalBattery
  const plan = readiness(reading, meta, options)
  const summary = describeTank(reading, meta, plan, options.temperatureUnit)
  const capacity = hotWaterCapacity(meta, plan, options)
  const pump = heatPumpAnswer(reading, meta, failure)
  const tankF = reading?.TankTemp.fahrenheit ?? null
  const mixedF = reading?.HotWaterTemp.fahrenheit ?? null
  const safety = temperatureSafety(meta, tankF, mixedF, options.temperatureUnit)
  const chargeNotice = {
    temperature_disagreement: 'My tank top is too cool to confirm a full charge. I’ve paused water estimates.',
    gallon_disagreement: 'My tank readings disagree. I’ve paused water estimates.',
    rejected: 'I can’t verify the stored heat, so I’ve left out water estimates.',
    capacity_disagreement: 'My logger charge disagrees with the assumed tank size.',
    above_nominal: 'My stored heat exceeds nominal capacity. My gauge ends at 100 percent.',
    invalid_percent: 'I discarded an invalid logger percentage.',
  }[tank?.chargeIssue] ?? null
  const tankPoint = reading?.tankPoint ?? (tankF === null ? 'unavailable' : 'supply')
  const sentence = chargeNotice && meta.status === 'fresh' && tank?.equivalentGallons == null && tank?.percent == null
    ? [] : [summary.sentence]
  if (chargeNotice) sentence.push(chargeNotice)
  if (reading?.tankPoint === 'unavailable') sentence.push('I can’t verify the tank top probe.')
  if (tankPoint === 'supply') sentence.push('My Tank Temp measures supply water at the Pod.')
  if (pump.pump_status === 'unavailable') sentence.push(pump.sentence)
  if (tankF !== null || mixedF !== null) sentence.push(safety.sentence)
  const forecast = forecastAnswer({ capacity, reserveLabel: plan.label,
    meta, observation: reading, window: options.window, evenings: options.evenings,
    historyUnavailable: options.historyUnavailable })
  return {
    heat_pump_state: pump,
    tank_state: {
      ...plan.budget, planned_gal: plan.planned_gal, enough_for_plan: plan.enough_for_plan,
      ...tank, tankPoint, chargeNotice,
      chargeSource: tank?.percent == null ? null : tank.capacitySource ?? 'logger',
      trend: meta.status === 'fresh' ? measuredTrend ?? summary.trend : null,
      sentence: sentence.join(' '),
      availability: availability(tank?.percent ?? tank?.equivalentGallons ?? null),
      equivalentAtFahrenheit: 110, equivalentAtCelsius: celsius(110),
      equivalentLiters: liters(tank?.equivalentGallons),
      capacityEquivalentLiters: liters(tank?.capacityEquivalentGallons),
      tank_temp_c: celsius(tankF), hot_water_temp_c: celsius(mixedF),
      tank_temp_f: tankF,
      hot_water_temp_f: mixedF,
      temperature_safety: safety,
    },
    showers_available: capacity,
    time_to_full: refillAnswer(reading, meta, options.window, options.charging, options.historyUnavailable),
    will_it_last: forecast,
    comfort_ledger: comfortLedger(meta, options.comfort, forecast, reading),
    ...drawAnswers(reading, meta, draw),
  }
}
