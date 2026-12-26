import { liters, celsius } from '../core/answers.mjs'
import { eveningCoverageSentence, forecastHorizonSentence } from '../core/forecast.mjs'
import { unitsFor } from './contracts.mjs'
import { KNOWN_FIRMWARE, safeError } from '../core/index.mjs'
import { instruments } from '../core/presentation.mjs'
import { temperatureSafety } from '../core/temperature-safety.mjs'
import { costSentence, flowSentence, healthSentence, houseSentence, recoverySentence, waterSentence } from './sentences.mjs'
import { flowSummary, heatRuntime } from '../core/history.mjs'
import { costReport, privateEvidence, recoveryReport } from './history.mjs'
import { completedPeriod, familyPlan, flowWatch, pacificDate, pacificMidnight, periodSummary } from './family.mjs'
import { duration, quantity, flowIdentitySentence } from '../core/speech.mjs'
import { measureCharging } from '../core/refill.mjs'
import { agedReading, authFix, podAuth } from '../core/model.mjs'

import { envelope } from './envelope.mjs'
import { checkInput, toolEntries } from './catalog.mjs'

export { checkInput, toolDefinitions } from './catalog.mjs'

// Paired exports have no Pod clock. Room ages belong to individual samples,
// and a billing interval end cannot tell us when the export was observed.
const exportMeta = (source, report) => ({
  source, status: report ? 'historical' : 'unavailable', observedAt: null, ageSeconds: null,
})

const availability = (value) => value === null || value === undefined ? 'unavailable' : 'available'
const unavailable = (reason, sentence) => ({ availability: 'unavailable', reason, sentence })
const unknownTool = () => ({ units: unitsFor(''), source: null, status: 'unavailable', observedAt: null, ageSeconds: null,
  ...unavailable('unknown_tool', "I don't know how to answer that one yet.") })

function learnedSentence({ refill_window, daily_trough, peak_coast, covered_days, covered_peaks }, plan) {
  const clock = hour => (hour % 12 || 12) + (hour % 24 < 12 ? ' am' : ' pm')
  const window = ({ hour }) => `between ${clock(hour)} and ${clock(hour + 1)}`
  const lines = []
  if (refill_window) lines.push(`My records show the first refill start hour was ${window(refill_window)} on ${refill_window.matches} of ${covered_days} full days with tank and pump readings.`)
  if (daily_trough) lines.push(`I saw the tank reach its low point ${window(daily_trough)} on ${daily_trough.matches} of ${covered_days} full days with tank and pump readings.`)
  if (peak_coast) lines.push(`I saw the tank coast with the pump off from 4 pm to 9 pm on ${peak_coast.matches} of ${covered_peaks} evenings with tank and pump readings.`)
  lines.push('I use Pacific time.' + (plan ? ` I see the ${plan} rate plan.` : '') +
    " I can't read the programmed schedule or reserve.")
  return lines.join(' ')
}

async function queryHistory(read, from, to) {
  try {
    return await read(from, to)
  } catch (error) {
    // Keep input and query limits visible. A dead logger provides no history coverage.
    if (error.code === 'invalid_range' || error.code === 'history_limit') throw error
    return null
  }
}

