import { refillAnswer } from './refill.mjs'
import { forecastAnswer } from './forecast.mjs'
import { budgetValue, describeTank, readingAge, readiness } from './model.mjs'
import { classifyDraw, GALLONS_PER_SHARED_BATH, isDraw, joinDraws, LOGGER_SAMPLE_MINUTES,
  MINUTE_MS, sampleDraw } from './flow.mjs'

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
  const count = gallons === null ? null : Math.floor(budgetValue(gallons / perUse))
  return Number.isSafeInteger(count) ? count : null
}

const uses = (count, unit) => count === 1 ? unit : unit + 's'

// Shower and bath counts are alternatives. Only the mixed count spends
// a bath first. Household sizes do not change the flow classifier.
function hotWaterCapacity(meta, plan, { galPerShower, galPerBath }) {
  const { reserve_gal: reserve, gallons_above_reserve: aboveReserve } = plan.budget
  const perBath = Number.isFinite(galPerBath) && galPerBath > 0 ? galPerBath : GALLONS_PER_SHARED_BATH
  const perShower = Number.isFinite(galPerShower) && galPerShower > 0 ? galPerShower : DEFAULT_GALLONS_PER_SHOWER
  const baths = fullUses(aboveReserve, perBath)
  const showers = fullUses(aboveReserve, perShower)
  const afterBath = baths > 0 ? fullUses(budgetValue(aboveReserve - perBath), perShower) : null
  let sentence = "I can't count showers or baths without a tank reading in gallons."
  if (meta.status === 'stale') {
    sentence = `My last tank reading is ${readingAge(meta.ageSeconds)} old, so it's stale. I need a fresh reading to count showers and baths.`
  } else if (baths !== null || showers !== null) {
    const counts = []
    if (showers !== null) counts.push(`${showers} ${uses(showers, 'shower')}`)
    if (baths !== null) counts.push(`${baths} shared ${uses(baths, 'bath')}`)
    const capacity = counts.join(' or ')
    const together = afterBath === null ? '' : ` After one shared bath, I'd have room for an estimated ${afterBath} ${uses(afterBath, 'shower')}.`
    sentence = `I'd budget for an estimated ${capacity}.${together} I've got about ${Math.round(aboveReserve)} gallons above the ${reserve}-gallon ${plan.label} reserve. I use estimates of ${perShower} gallons per shower and ${perBath} gallons per shared bath.${plan.caution}`
  } else if (aboveReserve !== null) {
    sentence = "Those shower and bath counts are too big for me to report."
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
  const rounded = gpm === null ? null : round(gpm, 3)
  const spokenGpm = rounded > 0 && isDraw(rounded) === inUse ? rounded : gpm
  const stale = meta.status === 'stale' ? `My last flow reading is ${readingAge(meta.ageSeconds)} old, so it's stale.` : "I don't have a flow reading."
  const trickle = flowing && !inUse ? "I see a trickle below the threshold for a likely draw." : null
  const verdict = trickle ?? (inUse ? "Yes, hot water's flowing." : 'No.')
  const runningSentence = inUse === null ? `I can't tell if the hot water is running. ${stale}`
    : `${verdict} My latest hot water flow reading is ${spokenGpm} gpm.`
  const run = inUse ? draw : null
  const minutes = run ? (run.through - run.start) / MINUTE_MS : null
  const sustained = inUse === null ? null : (run?.sampleCount ?? 0) > 1
  const classification = classifyDraw(run)
  const likelyShower = inUse === null ? null : classification === 'likely_shower'
  const likelyBath = inUse === null ? null : classification === 'likely_bath'
  const gallons = sustained ? round(run.gallons, 2) : null
  const loggerSampling = meta.source === 'logger-db'
  let showerSentence = inUse === null ? `I can't tell if someone is in the shower. ${stale}`
    : trickle ?? "I don't see a hot water draw in my latest reading."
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

// A stale tank can still describe the past. Current activity and remaining
// uses require fresh evidence. Keep each judgment with its sentence so Siri
// and agents report the same limits as the dashboard.
export function ownerAnswers(observation, meta, draw, measuredTrend, options) {
  const reading = meta.status === 'unavailable' ? null : observation
  const tank = reading?.ThermalBattery
  const plan = readiness(reading, meta, options)
  const summary = describeTank(reading, meta, plan)
  const capacity = hotWaterCapacity(meta, plan, options)
  return {
    tank_state: {
      ...plan.budget, planned_gal: plan.planned_gal, enough_for_plan: plan.enough_for_plan,
      ...tank, ...summary, trend: meta.status === 'fresh' ? measuredTrend ?? summary.trend : null,
      availability: availability(tank?.percent ?? tank?.equivalentGallons ?? null),
      equivalentAtFahrenheit: 110,
      tank_temp_f: reading?.TankTemp.fahrenheit ?? null,
      hot_water_temp_f: reading?.HotWaterTemp.fahrenheit ?? null,
    },
    showers_available: capacity,
    time_to_full: refillAnswer(reading, meta, options.window, options.charging),
    will_it_last: forecastAnswer({ capacity, reserveLabel: plan.label,
      meta, observation: reading, window: options.window, evenings: options.evenings }),
    ...drawAnswers(reading, meta, draw),
  }
}
