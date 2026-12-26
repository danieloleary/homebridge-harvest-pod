import { liters, celsius } from '../core/answers.mjs'
import { eveningCoverageSentence, forecastHorizonSentence } from '../core/forecast.mjs'
import { outputSchema, unitsFor } from './contracts.mjs'
import { timeRange, KNOWN_FIRMWARE, PodError, safeError } from '../core/index.mjs'
import { calendarDate, isoTimestamp } from '../core/logger-db.mjs'
import { instruments } from '../core/presentation.mjs'
import { temperatureSafety } from '../core/temperature-safety.mjs'
import { costSentence, flowSentence, healthSentence, houseSentence, recoverySentence, waterSentence } from './sentences.mjs'
import { flowSummary, heatRuntime } from '../core/history.mjs'
import { costReport, privateEvidence, recoveryReport } from './history.mjs'
import { completedPeriod, familyPlan, flowWatch, pacificDate, pacificMidnight, periodSummary } from './family.mjs'
import { duration, flowIdentitySentence } from '../core/speech.mjs'
import { measureCharging } from '../core/refill.mjs'
import { agedReading } from '../core/model.mjs'

const stamp = { type: 'string', format: 'date-time', pattern: isoTimestamp.source, description: 'ISO 8601 timestamp with seconds and a UTC offset (Z or ±HH:MM). Supply both bounds, end after start, up to 31 days; end is exclusive.' }
const temperatureUnit = { type: 'string', enum: ['F', 'C'], default: 'F',
  description: 'Temperature unit for spoken sentences only. Structured measurements retain their named units.' }
const range = { from: stamp, to: stamp }
const makeTool = (name, title, description, utterances, fields = [], properties = {}, required) => ({
  definition: {
    name, title,
    description: `${description} People ask: ${utterances.map((phrase) => `"${phrase}"`).join(' / ')}`,
    inputSchema: { type: 'object', properties, additionalProperties: false, ...(required && { required }),
      ...(properties.from && !required && { dependencies: { from: ['to'], to: ['from'] } }) },
    outputSchema: outputSchema(name),
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    _meta: { 'harvest/utterances': utterances },
  },
  fields,
})