function glanceAnswer({ meta, observation, answers, reachable, failure, software }) {
  const tank = answers.tank_state
  const forecast = answers.will_it_last
  const pump = answers.heat_pump_state
  const current = meta.status === 'fresh' ? observation?.HeatPump : null
  const percent = tank.percent ?? null
  const gallons = tank.equivalentGallons ?? null
  const firmwareKnown = observation?.firmware ? KNOWN_FIRMWARE.includes(observation.firmware) : null
  const safety = tank.temperature_safety
  const charge = [
    percent !== null && `${Math.round(percent)} percent`,
    gallons !== null && `about ${quantity(gallons, 'gallon')} at 110 degrees Fahrenheit`,
  ].filter(Boolean).join(', ')
  const stored = charge ? `My tank is at ${charge}.` : "I can't read the tank charge."
  let outlook = forecast.sentence
  if (forecast.reason === 'insufficient_evening_history') {
    outlook = `I need ${forecast.minimum_evenings} evenings of flow readings to forecast tonight.`
  } else if (forecast.reason === 'reading_disagreement') {
    outlook = "I can't forecast tonight because my readings disagree."
  } else if (forecast.lasts_to_next_charge !== null) {
    outlook = `I expect ${forecast.lasts_to_next_charge ? 'to keep' : 'to dip below'} my reserve by midnight Pacific, assuming EV2-A and usual hot water use.`
  }
  const health = healthSentence(meta, reachable, failure)
  const sentence = meta.status === 'fresh'
    ? [stored, outlook, pump.sentence, health].join(' ')
    : [health, charge && `I last saw ${charge}.`, "I can't tell if the pump is running or if the hot water will last."].filter(Boolean).join(' ')
  const complete = percent !== null && gallons !== null && forecast.lasts_to_next_charge !== null &&
    current?.running != null && reachable === true && !meta.estimatesPaused
  return {
    availability: complete ? 'available' : charge || current?.running != null ? 'partial' : 'unavailable',
    sentence, percent, equivalentGallons: gallons, reserve_gal: forecast.reserve_gal,
    gallons_above_reserve: forecast.gallons_above_reserve, lasts_to_next_charge: forecast.lasts_to_next_charge,
    estimated_draw_gal: forecast.estimated_draw_gal, cheap_window_starts_at: forecast.cheap_window_starts_at,
    assumed_rate_plan: forecast.assumed_rate_plan, forecast_reason: forecast.reason,
    pump_status: pump.pump_status, running: current?.running ?? null, watts: current?.watts ?? null,
    sourceReachable: reachable, failure, firmwareKnown, rebootPending: software?.rebootPending ?? null,
    temperature_safety: safety,
    complete_evenings: forecast.complete_evenings, minimum_evenings: forecast.minimum_evenings,
    lookback_evenings: forecast.lookback_evenings, reserve_source: forecast.reserve_source,
  }
}

// Evaluate the cached snapshot only. A missing measurement cannot pass a check.
function selftest({ meta, observation, answers, reachable, failure }) {
  const { tank_state: tank, will_it_last: forecast, heat_pump_state: pump, hot_water_running: flow } = answers
  const checks = []
  const check = (name, passed, reason, fix) => {
    checks.push({ name, passed, reason: passed ? null : reason, fix: passed ? null : fix })
  }
  const fresh = meta.status === 'fresh'
  const battery = observation?.ThermalBattery
  const power = observation?.HeatPump
  check('source', reachable === true && !failure, failure?.code ?? 'source_unreachable',
    authFix(failure?.code, meta.source) ?? 'Check the source connection and retry.')
  check('freshness', fresh, meta.status, 'Wait for a new observation and check its timestamp.')
  check('charge', fresh && !meta.estimatesPaused && Number.isFinite(tank.percent) && tank.percent >= 0 && tank.percent <= 100 &&
    Number.isFinite(tank.equivalentGallons) && tank.equivalentGallons >= 0 &&
    tank.percent === battery?.percent && tank.equivalentGallons === battery?.equivalentGallons,
    'charge_unverified', 'Check the tank readings and capacity.')
  check('pump', fresh && power?.running != null && pump.pump_status === (power.running ? 'running' : 'idle'),
    'pump_unverified', 'Check the heat pump power reading.')
  check('flow', fresh && flow.hot_water_gpm != null && flow.hot_water_gpm >= 0 &&
    flow.measured_flow === (flow.hot_water_gpm > 0), 'flow_unverified', 'Check the domestic flow sensor.')
  check('forecast', fresh && forecast.lasts_to_next_charge != null && forecast.complete_evenings >= forecast.minimum_evenings &&
    forecast.soc_gal === tank.equivalentGallons && forecast.gallons_above_reserve === tank.gallons_above_reserve,
    forecast.reason ?? 'forecast_disagreement', 'Check the tank budget and evening flow coverage.')
  const passed = checks.filter(check => check.passed).length
  return {
    availability: 'available', checks, passed, total: checks.length, ok: passed === checks.length,
    sentence: `I passed ${passed} of ${checks.length} checks on my last reading.`,
  }
}

