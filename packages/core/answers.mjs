import { temperatureSafety } from './temperature-safety.mjs'
import { refillAnswer } from './refill.mjs'
import { forecastAnswer } from './forecast.mjs'
import { readingAge, tankSummary } from './model.mjs'
import { classifyDraw, GALLONS_PER_SHARED_BATH, isDraw, joinDraws, LOGGER_SAMPLE_MINUTES,
  MINUTE_MS, sampleDraw } from './flow.mjs'

const DEFAULT_RESERVE_GALLONS = 60
const DEFAULT_GALLONS_PER_SHOWER = 10

const round = (value, places) => Number(value.toFixed(places))
const minute = (minutes) => minutes === 1 ? 'minute' : 'minutes'
const clock = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', timeZoneName: 'short' })
const availability = (value) => value === null ? 'unavailable' : 'available'

// A native run can only reach back to samples this process saw. The logger
// can reconstruct a run across restarts by walking backward to the first break.
export function currentDraw(observation, earlierDraw, flowBefore) {
  const sample = sampleDraw(observation.time, observation.WaterFlow.gallonsPerMinute)
  if (!sample) return null
  if (!flowBefore) return joinDraws(earlierDraw, sample) ?? sample

  let draw = sample
  try {
    for (const { time, gpm } of flowBefore(observation.observedAt)) {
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

function fullUses(gallons, perUse) {
  const count = gallons === null ? null : Math.floor(gallons / perUse)
  return Number.isSafeInteger(count) ? count : null
}

const uses = (count, unit) => count === 1 ? unit : unit + 's'
const reserveLabels = { configured: 'configured', pod_properties: 'Pod', default: 'estimated default' }

// Read-only rule: reserve is a volume assumption for estimating capacity.
// Never use it to advise changing reserve, temperature, or charge timing, or
// to control the Pod, thermostat, or Homebridge.
// Budget complete uses above reserve. An explicit zero overrides the Pod,
// and 60 equivalent gallons is the fallback when neither supplies a reserve.
// At the default 10 gallons per shower, a 30-gallon shared bath spends three
// showers from the same budget. Only the after-bath count combines the two.
function hotWaterCapacity(observation, meta, { reserveGallons, galPerShower }) {
  const soc = meta.status === 'fresh' ? observation.ThermalBattery.equivalentGallons : null
  const podReserve = observation?.reserveEquivalentGallons
  const configured = Number.isFinite(reserveGallons) && reserveGallons >= 0
  const reserve = configured ? reserveGallons : podReserve ?? DEFAULT_RESERVE_GALLONS
  const reserveSource = configured ? 'configured' : podReserve != null ? 'pod_properties' : 'default'
  const perShower = Number.isFinite(galPerShower) && galPerShower > 0 ? galPerShower : DEFAULT_GALLONS_PER_SHOWER
  const aboveReserve = soc === null ? null : Math.max(0, soc - reserve)
  const baths = fullUses(aboveReserve, GALLONS_PER_SHARED_BATH)
  const showers = fullUses(aboveReserve, perShower)
  const afterBath = baths > 0 ? fullUses(aboveReserve - GALLONS_PER_SHARED_BATH, perShower) : null
  let sentence = "I can't count showers or baths without a tank reading in gallons."
  if (meta.status === 'stale') {
    sentence = `My last tank reading is ${readingAge(meta.ageSeconds)} old, so it's stale. I need a fresh reading to count showers and baths.`
  } else if (baths !== null || showers !== null) {
    const counts = []
    if (showers !== null) counts.push(`${showers} ${uses(showers, 'shower')}`)
    if (baths !== null) counts.push(`${baths} shared ${uses(baths, 'bath')}`)
    const capacity = counts.join(' or ')
    const together = afterBath === null ? '' : ` After one shared bath, I'd have room for an estimated ${afterBath} ${uses(afterBath, 'shower')}.`
    sentence = `I'd budget for an estimated ${capacity}.${together} I've got about ${round(aboveReserve, 2)} gallons above the ${reserve}-gallon ${reserveLabels[reserveSource]} reserve. I use estimates of ${perShower} gallons per shower and ${GALLONS_PER_SHARED_BATH} gallons per shared bath.`
  } else if (aboveReserve !== null) {
    sentence = "Those shower and bath counts are too big for me to report."
  }
  return { availability: availability(baths ?? showers), showers_available: showers, baths_available: baths,
    showers_after_one_bath: afterBath, soc_gal: soc, reserve_gal: reserve, reserve_source: reserveSource,
    gallons_above_reserve: aboveReserve, gal_per_shower: perShower, gal_per_shared_bath: GALLONS_PER_SHARED_BATH, sentence }
}

function drawAnswers(observation, meta, draw) {
  const gpm = meta.status === 'fresh' ? observation.WaterFlow.gallonsPerMinute : null
  const inUse = gpm === null ? null : isDraw(gpm)
  const current = { availability: availability(inUse), in_use: inUse, hot_water_gpm: gpm }
  const roundedGpm = gpm === null ? null : round(gpm, 3)
  // Rounding just below the draw threshold could make a spoken “no” sound like a “yes”.
  const spokenGpm = isDraw(roundedGpm) === inUse ? roundedGpm : gpm
  const stale = meta.status === 'stale' ? `My last flow reading is ${readingAge(meta.ageSeconds)} old, so it's stale.` : "I don't have a flow reading."
  const runningSentence = inUse === null ? `I can't tell if the hot water is running. ${stale}`
    : `${inUse ? "Yes, hot water's flowing." : 'No.'} My latest hot water flow reading is ${spokenGpm} gpm.`
  const run = inUse ? draw : null
  const minutes = run ? (run.through - run.start) / MINUTE_MS : null
  const sustained = inUse === null ? null : (run?.sampleCount ?? 0) > 1
  const classification = classifyDraw(run)
  const likelyShower = inUse === null ? null : classification === 'likely_shower'
  const likelyBath = inUse === null ? null : classification === 'likely_bath'
  const gallons = sustained ? round(run.gallons, 2) : null
  const loggerSampling = meta.source === 'logger-db'
  let showerSentence = inUse === null ? `I can't tell if someone is in the shower. ${stale}`
    : "I don't see a hot water draw in my latest reading."
  if (run) {
    const firstSeen = `I first saw flow at ${clock.format(run.start)}.`
    const duration = round(minutes, 2)
    const estimate = sustained
      ? `That's about ${duration} ${minute(duration)} and ${gallons} gallons through my latest reading.`
      : 'I need a second flowing sample to estimate the time and gallons.'
    const cadence = loggerSampling ? `The logger gives me a flow reading about every ${LOGGER_SAMPLE_MINUTES} minutes.` : 'I get flow readings periodically.'
    const activity = likelyBath ? "That's likely a bath fill." : likelyShower ? "That's likely a shower." : 'I can see hot water flowing.'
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
  if (meta.status === 'stale') {
    const age = readingAge(meta.ageSeconds)
    const evidence = pump?.running == null
      ? `My last telemetry reading is ${age} old, so it's stale. It had no heat pump power reading.`
      : `My last heat pump reading is ${age} old, so it's stale.`
    return { pump_status: 'stale', sentence: evidence + " I can't tell if the heat pump is running now." }
  }
  if (pump?.running == null) {
    let why = "I don't have a current power reading."
    if (failure) {
      if (meta.source === 'logger-db') why = "I can't read the logger to check."
      else why = failure.code === 'network_error' ? "I can't reach the Pod to check." : "I can't read usable telemetry from the Pod."
    }
    return { pump_status: 'unavailable', sentence: `I can't tell if the heat pump is running. ${why}` }
  }
  const power = `${pump.watts} ${pump.watts === 1 ? 'watt' : 'watts'}`
  return pump.running
    ? { pump_status: 'running', sentence: `Yes, the heat pump's running and drawing ${power}.` }
    : { pump_status: 'idle', sentence: `No, the heat pump isn't running, and I'm seeing ${power}.` }
}

// A stale tank can still describe the past. Current activity and remaining
// uses require fresh evidence. Keep each judgment with its sentence so Siri
// and agents report the same limits as the dashboard.
export function ownerAnswers(observation, meta, draw, measuredTrend, options, failure) {
  const reading = meta.status === 'unavailable' ? null : observation
  const tank = reading?.ThermalBattery
  const summary = tankSummary(reading, meta, options.plannedGallons)
  const capacity = hotWaterCapacity(reading, meta, options)
  const pump = heatPumpAnswer(reading, meta, failure)
  const tankF = reading?.TankTemp.fahrenheit ?? null
  const mixedF = reading?.HotWaterTemp.fahrenheit ?? null
  const safety = temperatureSafety(meta, tankF, mixedF)
  const sentence = [summary.sentence]
  if (pump.pump_status === 'unavailable') sentence.push(pump.sentence)
  if (tankF !== null || mixedF !== null) sentence.push(safety.sentence)
  return {
    heat_pump_state: pump,
    tank_state: {
      ...tank, trend: meta.status === 'fresh' ? measuredTrend ?? summary.trend : null,
      sentence: sentence.join(' '),
      availability: availability(tank?.percent ?? tank?.equivalentGallons ?? null),
      equivalentAtFahrenheit: 110,
      tank_temp_f: tankF,
      hot_water_temp_f: mixedF,
      temperature_safety: safety,
    },
    showers_available: capacity,
    time_to_full: refillAnswer(reading, meta, options.window, options.charging),
    will_it_last: forecastAnswer({ capacity, reserveLabel: reserveLabels[capacity.reserve_source],
      meta, observation: reading, window: options.window, evenings: options.evenings }),
    ...drawAnswers(reading, meta, draw),
  }
}