const tools = [
  makeTool('tank_state', instruments[0].name, 'Read capped stored heat, calculated charge, tank-top temperature when present, separate pipe probes and verified delivery temperature. Stale charge is historical. Readiness requires agreeing fresh readings and a supplied plan.',
    ["What's the hot water?", 'How much hot water is there?', 'Can we all shower tonight?'], ['ThermalBattery'], {
      temperatureUnit,
      plannedGallons: { type: 'number', minimum: 1, maximum: 10000, description: 'Planned demand in 110 °F equivalent US gallons.' },
    }),
  makeTool('hot_water_now', `${instruments[2].name} and ${instruments[3].name}`, 'Read measured domestic flow and delivery temperature when a verified delivery probe is available.',
    ['Is the hot water hot right now?'], ['HotWaterTemp', 'WaterFlow'], { temperatureUnit }),
  makeTool('heat_pump_state', instruments[5].name, 'Read fresh run state and watts when measured, plus estimated runtime and coverage. The default runtime window starts at midnight Pacific; supply both bounds to ask about a specific period. Compressor stage is unavailable.',
    ['Is the heat pump running?', "What's it drawing?"], ['HeatPump'], range),
  makeTool('house_calls', `${instruments[4].name} and equipment`, 'Read thermostat demand and the observed equipment response.',
    ["What's the house asking for, and how's the Pod handling it?"], ['HeatCall', 'HeatPump']),
  makeTool('last_night_recovery', 'Morning recovery', 'Compare actual and target room temperatures from an optional owner-local paired export. Historical room observations, not a forecast.',
    ['Was the house warm when we woke up?'], [], {
      temperatureUnit,
      date: { type: 'string', format: 'date', pattern: '^\\d{4}-\\d{2}-\\d{2}$', description: 'Local morning date. Defaults to the most recent morning in the export.' },
    }),
  makeTool('energy_report', 'Energy Usage Reports', 'Vendor energy reports are currently unavailable. This tool explains that limitation for the requested period.',
    ["Show me the Pod's energy report for last month."], [], range),
  makeTool('cost_truth', 'Heating cost', 'Price measured heating electricity intervals from an optional owner-local meter and tariff export. Only fully contained intervals count; inspect coveredSeconds versus requestedSeconds.',
    ['What did heating actually cost us in November?'], [], range),
  makeTool('flow_events', 'Water Flow history', 'Extract sampled hot water draws, likely showers and baths, and estimated volume, duration and interval coverage. Short draws may be missed. Flow cannot identify people or fixtures.',
    ['When did we use hot water today?', 'How long was that shower?', 'Who used hot water today?'], ['WaterFlow'], range),
  makeTool('schedule_read', 'Optimization schedule and reserve', 'Read the rate selector, firmware and observed refill window, daily trough and peak coast when available. Patterns are historical only. Configured intervals and reserve remain unknown.',
    ["What schedule is it on, and how much hot water is it holding back?"]),
  makeTool('system_health', 'System health', 'Read transport reachability, firmware, software status, and observation freshness. Logger reachability does not establish Pod reachability or equipment safety.',
    ['Is everything ok with the system?']),
  makeTool('showers_available', 'Shower and bath capacity', 'Estimate separate full showers or shared baths and the showers left after one shared bath, with the reserve and gallons per use.',
    ['How many showers could I take?', 'Can we do a bath and showers tonight?', 'How many baths are left?'], ['ThermalBattery']),
  makeTool('shower_in_progress', 'Shower in progress', 'Use sustained hot water flow to estimate whether a shower or an evening bath fill is likely. Include the first flowing sample, observed duration, and estimated gallons. Flow cannot identify people.',
    ['Is someone in the shower?', 'Who is in the shower?'], ['WaterFlow']),
  makeTool('hot_water_running', 'Hot water running', 'Report any positive flow separately from inferred use at 0.3 gpm or more. Flow cannot identify people.',
    ['Is the hot water running?', 'Who is using hot water right now?'], ['WaterFlow']),
  makeTool('will_it_last', 'Hot water through the next cheap window', 'Estimate whether the tank will cover the remaining evening draw until the assumed EV2-A cheap-charge window. Requires three evenings with enough flow readings. For a question about a specific date, always pass its Pacific calendar date, including relative requests like tomorrow.',
    ['Will it last until the next cheap charge?', 'Will the hot water last tomorrow night?'], ['ThermalBattery', 'WaterFlow'], {
      date: { type: 'string', format: 'date', pattern: '^\\d{4}-\\d{2}-\\d{2}$', description: 'Requested Pacific calendar date. A date outside today receives a limits answer. Omit for the regular next-window estimate.' },
    }),
  makeTool('time_to_full', 'Tank refill time', 'Estimate charging time from recent measurements and give the assumed EV2-A cheap window when idle. Requires fresh capacity and a measured charging rate unless already full.',
    ['How long is it going to take to refill the tank?'], ['ThermalBattery', 'HeatPump', 'WaterFlow', 'HeatCall']),
  makeTool('yesterday_summary', 'Yesterday', 'Estimate hot water use and heat pump runtime from covered intervals yesterday, Pacific time.',
    ['How much hot water did we use yesterday?'], ['WaterFlow', 'HeatPump']),
  makeTool('week_summary', 'Last week', 'Estimate hot water use and heat pump runtime for the last completed Monday to Sunday, Pacific time.',
    ['How long did the pump run last week?'], ['WaterFlow', 'HeatPump']),
  makeTool('guests_tonight', 'Hot water for guests', 'Check a combined plan against the current reserve budget without assuming refill. Requires shower count and uses configured per-use estimates.',
    ['Can we fit two showers and a shared bath tonight?'], ['ThermalBattery'], {
      showers: { type: 'integer', minimum: 1, maximum: 10000, description: 'Total planned showers. Harv asks for the count if omitted.' },
      baths: { type: 'integer', minimum: 0, maximum: 10000, description: 'Shared bath fills, default zero.' },
      extraGallons: { type: 'number', minimum: 0, maximum: 10000, description: 'Other 110 °F equivalent US gallons, default zero.' },
    }),
  makeTool('laundry_ok', 'Hot water for laundry', 'Check the supplied hot water estimate for a wash against the current reserve budget.',
    ['Can I run a wash with this much hot water?'], ['ThermalBattery'], {
      hotGallons: { type: 'number', minimum: 0, maximum: 10000, description: 'Owner estimate in 110 °F equivalent US gallons. Harv asks for the amount if omitted.' },
    }),
  makeTool('comfort_ledger', 'Comfort ledger', 'Summarize estimated morning heat pump energy, the evening hot water outlook above reserve, observed daily schedule patterns and vacation hold availability. Room comfort, actual cost and vacation settings are unavailable. Read-only.',
    ['What warmth did we buy this morning?', 'Can we coast tonight?', 'Are we on vacation hold?', 'Give me the comfort ledger.'], ['ThermalBattery', 'HeatPump', 'WaterFlow', 'HeatCall'], {
      focus: { type: 'string', enum: ['vacation'], description: 'Use vacation for a direct vacation hold or occupancy question. Omit for the full ledger.' },
    }),
  makeTool('leak_watch', 'Unexpected hot water flow', 'Check sampled positive flow once over a past interval, including trickles. Gaps can hide flow and the result cannot diagnose or rule out a leak. No standing watch.',
    ['Did hot water keep flowing while we were out?'], ['WaterFlow'], range),
]

export const toolDefinitions = tools.map(({ definition }) => definition)

