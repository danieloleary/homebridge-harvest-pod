import { liters, celsius } from '../core/answers.mjs'
import { outputSchema, unitsFor } from './contracts.mjs'
import { timeRange, KNOWN_FIRMWARE, PodError, safeError } from '../core/index.mjs'
import { calendarDate } from '../core/logger-db.mjs'
import { instruments } from '../core/presentation.mjs'
import { temperatureSafety } from '../core/temperature-safety.mjs'
import { costSentence, flowSentence, healthSentence, houseSentence, recoverySentence, waterSentence } from './sentences.mjs'
import { flowSummary, heatRuntime } from '../core/history.mjs'
import { costReport, privateEvidence, recoveryReport } from './history.mjs'
import { completedPeriod, familyPlan, flowWatch, periodSummary } from './family.mjs'
import { duration } from '../core/speech.mjs'
import { agedReading } from '../core/model.mjs'

const stamp = { type: 'string', format: 'date-time', description: 'ISO 8601 timestamp with a UTC offset.' }
const range = { from: stamp, to: stamp }
const makeTool = (name, title, description, utterances, fields = [], properties = {}, required) => ({
  definition: {
    name, title,
    description: `${description} People ask: ${utterances.map((phrase) => `"${phrase}"`).join(' / ')}`,
    inputSchema: { type: 'object', properties, additionalProperties: false, ...(required && { required }) },
    outputSchema: outputSchema(name),
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    _meta: { 'harvest/utterances': utterances },
  },
  fields,
})