export function askTools(state, { evidencePath, plannedGallons, now = Date.now } = {}) {
  return async (name, args = {}) => {
    const tool = toolEntries.find(({ definition }) => definition.name === name)
    if (!tool) return envelope(name, unknownTool())
    checkInput(tool.definition, args)
    const demand = name === 'tank_state' ? args.plannedGallons ?? plannedGallons : undefined
    const snapshot = state.read({ plannedGallons: demand, temperatureUnit: args.temperatureUnit })
    const data = await answerTool(name, args, tool, snapshot)
    const failure = snapshot.failure
    if (data.status === 'unavailable' && data.availability === 'unavailable' && Object.hasOwn(podAuth, failure?.code)) {
      data.reason = failure.code
      if (!data.sentence.includes(failure.message)) data.sentence = failure.message + ' ' + data.sentence
    }
    return envelope(name, data, snapshot.answers.tank_state, snapshot.metadata)
  }

  async function readSchedule(meta, time) {
    const settings = state.settings ? await state.settings() : { ratePlan: null, intervals: null, reserve: null }
    const age = agedReading(meta, 'Pod reading')
    const sentence = settings.ratePlan
      ? age ? `The last rate plan I saw was ${settings.ratePlan}. I can't read the schedule or reserve yet.`
        : `I can see the ${settings.ratePlan} rate plan, but I can't read the schedule or reserve yet.`
      : "I can't read the configured rate plan, schedule or reserve."
    // Use the same continuous, net-positive runs as the refill estimate.
    let latestRun
    if (state.history) {
      const since = time - 72 * 3_600_000
      const rows = await queryHistory(state.history, new Date(since).toISOString(), new Date(time + 1).toISOString())
      if (rows) measureCharging(rows, since, (first, _last, idle) => { latestRun = { first, idle } })
    }
    const lastChargeStart = latestRun?.idle ? latestRun.first.observedAt : null
    const pacificWhen = (isoTime) => {
      const then = new Date(isoTime)
      const sameDay = pacificDate(then).date === pacificDate(time).date
      const fmt = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Los_Angeles',
        hour: 'numeric', minute: '2-digit', ...(sameDay ? {} : { weekday: 'short' }) })
      return fmt.format(then)
    }
    let lastChargeSentence = null
    if (latestRun) {
      const seen = pacificWhen(latestRun.first.observedAt)
      lastChargeSentence = lastChargeStart
        ? `I last saw the tank start recharging at ${seen} Pacific. I saw it idle at ${pacificWhen(latestRun.idle.observedAt)} and charging at ${seen}.`
        : `I first saw the tank recharging at ${seen} Pacific. The actual start is unknown.`
    }
    const noStart = latestRun ? null : "I don't know when the last recharge began."

    return {
      ratePlan: settings.ratePlan, intervals: null, reserve: null,
      last_charge_start: lastChargeStart, limits: ['schedule_intervals_uncaptured', 'reserve_read_contract_uncaptured'],
      sentence: [age, lastChargeSentence, sentence, noStart].filter(Boolean).join(' '),
    }
  }

  async function answerTool(name, args, tool, snapshot) {
    const { observation, meta, reachable, failure, software, metadata, answers, learnedSchedule } = snapshot
    const present = meta.status === 'fresh' ? observation : null
    const units = unitsFor(name)
    const source = {
      ...meta, units,
      instruments: instruments.filter(({ field }) => tool.fields.includes(field))
        .map(({ name, icon }) => ({ name, icon })),
    }
    const pump = present?.HeatPump
    const call = present?.HeatCall
    const pumpAnswer = answers.heat_pump_state

    switch (name) {
    case 'selftest':
      return { ...source, ...selftest(snapshot) }
    case 'glance':
      return { ...source, ...glanceAnswer({ meta, observation, answers, reachable, failure, software }) }
    case 'guests_tonight':
    case 'laundry_ok':
      return { ...source, ...familyPlan(name, args, answers.showers_available, meta) }
    case 'yesterday_summary':
    case 'week_summary':
    case 'leak_watch': {
      if (name === 'leak_watch' && !args.from) return { ...source,
        ...unavailable('period_required', 'What period should I check for unexpected flow?') }
      const period = name === 'leak_watch'
        ? { from: new Date(args.from).toISOString(), to: new Date(args.to).toISOString() }
        : completedPeriod(name, now())
      const rows = state.history && await queryHistory(state.history, period.from, period.to)
      const report = rows && (name === 'leak_watch' ? flowWatch(rows) : periodSummary(rows, name))
      const age = agedReading(meta, 'Pod reading')
      const result = report ? { ...report, availability: 'available' }
        : unavailable(rows ? 'insufficient_samples' : 'history_unavailable', rows
          ? "I don't have enough readings for that stretch." : "I can't read my history for that stretch.")
      return { ...source, ...period, ...result, sentence: age ? age + ' ' + result.sentence : result.sentence }
    }
    case 'tank_state':
    case 'showers_available':
    case 'shower_in_progress':
    case 'hot_water_running':
    case 'comfort_ledger':
      if (args.focus === 'vacation') {
        const age = agedReading(meta, 'Pod reading')
        const ledger = answers.comfort_ledger
        return { ...source, ...ledger, sentence: [ledger.vacation_sentence, age].filter(Boolean).join(' ') }
      }
      return { ...source, ...answers[name] }
    case 'time_to_full':
      return { ...source, ...answers[name] }
    case 'will_it_last': {
      const time = now()
      // Pacific calendar days are encoded as UTC midnights, independent of DST.
      const date = args.horizon
        ? new Date(pacificDate(time).date + 86_400_000).toISOString().slice(0, 10)
        : args.date
      const sentence = date && forecastHorizonSentence(date, time)
      if (sentence) {
        const result = { ...source, ...unavailable('forecast_horizon', sentence), message: sentence,
          lasts_to_next_charge: null, estimated_draw_gal: null }
        if (!args.horizon) return result
        // An overnight question needs the same schedule evidence as schedule_read.
        // A settings or history failure must not erase the forecast limit.
        try {
          const schedule = await readSchedule(meta, time)
          return { ...result, schedule_read: schedule, sentence: `${sentence} ${schedule.sentence}` }
        } catch (error) {
          const { code } = safeError(error)
          return { ...result, schedule_read: { reason: code, fix: 'Check schedule_read and local history access.' },
            sentence: sentence + " I couldn't read schedule or recharge history." }
        }
      }
      return { ...source, ...answers[name] }
    }
    case 'hot_water_now': {
      const temperatureF = present?.HotWaterTemp.fahrenheit ?? null
      const safety = temperatureSafety(meta, null, temperatureF, args.temperatureUnit)
      const reading = waterSentence(meta, present, args.temperatureUnit)
      const tap = temperatureF === null ? "I can't measure the temperature at your tap." : null
      const sentence = [tap, reading, temperatureF !== null && safety.sentence, meta.thermalNotice, flowIdentitySentence].filter(Boolean).join(' ')
      return { ...source, sentence, temperatureF, temperature_safety: safety,
        temperatureC: celsius(temperatureF), litersPerMinute: liters(present?.WaterFlow.gallonsPerMinute),
        ...present?.WaterFlow, shower_in_progress: answers.shower_in_progress,
        availability: availability(temperatureF ?? present?.WaterFlow.gallonsPerMinute) }
    }
    case 'heat_pump_state': {
      const today = new Date(now())
      const start = pacificMidnight(pacificDate(today).date)
      const from = args.from ?? new Date(start).toISOString()
      const to = args.to ?? today.toISOString()
      const runtime = state.history && (args.from || today.valueOf() > start)
        ? await queryHistory(state.runtime ?? (async (...range) => heatRuntime(await state.history(...range))), from, to)
        : null
      const { pump_status, sentence: current } = pumpAnswer
      // Runtime describes the requested historical window independently of
      // whether there is enough evidence for a current operating state.
      const runtimeSentence = runtime?.runtimeSeconds === 0 ? "I didn't see it run in those readings."
        : runtime ? `I estimate it ran for ${duration(runtime.runtimeSeconds)}.` : ''
      const period = args.from ? 'in that period' : 'since midnight Pacific'
      const sentence = runtime
        ? `${current} I tracked it for ${duration(runtime.coveredSeconds)} ${period}. ${runtimeSentence}`
        : args.from ? `${current} I don't have enough readings to estimate runtime for that period.` : current
      return { ...source, ...pump, pump_status, availability: availability(pump?.running ?? runtime),
        sentence, stage: null, runtime,
        runtimeWindow: runtime ? { from: new Date(from).toISOString(), to: new Date(to).toISOString() } : null }
    }
    case 'house_calls':
      return { ...source, availability: availability(call?.label), call: call?.label ?? null,
        sentence: houseSentence(meta, call?.label, present?.tankDeliveringHeat),
        heatRequested: call?.active ?? null, tankDeliveringHeat: present?.tankDeliveringHeat ?? null,
        heatPumpRunning: pump?.running ?? null, coolingApparentVA: present?.coolingVA ?? null }
    case 'last_night_recovery': {
      const recovery = recoveryReport(await privateEvidence(evidencePath), args.date, now())
      const evidence = { ...exportMeta('paired-thermostat-export', recovery), units }
      return recovery ? { ...evidence, availability: 'available', ...recovery, sentence: recoverySentence(recovery, args.temperatureUnit) }
        : { ...evidence,
          ...unavailable('no_paired_morning', "I don't have a morning reading that pairs the room temperature with its target.") }
    }
    case 'energy_report':
      return { ...source,
        ...unavailable('vendor_report_contract_uncaptured', "I can't show the energy report because I don't have access to it on the Pod yet.") }
    case 'cost_truth': {
      if (!args.from) return { ...exportMeta('paired-meter-and-tariff-export', null), units,
        ...unavailable('period_required', 'What period should I check for heating costs?') }
      const cost = costReport(await privateEvidence(evidencePath), args.from, args.to)
      const evidence = { ...exportMeta('paired-meter-and-tariff-export', cost), units }
      return cost ? { ...evidence, availability: 'available', ...cost, sentence: costSentence(cost) }
        : { ...evidence,
          ...unavailable('no_priced_heating_intervals', "I don't have heating readings paired with rates for that stretch.") }
    }
    case 'flow_events': {
      if (!args.from) return { ...source, ...unavailable('period_required', 'What period should I check for hot water use?') }
      const from = new Date(args.from).toISOString()
      const to = new Date(args.to).toISOString()
      const requestedSeconds = (Date.parse(to) - Date.parse(from)) / 1000
      if (!state.history) return { ...source, from, to, requestedSeconds, coveredSeconds: null,
        ...unavailable('logger_history_required', `I need saved flow readings to show when hot water flowed. ${flowIdentitySentence}`) }
      const summary = await queryHistory(state.flow ?? (async (...range) => flowSummary(await state.history(...range))), from, to)
      if (!summary) {
        const failure = meta.source === 'logger-db'
          ? unavailable('logger_history_unavailable', "I can't read the logger's flow history for that stretch.")
          : unavailable('history_unavailable', "I can't read my flow history for that stretch.")
        return { ...source, from, to, requestedSeconds, coveredSeconds: null, events: [], samples: 0,
          ...failure, sentence: `${failure.sentence} ${flowIdentitySentence}` }
      }
      const { events, samples, coveredSeconds } = summary
      return { ...source, from, to, events, samples, coveredSeconds, requestedSeconds, availability: samples ? 'available' : 'unavailable',
        sentence: `${flowSentence(events, samples, coveredSeconds, requestedSeconds)} ${flowIdentitySentence}`,
        method: 'Volume and duration are sample-and-hold estimates across measurements at most 15 minutes apart. Likely shower and bath labels use uninterrupted flowing samples at the usual 5-minute cadence.' }
    }
    case 'schedule_read': {
      const schedule = await readSchedule(meta, now())
      const ledger = answers.comfort_ledger
      const learned = ledger.learned_schedule
      const hasPattern = learned.refill_window || learned.trough || learned.peak_coast
      return { ...source, ...schedule, firmware: observation?.firmware ?? null,
        learned: learnedSchedule ?? null, learned_schedule: learned,
        availability: schedule.ratePlan || learnedSchedule || hasPattern ? 'partial' : 'unavailable',
        sentence: [schedule.sentence, learnedSchedule && learnedSentence(learnedSchedule, schedule.ratePlan),
          ledger.schedule_sentence, present && eveningCoverageSentence(answers.will_it_last)].filter(Boolean).join(' ') }
    }
    case 'system_health': {
      const optionalMissing = metadata && Object.values(metadata).some((entry) => entry?.failure)
      const headline = present?.ThermalBattery?.percent != null
        ? ` My tank is at ${Math.round(present.ThermalBattery.percent)} percent.` : ''
      const sentence = healthSentence(meta, reachable, failure) + headline +
        (optionalMissing ? " I couldn't read some of the Pod's equipment or software details." : '') +
        (meta.thermalNotice ? ' ' + meta.thermalNotice : '')
      return { ...source, availability: availability(observation), sourceReachable: reachable,
        podReachable: meta.source === 'native' ? reachable : null,
        loggerReadable: meta.source === 'logger-db' ? reachable : null,
        firmware: observation?.firmware ?? null,
        firmwareKnown: observation?.firmware ? KNOWN_FIRMWARE.includes(observation.firmware) : null,
        pump_status: pumpAnswer.pump_status,
        sentence: sentence + (present && pumpAnswer.pump_status === 'unavailable' ? ' ' + pumpAnswer.sentence : ''),
        software, metadata, failure }
    }
    default:
      return unknownTool()
    }
  }
}

