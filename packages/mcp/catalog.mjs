import { outputSchema } from './contracts.mjs'
import { timeRange, PodError } from '../core/index.mjs'
import { calendarDate, isoTimestamp } from '../core/logger-db.mjs'
import { instruments } from '../core/presentation.mjs'

const stamp = { type: 'string', format: 'date-time', pattern: isoTimestamp.source, description: 'ISO 8601 timestamp with seconds and a UTC offset (Z or ±HH:MM). Supply both bounds, end after start, up to 31 days; end is exclusive.' }
const temperatureUnit = { type: 'string', enum: ['F', 'C'], default: 'F',
  description: 'Temperature unit for spoken sentences only. Structured measurements retain their named units.' }
const range = { from: stamp, to: stamp }
const companions = {
  tank_state: 'Use showers_available for counts and will_it_last for the evening estimate. Neither promises a refill.',
  hot_water_now: 'I cannot measure tap temperature from T1 or T10. Use hot_water_running for flow only. Neither identifies a person.',
  heat_pump_state: 'Use time_to_full for a refill estimate. Running alone cannot prove tank charging.',
  house_calls: 'Use heat_pump_state to check actual pump operation. A call alone cannot establish runtime.',
  last_night_recovery: 'Use comfort_ledger for pump energy. Energy alone cannot establish room comfort.',
  energy_report: 'Use cost_truth for priced intervals from a paired export. It cannot retrieve vendor reports.',
  cost_truth: 'Use comfort_ledger for estimated morning pump energy. That estimate cannot establish a bill.',
  flow_events: 'Use hot_water_running for current flow. The history cannot establish who used water.',
  schedule_read: 'Quote sentence exactly. Copy both limits codes verbatim: schedule_intervals_uncaptured and reserve_read_contract_uncaptured. List unavailable fields by name. Use heat_pump_state for live pump status. Use will_it_last for an evening estimate. Its assumed rate is not a verified tariff or schedule.',
  system_health: 'Use selftest to check the current evidence. Neither can certify equipment safety.',
  showers_available: 'Use guests_tonight for combined demand. Both estimates exclude future recharge.',
  shower_in_progress: 'Use hot_water_running for measured flow. Neither tool can identify anyone.',
  hot_water_running: 'Use shower_in_progress for a possible draw type. It cannot identify a person or fixture.',
  will_it_last: 'Use schedule_read separately for full daily patterns. Report the last observed recharge and any missing rate plan, schedule and reserve. Use heat_pump_state for current pump status. I cannot predict tomorrow morning or guarantee charging.',
  time_to_full: 'Use schedule_read for the last observed start. It cannot tell you when charging will begin next.',
  yesterday_summary: 'Use flow_events for individual draws. Neither fills gaps in the history.',
  week_summary: 'Use yesterday_summary for the last completed day. Both cover only sampled intervals.',
  guests_tonight: 'Use showers_available for counts under the same reserve. Neither assumes a refill.',
  laundry_ok: 'Use tank_state for current charge. Charge alone cannot tell you how much water a wash uses.',
  comfort_ledger: 'Use schedule_read for the last observed recharge. Neither reveals vacation settings or occupancy.',
  leak_watch: 'Use flow_events for estimated draw volumes. Neither can diagnose a leak or monitor continuously.',
  glance: 'Use schedule_read for observed starts and will_it_last for evening coverage. Neither predicts tomorrow morning.',
  selftest: 'Use system_health for transport details. These checks cannot certify equipment safety.',
}

const makeTool = (name, title, description, utterances, fields = [], properties = {}, required) => ({
  definition: {
    name, title,
    description: `${description} ${companions[name]} Quote headline.verdict and include caveats. People ask: ${utterances.map((phrase) => `"${phrase}"`).join(' / ')}`,
    inputSchema: { type: 'object', properties, additionalProperties: false, ...(required && { required }),
      ...(properties.horizon && { not: { required: ['horizon', 'date'] } }),
      ...(properties.from && !required && { dependencies: { from: ['to'], to: ['from'] } }) },
    outputSchema: outputSchema(name),
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    _meta: { 'harvest/utterances': utterances },
  },
  fields,
})

