import { tankSummary } from './model.mjs'

const MINUTE_MS = 60_000
const LOGGER_SAMPLE_MINUTES = 5
const FLOW_THRESHOLD_GPM = 0.3
const SHOWER_MINUTES = 3
const DEFAULT_RESERVE_GALLONS = 60
const DEFAULT_GALLONS_PER_SHOWER = 10

const isDraw = (gpm) => Number.isFinite(gpm) && gpm >= FLOW_THRESHOLD_GPM
const round = (value, places) => Number(value.toFixed(places))
const minute = (minutes) => minutes === 1 ? 'minute' : 'minutes'
const clock = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', timeZoneName: 'short' })
const availability = (value) => value === null ? 'unavailable' : 'available'

function sampleDraw(time, gpm) {
  return Number.isFinite(time) && isDraw(gpm)
    ? { start: time, through: time, gpm, sampleCount: 1, gallons: 0 } : null
}

function joinDraws(earlier, later) {
  if (!earlier) return null
  const minutes = (later.start - earlier.through) / MINUTE_MS
  // Allow timing jitter and break the run when an interval could hide a missed logger sample.
  if (minutes <= 0 || minutes >= LOGGER_SAMPLE_MINUTES * 1.5) return null
  return { ...later, start: earlier.start, sampleCount: earlier.sampleCount + later.sampleCount,
    gallons: earlier.gallons + minutes * earlier.gpm + later.gallons }
}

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

function showerCapacity(observation, meta, { reserveGallons, galPerShower }) {
  const soc = meta.status === 'fresh' ? observation.ThermalBattery.equivalentGallons : null
  const podReserve = observation?.reserveEquivalentGallons
  const configured = Number.isFinite(reserveGallons) && reserveGallons >= 0
  const reserve = configured ? reserveGallons : podReserve ?? DEFAULT_RESERVE_GALLONS
  const reserveSource = configured ? 'configured' : podReserve != null ? 'pod_properties' : 'default'
  const perShower = Number.isFinite(galPerShower) && galPerShower > 0 ? galPerShower : DEFAULT_GALLONS_PER_SHOWER
  const aboveReserve = soc === null ? null : Math.max(0, soc - reserve)
  const count = aboveReserve === null ? null : Math.floor(aboveReserve / perShower)
  const showers = Number.isSafeInteger(count) ? count : null
  const reserveLabel = { configured: 'configured', pod_properties: 'Pod', default: 'default' }[reserveSource]
  let sentence = 'The shower count is unavailable because the tank gallons are unavailable.'
  if (meta.status === 'stale') {
    sentence = `The shower count is unavailable. The last tank reading is ${Math.floor(meta.ageSeconds / 60)} minutes old.`
  } else if (showers !== null) {
    sentence = `An estimated ${showers} ${showers === 1 ? 'shower' : 'showers'}. About ${round(aboveReserve, 2)} gallons above the ${reserve}-gallon ${reserveLabel} reserve, at ${perShower} gallons per shower.`
  } else if (count !== null) {
    sentence = 'The shower count is too large to report. Check the amount of hot water per shower.'
  }
  return { availability: availability(showers), showers_available: showers, soc_gal: soc, reserve_gal: reserve,
    reserve_source: reserveSource, gallons_above_reserve: aboveReserve, gal_per_shower: perShower, sentence }
}

function drawAnswers(observation, meta, draw) {
  const gpm = meta.status === 'fresh' ? observation.WaterFlow.gallonsPerMinute : null
  const inUse = gpm === null ? null : isDraw(gpm)
  const current = { availability: availability(inUse), in_use: inUse, hot_water_gpm: gpm }
  const roundedGpm = gpm === null ? null : round(gpm, 3)
  const spokenGpm = isDraw(roundedGpm) === inUse ? roundedGpm : gpm
  const stale = meta.status === 'stale' ? `The last flow reading is ${Math.floor(meta.ageSeconds / 60)} minutes old.` : 'A flow reading is unavailable.'
  const runningSentence = inUse === null ? `I can't tell if the hot water is running. ${stale}`
    : `${inUse ? 'Yes' : 'No'}. The latest hot water flow is ${spokenGpm} gpm.`
  const run = inUse ? draw : null
  const minutes = run ? (run.through - run.start) / MINUTE_MS : null
  const sustained = inUse === null ? null : (run?.sampleCount ?? 0) > 1
  const likelyShower = inUse === null ? null : sustained && minutes >= SHOWER_MINUTES
  const gallons = sustained ? round(run.gallons, 2) : null
  const loggerSampling = meta.source === 'logger-db'
  let showerSentence = inUse === null ? `I can't tell if someone is in the shower. ${stale}`
    : 'No hot water draw is showing in the latest sample.'
  if (run) {
    const firstSeen = `First seen at ${clock.format(run.start)}.`
    const duration = round(minutes, 2)
    const estimate = sustained
      ? `About ${duration} ${minute(duration)} and ${gallons} gallons through the latest sample.`
      : 'Duration and gallon estimates need a second flowing sample.'
    const cadence = loggerSampling ? `The logger samples about every ${LOGGER_SAMPLE_MINUTES} minutes.` : 'Flow is sampled periodically.'
    showerSentence = `${likelyShower ? 'Likely a shower.' : 'Hot water is running.'} ${firstSeen} ${estimate} ${cadence}`
  }
  return {
    hot_water_running: { ...current, sentence: runningSentence },
    shower_in_progress: {
      ...current, sustained, likely_shower: likelyShower,
      draw_started_at: run ? new Date(run.start).toISOString() : null,
      minutes_so_far: minutes === null ? null : round(minutes, 2), approximate_gallons: gallons,
      flow_samples: run?.sampleCount ?? 0, nominal_sample_minutes: loggerSampling ? LOGGER_SAMPLE_MINUTES : null,
      sentence: showerSentence,
    },
  }
}

export function ownerAnswers(observation, meta, draw, measuredTrend, options) {
  const reading = meta.status === 'unavailable' ? null : observation
  const tank = reading?.ThermalBattery
  const summary = tankSummary(reading, meta, options.plannedGallons)
  return {
    tank_state: {
      ...tank, ...summary, trend: meta.status === 'fresh' ? measuredTrend ?? summary.trend : null,
      availability: availability(tank?.percent ?? tank?.equivalentGallons ?? null),
      equivalentAtFahrenheit: 110,
      tank_temp_f: reading?.TankTemp.fahrenheit ?? null,
      hot_water_temp_f: reading?.HotWaterTemp.fahrenheit ?? null,
    },
    showers_available: showerCapacity(reading, meta, options),
    ...drawAnswers(reading, meta, draw),
  }
}