// Never speak raw errors, paths, or caller-supplied values.
function errorSentence(code, name, message) {
  if (code === 'invalid_arguments') {
    if (name === 'will_it_last') return 'I can use a Pacific calendar date or a relative horizon, one at a time.'
    if (name === 'guests_tonight') return 'I need a whole number of showers from 1 to 10,000. I can also take a whole bath count and extra gallons, each from 0 to 10,000.'
    if (name === 'laundry_ok') return 'I need a hot water estimate between 0 and 10,000 gallons for that wash.'
    if (name === 'last_night_recovery') return 'I can use my latest paired morning. For a specific morning I need a valid calendar date in year-month-day format.'
    if (name === 'tank_state') return 'I can describe the tank on its own. To check a plan I need a planned amount between 1 and 10,000 gallons.'
    if (name === 'heat_pump_state') return 'I can answer on my own. For a specific period I need both times with their time zones.'
    if (['flow_events', 'leak_watch', 'cost_truth', 'energy_report'].includes(name)) {
      return 'I need a start and end time with their time zones to check a specific period.'
    }
    return "I don't need any extra details for that question. I can answer it on its own."
  }
  if (code === 'invalid_range') return 'I need both times with their time zones, and the end must come after the start.'
  if (code === 'history_limit') {
    if (message === 'Request up to 31 days at a time.') return "I have too much history to read at once. I can check up to 31 days at a time."
    if (message === 'The logger database and its sidecars exceed the 128 MiB snapshot limit.') {
      return "My logger snapshot is too large to read. I can't estimate that history right now."
    }
    return 'I have too much history to read at once. I need a shorter period.'
  }
  if (code === 'invalid_evidence_amount') return "I can't add up the heating costs because the amounts are too large to price reliably."
  if (code === 'overlapping_intervals') return "Some heating readings overlap, so I can't add up the cost reliably."
  if (code === 'evidence_unavailable' || name === 'cost_truth' || name === 'last_night_recovery') {
    return "I couldn't read the file with the readings for that question."
  }
  if (code === 'sqlite_error') return "I couldn't read the logger's saved readings."
  if (Object.hasOwn(podAuth, code)) return podAuth[code].message
  if (code === 'network_error') return "I couldn't reach the Pod to check."
  return "I couldn't read the data I need for that question."
}

export function toolError(error, name) {
  const { code, message } = safeError(error)
  return envelope(name, { units: unitsFor(name), source: null, status: 'unavailable', observedAt: null, ageSeconds: null,
    ...unavailable(code, errorSentence(code, name, message)), message })
}