export function checkInput(tool, args) {
  const { properties, required = [] } = tool.inputSchema
  if (!args || typeof args !== 'object' || Array.isArray(args) ||
      ![Object.prototype, null].includes(Object.getPrototypeOf(args)) ||
      required.some((key) => !Object.hasOwn(args, key)) ||
      Object.keys(args).some((key) => !Object.hasOwn(properties, key))) {
    throw new PodError('invalid_arguments', 'Use the input fields listed in the tool definition.')
  }
  for (const [key, value] of Object.entries(args)) {
    const field = properties[key]
    const validType = field.type === 'integer' ? Number.isInteger(value) : typeof value === field.type
    if (!validType || (field.enum && !field.enum.includes(value)) ||
        (field.minimum !== undefined && (!Number.isFinite(value) || value < field.minimum || value > field.maximum)) ||
        (field.format === 'date' && (!new RegExp(field.pattern).test(value) || !calendarDate(value)))) {
      throw new PodError('invalid_arguments', `Invalid ${key}.`)
    }
  }
  if (Object.hasOwn(args, 'from') || Object.hasOwn(args, 'to')) timeRange(args.from, args.to)
}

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
  if (refill_window) lines.push(`I saw the first refill start ${window(refill_window)} on ${refill_window.matches} of ${covered_days} full days with tank-volume readings.`)
  if (daily_trough) lines.push(`I saw the tank reach its low point ${window(daily_trough)} on ${daily_trough.matches} of ${covered_days} full days with tank-volume readings.`)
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

export function askTools(state, { evidencePath, plannedGallons, now = Date.now } = {}) {
  return async (name, args = {}) => {
    const tool = tools.find(({ definition }) => definition.name === name)
    if (!tool) return unknownTool()
    checkInput(tool.definition, args)
    const demand = name === 'tank_state' ? args.plannedGallons ?? plannedGallons : undefined
    const { observation, meta, reachable, failure, software, metadata, answers, learnedSchedule } = state.read({ plannedGallons: demand, temperatureUnit: args.temperatureUnit })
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
      const sentence = args.date && forecastHorizonSentence(args.date, now())
      if (sentence) {
        return { ...source, ...unavailable('forecast_horizon', sentence), message: sentence,
          lasts_to_next_charge: null, estimated_draw_gal: null }
      }
      return { ...source, ...answers[name] }
    }
    case 'hot_water_now': {
      const temperatureF = present?.HotWaterTemp.fahrenheit ?? null
      const safety = temperatureSafety(meta, null, temperatureF, args.temperatureUnit)
      const reading = waterSentence(meta, present, args.temperatureUnit)
      const sentence = [reading, temperatureF !== null && safety.sentence, meta.thermalNotice, flowIdentitySentence].filter(Boolean).join(' ')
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
      const settings = state.settings ? await state.settings() : { ratePlan: null, intervals: null, reserve: null }
      const firmware = observation?.firmware ?? null
      const age = agedReading(meta, 'Pod reading')
      const sentence = settings.ratePlan
        ? age ? `The last rate plan I saw was ${settings.ratePlan}. I can't read the schedule or reserve yet.`
          : `I can see the ${settings.ratePlan} rate plan, but I can't read the schedule or reserve yet.`
        : "I can't read the configured rate plan, schedule or reserve."
      // Use the same continuous, net-positive charging runs as the refill estimate.
      let latestRun
      if (state.history) {
        const since = now() - 72 * 3_600_000
        const rows = await queryHistory(state.history, new Date(since).toISOString(), new Date(now() + 1).toISOString())
        if (rows) measureCharging(rows, since, (first, _last, idle) => { latestRun = { first, idle } })
      }
      const lastChargeStart = latestRun?.idle ? latestRun.first.observedAt : null
      const pacificWhen = (isoTime) => {
        const then = new Date(isoTime)
        const sameDay = pacificDate(then).date === pacificDate(now()).date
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
      const ledger = answers.comfort_ledger
      const learned = ledger.learned_schedule
      const hasPattern = learned.refill_window || learned.trough || learned.peak_coast
      return { ...source, ratePlan: settings.ratePlan, intervals: null, reserve: null, firmware,
        last_charge_start: lastChargeStart,
        learned: learnedSchedule ?? null,
        learned_schedule: learned,
        availability: settings.ratePlan || learnedSchedule || hasPattern ? 'partial' : 'unavailable',
        sentence: [age, lastChargeSentence, learnedSchedule ? learnedSentence(learnedSchedule, settings.ratePlan) : sentence,
          ledger.schedule_sentence, present && eveningCoverageSentence(answers.will_it_last)].filter(Boolean).join(' '),
        limits: ['schedule_intervals_uncaptured', 'reserve_read_contract_uncaptured'] }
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
  if (code === 'network_error') return "I couldn't reach the Pod to check."
  return "I couldn't read the data I need for that question."
}

export function toolError(error, name) {
  const { code, message } = safeError(error)
  return { units: unitsFor(name), source: null, status: 'unavailable', observedAt: null, ageSeconds: null,
    ...unavailable(code, errorSentence(code, name, message)), message }
}