const tools = [
  makeTool('tank_state', instruments[0].name, 'Read charge, hot water equivalent US gallons and liters, tank and hot water temperatures in °F and °C, and readiness.',
    ["What's the hot water?", 'How much hot water is there?', 'Can we all shower tonight?'], ['ThermalBattery'], {
      plannedGallons: { type: 'number', minimum: 1, maximum: 10000, description: 'Planned demand in 110 °F equivalent US gallons.' },
    }),
  makeTool('hot_water_now', `${instruments[2].name} and ${instruments[3].name}`, 'Read mixed hot water temperature and domestic flow.',
    ['Is the hot water hot right now?'], ['HotWaterTemp', 'WaterFlow']),
  makeTool('heat_pump_state', instruments[5].name, 'Read run state, watts and observed runtime. The default runtime window starts at midnight UTC.',
    ['Is the heat pump running?', "What's it drawing?"], ['HeatPump'], range),
  makeTool('house_calls', `${instruments[4].name} and equipment`, 'Read thermostat demand and the observed equipment response.',
    ["What's the house asking for, and how's the Pod handling it?"], ['HeatCall', 'HeatPump']),
  makeTool('last_night_recovery', 'Morning recovery', 'Compare actual and target room temperatures from a paired export.',
    ['Was the house warm when we woke up?'], [], {
      date: { type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$', description: 'Local morning date. Defaults to the most recent morning in the export.' },
    }),
  makeTool('energy_report', 'Energy Usage Reports', 'Request the vendor report capability for a time range.',
    ["Show me the Pod's energy report for last month."], [], range, ['from', 'to']),
  makeTool('cost_truth', 'Heating cost', 'Price measured heating electricity intervals at their actual tariffs.',
    ['What did heating actually cost us in November?'], [], range, ['from', 'to']),
  makeTool('flow_events', 'Water Flow history', 'Extract observed hot water draws, likely showers and baths, and sample-based volume and duration estimates.',
    ['When did we use hot water today?', 'How long was that shower?'], ['WaterFlow'], range, ['from', 'to']),
  makeTool('schedule_read', 'Optimization schedule and reserve', 'Partial only. Read the configured rate selector and firmware when available. Schedule intervals and schedule reserve are unknown.',
    ["What schedule is it on, and how much hot water is it holding back?"]),
  makeTool('system_health', 'System health', 'Read transport reachability, firmware, software status, and observation freshness.',
    ['Is everything ok with the system?']),
  makeTool('showers_available', 'Shower and bath capacity', 'Estimate separate full showers or shared baths and the showers left after one shared bath, with the reserve and gallons per use.',
    ['How many showers could I take?', 'Can we do a bath and showers tonight?', 'How many baths are left?'], ['ThermalBattery']),
  makeTool('shower_in_progress', 'Shower in progress', 'Use sustained hot water flow to estimate whether a shower or an evening bath fill is likely. Include the first flowing sample, observed duration, and estimated gallons.',
    ['Is someone in the shower?'], ['WaterFlow']),
  makeTool('hot_water_running', 'Hot water running', 'Report any positive flow separately from inferred use at 0.3 gpm or more.',
    ['Is the hot water running?'], ['WaterFlow']),
  makeTool('will_it_last', 'Hot water through the next cheap window', 'Estimate whether the tank will cover the remaining evening hot water draw above reserve until the assumed EV2-A cheap-charge window, using recent observations.',
    ['Will it last until the next cheap charge?'], ['ThermalBattery', 'WaterFlow']),
  makeTool('time_to_full', 'Tank refill time', 'Estimate charging time from recent measurements and give the assumed EV2-A cheap window when idle.',
    ['How long is it going to take to refill the tank?'], ['ThermalBattery', 'HeatPump', 'WaterFlow', 'HeatCall']),
  makeTool('yesterday_summary', 'Yesterday in UTC', 'Estimate hot water use and heat pump runtime from covered intervals yesterday UTC.',
    ['How much hot water did we use yesterday?'], ['WaterFlow', 'HeatPump']),
  makeTool('week_summary', 'Last week in UTC', 'Estimate hot water use and heat pump runtime for the last completed Monday to Sunday UTC.',
    ['How long did the pump run last week?'], ['WaterFlow', 'HeatPump']),
  makeTool('guests_tonight', 'Hot water for guests', 'Check a combined plan against the current reserve budget without assuming refill.',
    ['Can we fit two showers and a shared bath tonight?'], ['ThermalBattery'], {
      showers: { type: 'integer', minimum: 1, maximum: 10000, description: 'Total planned showers.' },
      baths: { type: 'integer', minimum: 0, maximum: 10000, description: 'Shared bath fills, default zero.' },
      extraGallons: { type: 'number', minimum: 0, maximum: 10000, description: 'Other 110 °F equivalent US gallons, default zero.' },
    }, ['showers']),
  makeTool('laundry_ok', 'Hot water for laundry', 'Check the supplied hot water estimate for a wash against the current reserve budget.',
    ['Can I run a wash with this much hot water?'], ['ThermalBattery'], {
      hotGallons: { type: 'number', minimum: 0, maximum: 10000, description: 'Owner estimate in 110 °F equivalent US gallons.' },
    }, ['hotGallons']),
  makeTool('leak_watch', 'Unexpected hot water flow', 'Check sampled positive flow once over a past interval. Cannot diagnose leaks.',
    ['Did hot water keep flowing while we were out?'], ['WaterFlow'], range, ['from', 'to']),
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
    if (!validType || (field.minimum !== undefined && (!Number.isFinite(value) || value < field.minimum || value > field.maximum)) ||
        (field.pattern && (!new RegExp(field.pattern).test(value) || !calendarDate(value)))) {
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
const unknownTool = () => unavailable('unknown_tool', "I don't know how to answer that one yet.")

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
    const { observation, meta, reachable, failure, software, metadata, answers } = state.read({ plannedGallons: demand })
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
    case 'will_it_last':
    case 'time_to_full':
      return { ...source, ...answers[name] }
    case 'hot_water_now': {
      const temperatureF = present?.HotWaterTemp.fahrenheit ?? null
      const safety = temperatureSafety(meta, null, temperatureF)
      const reading = waterSentence(meta, present)
      const sentence = temperatureF === null ? reading : reading + ' ' + safety.sentence
      return { ...source, sentence, temperatureF, temperature_safety: safety,
        temperatureC: celsius(temperatureF), litersPerMinute: liters(present?.WaterFlow.gallonsPerMinute),
        ...present?.WaterFlow, shower_in_progress: answers.shower_in_progress,
        availability: availability(temperatureF ?? present?.WaterFlow.gallonsPerMinute) }
    }
    case 'heat_pump_state': {
      const today = new Date(now())
      const start = new Date(today).setUTCHours(0, 0, 0, 0)
      const from = args.from ?? new Date(start).toISOString()
      const to = args.to ?? today.toISOString()
      const runtime = state.history && (args.from || today.valueOf() > start)
        ? await queryHistory(state.runtime ?? (async (...range) => heatRuntime(await state.history(...range))), from, to)
        : null
      const { pump_status, sentence: current } = pumpAnswer
      // Runtime describes the requested historical window independently of
      // whether there is enough evidence for a current operating state.
      const sentence = pump_status === 'unavailable' && runtime
        ? `${current} I tracked it for ${duration(runtime.coveredSeconds)} in that period. I saw it run for ${duration(runtime.runtimeSeconds)}.`
        : current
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
      return recovery ? { ...evidence, availability: 'available', ...recovery, sentence: recoverySentence(recovery) }
        : { ...evidence,
          ...unavailable('no_paired_morning', "I don't have a morning reading that pairs the room temperature with its target.") }
    }
    case 'energy_report':
      return { ...source,
        ...unavailable('vendor_report_contract_uncaptured', "I can't show the energy report because I don't have access to it on the Pod yet.") }
    case 'cost_truth': {
      const cost = costReport(await privateEvidence(evidencePath), args.from, args.to)
      const evidence = { ...exportMeta('paired-meter-and-tariff-export', cost), units }
      return cost ? { ...evidence, availability: 'available', ...cost, sentence: costSentence(cost) }
        : { ...evidence,
          ...unavailable('no_priced_heating_intervals', "I don't have heating readings paired with rates for that stretch.") }
    }
    case 'flow_events': {
      const from = new Date(args.from).toISOString()
      const to = new Date(args.to).toISOString()
      if (!state.history) return { ...source,
        ...unavailable('logger_history_required', "I need the logger's history to see when you used hot water.") }
      const summary = await queryHistory(state.flow ?? (async (...range) => flowSummary(await state.history(...range))), from, to)
      if (!summary) {
        const failure = meta.source === 'logger-db'
          ? unavailable('logger_history_unavailable', "I can't read the logger's flow history for that stretch.")
          : unavailable('history_unavailable', "I can't read my flow history for that stretch.")
        return { ...source, from, to, events: [], samples: 0, ...failure }
      }
      const { events, samples } = summary
      return { ...source, from, to, events, samples, availability: samples ? 'available' : 'unavailable',
        sentence: flowSentence(events, samples),
        method: 'Volume and duration are sample-and-hold estimates across measurements at most 15 minutes apart. Likely shower and bath labels use uninterrupted flowing samples at the usual 5-minute cadence.' }
    }
    case 'schedule_read': {
      const settings = state.settings ? await state.settings() : { ratePlan: null, intervals: null, reserve: null }
      const firmware = observation?.firmware ?? null
      return { ...source, ratePlan: settings.ratePlan, intervals: null, reserve: null, firmware,
        availability: settings.ratePlan ? 'partial' : 'unavailable',
        sentence: settings.ratePlan
          ? `I can see the ${settings.ratePlan} rate plan, but I can't read the schedule or reserve yet.`
          : "I don't have any readings for the rate plan, schedule or reserve.",
        limits: ['schedule_intervals_uncaptured', 'reserve_read_contract_uncaptured'] }
    }
    case 'system_health': {
      const optionalMissing = metadata && Object.values(metadata).some((entry) => entry?.failure)
      const sentence = healthSentence(meta, reachable, failure) +
        (optionalMissing ? " I couldn't read some of the Pod's equipment or software details." : '')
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
function errorSentence(code, name) {
  if (code === 'invalid_arguments') {
    if (name === 'guests_tonight') return 'I need at least one shower. I need valid shower and bath counts and any extra gallons.'
    if (name === 'laundry_ok') return 'I need a hot water estimate between 0 and 10,000 gallons for that wash.'
    if (name === 'last_night_recovery') return 'I need a valid calendar date for that morning.'
    if (name === 'tank_state') return 'I need a planned amount between 1 and 10,000 gallons.'
    if (['flow_events', 'leak_watch', 'cost_truth', 'energy_report', 'heat_pump_state'].includes(name)) {
      return 'I need a start and end time to check a specific period.'
    }
    return "I don't need any extra details for that question. I can answer it on its own."
  }
  if (code === 'invalid_range') return 'I need both times with their time zones, and the end must come after the start.'
  if (code === 'history_limit') return "I have too much history to read at once. I can check up to 31 days at a time."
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
    ...unavailable(code, errorSentence(code, name)), message }
}