export const toolEntries = [
  makeTool('tank_state', instruments[0].name, 'Read capped stored heat, calculated charge, tank-top temperature when present, separate pipe probes and verified delivery temperature. Stale charge is historical. Readiness requires agreeing fresh readings and a supplied plan.',
    ["What's the hot water?", 'How much hot water is there?', 'Can we all shower tonight?'], ['ThermalBattery'], {
      temperatureUnit,
      plannedGallons: { type: 'number', minimum: 1, maximum: 10000, description: 'Planned demand in 110 °F equivalent US gallons.' },
    }),
  makeTool('hot_water_now', `${instruments[2].name} and ${instruments[3].name}`, 'Read measured domestic flow and delivery temperature when a verified delivery probe is available.',
    ['Is the hot water hot right now?', 'How hot is the water coming out of my tap right now?'], ['HotWaterTemp', 'WaterFlow'], { temperatureUnit }),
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
  makeTool('cost_truth', 'Heating cost', 'Price measured heating electricity intervals from an optional owner-local meter and tariff export. Only fully contained intervals count; inspect coveredSeconds versus requestedSeconds. Harv asks for the period if omitted.',
    ['What did heating actually cost us in November?'], [], range),
  makeTool('flow_events', 'Water Flow history', 'Extract sampled hot water draws, likely showers and baths, and estimated volume, duration and interval coverage. Short draws may be missed. Flow cannot identify people or fixtures.',
    ['When did we use hot water today?', 'How long was that shower?', 'Who used hot water today?'], ['WaterFlow'], range),
  makeTool('schedule_read', 'Optimization schedule and reserve', 'For an overnight question, will_it_last with a relative horizon includes these schedule limits. Read the rate selector, firmware, first refill start hour, sustained refill window, daily trough and peak coast when available. Patterns are historical only. Configured intervals and reserve remain unknown.',
    ["What schedule is it on, and how much hot water is it holding back?"]),
  makeTool('system_health', 'System health', 'Read transport reachability, firmware, software status, and observation freshness. Logger reachability does not establish Pod reachability or equipment safety.',
    ['Is everything ok with the system?']),
  makeTool('showers_available', 'Shower and bath capacity', 'Estimate separate full showers or shared baths and the showers left after one shared bath, with the reserve and gallons per use.',
    ['How many showers could I take?', 'Can we do a bath and showers tonight?', 'How many baths are left?'], ['ThermalBattery']),
  makeTool('shower_in_progress', 'Shower in progress', 'Use sustained hot water flow to estimate whether a shower or an evening bath fill is likely. Include the first flowing sample, observed duration, and estimated gallons. Flow cannot identify people.',
    ['Is someone in the shower?', 'Who is in the shower?', 'Is someone in the shower right now?'], ['WaterFlow']),
  makeTool('hot_water_running', 'Hot water running', 'Report any positive flow separately from inferred use at 0.3 gpm or more. Flow cannot identify people.',
    ['Is the hot water running?', 'Who is using hot water right now?'], ['WaterFlow']),
  makeTool('will_it_last', 'Hot water through the next cheap window', 'For tomorrow morning, call will_it_last with horizon set to tomorrow_morning. This returns schedule_read evidence and the forecast limit together. Never guess the calendar date. The regular estimate covers the evening until the assumed EV2-A window and requires three evenings of flow history from 3 pm to midnight Pacific.',
    ['Will it last until the next cheap charge?', 'Will the hot water last tomorrow night?', 'Will the hot water last through tomorrow morning, and what would you watch overnight?'], ['ThermalBattery', 'WaterFlow'], {
      horizon: { type: 'string', enum: ['tomorrow_morning', 'tomorrow_night'], description: 'For tomorrow morning or tomorrow night, use this instead of date. Harv resolves the Pacific day and explains the forecast limit.' },
      date: { type: 'string', format: 'date', pattern: '^\\d{4}-\\d{2}-\\d{2}$', description: 'Only for an explicit calendar date. Omit for relative requests and the regular evening estimate.' },
    }),
  makeTool('time_to_full', 'Tank refill time', 'Estimate charging time from recent measurements and give the assumed EV2-A cheap window when idle. Requires fresh capacity and a measured charging rate unless already full.',
    ['How long is it going to take to refill the tank?'], ['ThermalBattery', 'HeatPump', 'WaterFlow', 'HeatCall']),
  makeTool('yesterday_summary', 'Yesterday', 'Estimate hot water use and heat pump runtime from covered intervals yesterday, Pacific time.',
    ['How much hot water did we use yesterday?'], ['WaterFlow', 'HeatPump']),
  makeTool('week_summary', 'Last week', 'Estimate hot water use and heat pump runtime for the last completed Monday to Sunday, Pacific time.',
    ['How long did the pump run last week?'], ['WaterFlow', 'HeatPump']),
  makeTool('guests_tonight', 'Hot water for guests', 'Check a combined plan against the current reserve budget without assuming refill. Uses configured per-use estimates. Harv asks for the shower count if omitted.',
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
  makeTool('glance', 'Hot water at a glance', 'Answer all four questions from a single reading. Give stored charge and equivalent gallons, the outlook until the assumed cheap window, current pump state and any reported problems. I cannot guarantee hot water through morning or certify equipment safety.',
    ['How much hot water do we have, will it last, is the pump running, and is anything wrong?'],
    ['ThermalBattery', 'HeatPump']),
  makeTool('selftest', 'Check my readings', 'Check source access, freshness, charge, pump state, flow and forecast agreement against one cached reading. I report each check and what to do if it fails. I never poll or change settings.',
    ['Can you check your own readings?']),
]

export const toolDefinitions = toolEntries.map(({ definition }) => definition)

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
  if (args.horizon && args.date) throw new PodError('invalid_arguments', 'Supply either a horizon or a date.')
  if (Object.hasOwn(args, 'from') || Object.hasOwn(args, 'to')) timeRange(args.from, args.to)
}
