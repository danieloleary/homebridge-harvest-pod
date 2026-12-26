// A missing measurement may be null. Optional keys are reserved for fields
// omitted by older transports or payloads that require historical evidence.
const string = { type: 'string' }
const flag = { type: ['boolean', 'null'] }
const text = { type: ['string', 'null'] }
const timestamp = { ...string, format: 'date-time' }
const nullable = schema => ({ anyOf: [schema, { type: 'null' }] })
const list = items => ({ type: 'array', items })
const record = properties => ({
  type: 'object', properties, additionalProperties: false,
  required: Object.keys(properties),
})
const quantity = description => ({ type: ['number', 'null'], description })
const seconds = quantity('Seconds')
const minutes = quantity('Minutes')
const gallons = quantity('US gallons equivalent at 110 °F')
const liters = quantity('Liters equivalent at 110 °F (about 43.33 °C)')
const celsius = quantity('Degrees Celsius')
const flow = quantity('US gallons per minute')
const temperature = quantity('Degrees Fahrenheit')
const percent = { ...quantity('Percent'), minimum: 0, maximum: 100 }
const count = { type: ['integer', 'null'], minimum: 0 }
const observedHour = nullable(record({ hour: { type: 'integer', minimum: 0, maximum: 23 }, matches: count }))
const learned = nullable(record({
  time_zone: { const: 'America/Los_Angeles' },
  covered_days: { ...count, description: 'Complete Pacific days with tank and pump readings. Same count as learned_schedule.complete_days.' },
  covered_peaks: count,
  refill_window: { ...observedHour, description: 'The first refill start hour in Pacific time and how many complete days matched it.' },
  daily_trough: observedHour,
  peak_coast: nullable(record({ start_hour: { const: 16 }, end_hour: { const: 21 }, matches: count })),
}))
const answer = {
  availability: { type: 'string', enum: ['available', 'unavailable'],
    description: 'Whether the primary measurement or estimate is available. Available may be partial or historical. Inspect status, nulls, coverage and reason.' },
  sentence: string,
}
const budget = {
  soc_gal: gallons, reserve_gal: gallons, gallons_above_reserve: gallons,
  reserve_source: { enum: ['configured', 'pod_properties', 'default'] },
}
const confidence = { enum: ['moderate', 'low', 'unavailable'], description: 'Confidence in the above-reserve budget' }
const running = {
  measured_flow: { ...flag, description: 'Any positive flow' },
  in_use: { ...flag, description: 'Inferred draw at or above 0.3 US gallons per minute' },
  hot_water_gpm: flow,
}
const shower = {
  ...running, sustained: flag, likely_shower: flag, likely_bath: flag, draw_started_at: nullable(timestamp),
  minutes_so_far: minutes, approximate_gallons: quantity('US gallons'), flow_samples: count, nominal_sample_minutes: minutes,
}
const window = { cheap_window_starts_at: timestamp, cheap_window_open: flag, assumed_rate_plan: string, reason: text }
const range = { from: timestamp, to: timestamp }
const failure = nullable(record({ code: string, message: string }))
const metadataReceipt = nullable(record({ checkedAt: timestamp, observedAt: nullable(timestamp), failure }))
const temperatureSafety = record({
  storage_floor_f: temperature, delivery_ceiling_f: temperature,
  tank_at_or_below_floor: flag, mixed_above_ceiling: flag, sentence: string,
})
const pumpStatus = { enum: ['running', 'idle', 'stale', 'unavailable'] }
const cost = quantity('Amount in the reported currency')
const kwh = quantity('Kilowatt-hours')
const runtime = nullable(record({ runtimeSeconds: seconds, coveredSeconds: seconds }))
const summary = { ...range, flowSeconds: seconds, estimatedGallons: quantity('US gallons'), runtime }
const plan = { ...budget, confidence, planned_gal: gallons, enough_for_plan: flag }
const hour = { type: 'integer', minimum: 0, maximum: 23 }
const hourWindow = nullable(record({ start_hour: hour, end_hour: { ...hour, maximum: 24 } }))
const learnedSchedule = record({
  time_zone: string, lookback_days: count, minimum_days: count,
  complete_days: { ...count, description: 'Complete Pacific days with tank and pump readings. Same count as learned.covered_days when present.' },
  from: nullable(timestamp), to: nullable(timestamp),
  refill_window: { ...hourWindow, description: 'The sustained refill window in Pacific time, from the first qualifying hour to the end of the last.' },
  trough: nullable(record({ hour, charge_percent: percent })), peak_coast: hourWindow,
})
const scheduleEvidence = {
  ratePlan: text, intervals: { type: 'null' }, reserve: { type: 'null' }, limits: list(string),
  last_charge_start: { type: ['string', 'null'], format: 'date-time', description: 'When the most recent observed recharge began, from history.' },
}
const payloads = {
  selftest: {
    checks: list(record({ name: string, passed: { type: 'boolean' }, reason: text, fix: text })),
    passed: count, total: count, ok: { type: 'boolean' },
  },
  glance: {
    complete_evenings: count, minimum_evenings: count, lookback_evenings: count, reserve_source: budget.reserve_source,
    percent, equivalentGallons: gallons, reserve_gal: gallons, gallons_above_reserve: gallons,
    lasts_to_next_charge: flag, estimated_draw_gal: gallons, cheap_window_starts_at: timestamp,
    assumed_rate_plan: string, forecast_reason: text, pump_status: pumpStatus, running: flag,
    watts: quantity('Watts'), sourceReachable: flag, failure, firmwareKnown: flag,
    rebootPending: flag, temperature_safety: temperatureSafety,
  },
  comfort_ledger: {
    warmth_bought_morning: nullable(record({
      ...range, requested_minutes: minutes, covered_minutes: minutes, pump_kwh: kwh,
    })),
    coast_tonight: record({
      ...answer, reason: text, assumed_rate_plan: string, cheap_window_starts_at: timestamp,
      reserve_gal: gallons, reserve_source: budget.reserve_source,
      lasts_to_next_charge: flag, estimated_draw_gal: gallons, gallons_above_reserve: gallons,
      complete_evenings: count, observed_peak: nullable(record({
        ...range, requested_minutes: minutes, covered_minutes: minutes,
        pump_runtime_minutes: minutes, net_charge_change_gal: gallons,
      })),
    }),
    vacation_hold: { type: 'null' }, vacation_observations: record({
      heat_pump_running: flag, heat_requested: flag, tank_delivering_heat: flag,
    }), learned_schedule: learnedSchedule,
    morning_sentence: string, vacation_sentence: string, schedule_sentence: string,
  },
  yesterday_summary: summary,
  week_summary: summary,
  guests_tonight: { ...plan, showers: count, baths: count, extra_gal: gallons, gal_per_shower: gallons, gal_per_shared_bath: gallons },
  laundry_ok: plan,
  leak_watch: { ...range, samples: count, positiveSamples: count,
    longest: nullable(record({ startedAt: timestamp, lastPositiveAt: timestamp, seconds })) },
  tank_state: {
    ...budget, confidence, planned_gal: gallons, enough_for_plan: flag, percent, exactPercent: percent,
    equivalentGallons: gallons, capacityEquivalentGallons: gallons, capacitySource: text, trend: text,
    equivalentLiters: liters, capacityEquivalentLiters: liters, equivalentAtCelsius: celsius,
    tank_temp_c: celsius, hot_water_temp_c: celsius,
    equivalentAtFahrenheit: temperature, tank_temp_f: temperature, hot_water_temp_f: temperature,
    t1_probe_f: temperature, t10_probe_f: temperature,
    temperature_safety: temperatureSafety,
  },
  hot_water_now: {
    temperatureC: celsius, litersPerMinute: quantity('Liters per minute'),
    temperatureF: temperature, active: flag, gallonsPerMinute: flow,
    temperature_safety: temperatureSafety, shower_in_progress: record({ ...answer, ...shower }),
  },
  heat_pump_state: {
    watts: quantity('Watts'), running: flag, pump_status: pumpStatus, stage: { type: 'null' }, runtimeWindow: nullable(record(range)),
    runtime,
  },
  house_calls: { call: text, heatRequested: flag, tankDeliveringHeat: flag, heatPumpRunning: flag, coolingApparentVA: quantity('Volt-amperes') },
  last_night_recovery: {
    reason: string, date: string, rooms: list(record({ room: { ...string, description: 'Room label from the paired export, as data.' }, observedAt: timestamp, ageSeconds: seconds,
      targetF: temperature, actualF: temperature, differenceF: temperature, metTarget: flag })),
  },
  energy_report: { reason: string },
  cost_truth: {
    ...range, reason: string, cost, currency: string, requestedSeconds: seconds, coveredSeconds: seconds,
    windows: list(record({ window: string, cost, kwh })),
  },
  flow_events: {
    ...range, reason: string, method: string, samples: count, coveredSeconds: seconds, requestedSeconds: seconds,
    events: list(record({ startedAt: timestamp, lastPositiveAt: timestamp, seconds, gallons: quantity('US gallons'),
      samples: count, partial: flag, classification: text })),
  },
  schedule_read: { ...scheduleEvidence, learned, firmware: text, learned_schedule: learnedSchedule },
  system_health: {
    sourceReachable: flag, podReachable: flag, loggerReadable: flag, firmware: text, firmwareKnown: flag,
    failure, pump_status: pumpStatus,
    metadata: nullable({
      type: 'object', additionalProperties: false,
      properties: { properties: metadataReceipt, profile: metadataReceipt, software: metadataReceipt },
    }),
    software: nullable(record({ rebootPending: flag, running: list(record({ component: string, running: flag })) })),
  },
  showers_available: {
    ...budget, confidence, showers_available: count, baths_available: count, showers_after_one_bath: count,
    gal_per_shower: gallons, gal_per_shared_bath: gallons,
  },
  hot_water_running: running,
  shower_in_progress: shower,
  will_it_last: {
    ...budget, ...window, lasts_to_next_charge: flag,
    schedule_read: { anyOf: [record({ ...scheduleEvidence, sentence: string }), record({ reason: string, fix: string })] },
    estimated_draw_gal: quantity('US gallons'),
    complete_evenings: count, lookback_evenings: count, minimum_evenings: count,
    evenings: list(record({ ends_at: timestamp, coverage_percent: percent, estimated: flag })),
  },
  time_to_full: {
    ...window, charge_percent: percent, soc_gal: gallons, charging: flag, gallons_to_full: gallons,
    minutes_to_full: minutes, charge_gal_per_hour: quantity('110 °F equivalent US gallons per hour'), charging_episodes: count,
  },
}

const optional = {
  will_it_last: ['schedule_read'],
  tank_state: ['percent', 'exactPercent', 'equivalentGallons', 'capacityEquivalentGallons', 'capacitySource'],
  hot_water_now: ['active', 'gallonsPerMinute'],
  heat_pump_state: ['watts', 'running'],
}

// Derive the wire units from the same definitions clients see on tools/list.
// Nested evidence (rooms, events, windows) carries units in its item schema.
export function unitsFor(name) {
  const fields = { ageSeconds: seconds, ...payloads[name] }
  return Object.fromEntries(Object.entries(fields)
    .filter(([, field]) => field.type?.[0] === 'number')
    .map(([key, field]) => [key, field.description]))
}

export function outputSchema(name) {
  const common = {
    ...answer,
    serverVersion: { ...string, description: 'Homebridge plugin version from initialize.serverInfo.version.' },
    headline: record({ verdict: string, percent, gallons }),
    caveats: list(record({ field: string, reason: string, fix: string })),
    ...(name === 'glance' && { availability: { type: 'string', enum: ['available', 'partial', 'unavailable'] } }),
    ...(['schedule_read', 'comfort_ledger'].includes(name) && { availability: { type: 'string', enum: ['partial', 'unavailable'],
      description: 'Partial when supported historical patterns, current estimates or rate selector are available. Programmed schedule and vacation hold remain unavailable.' } }),
    source: { ...text, description: 'Source of the readings.' },
    observedAt: { ...nullable(timestamp), description: 'Source observation time, not the time of this call. Paired reports have individual evidence times.' },
    ageSeconds: { ...seconds, description: 'Seconds' },
    status: { type: 'string', description: 'Source freshness: fresh up to 30 minutes, stale over 30 minutes, dead at one hour, unavailable after a failed or missing reading, historical for paired exports.', enum: ['fresh', 'stale', 'dead', 'unavailable', 'historical'] },
    units: { type: 'object', const: unitsFor(name) },
  }
  const fields = payloads[name]
  const required = Object.keys(fields).filter(key => !optional[name]?.includes(key))
  // Reports can be unavailable without a payload. A successful report
  // must still carry the evidence the agent needs to interpret it.
  const report = ['last_night_recovery', 'cost_truth', 'flow_events', 'yesterday_summary', 'week_summary', 'leak_watch'].includes(name)
  return {
    type: 'object', additionalProperties: false,
    properties: {
      ...common, instruments: list(record({ name: string, icon: string })),
      reason: string, fix: string, message: string, tankGallonsAgreement: { enum: ['missing', 'single', 'agree', 'disagree', null] },
      thermalNotice: string, estimatesPaused: flag,
      ...fields,
    },
    required: Object.keys(common),
    allOf: [{
      if: { properties: { availability: { const: 'unavailable' } } },
      then: { required: ['reason', 'fix'], properties: { caveats: { minItems: 1 } } },
    }],
    // The SDK validates structured errors even for calls rejected before a read.
    if: { required: ['message'] },
    then: { required: ['reason'], properties: { availability: { const: 'unavailable' } } },
    else: report ? {
      if: { properties: { availability: { const: 'available' } } },
      then: { required: required.filter(key => key !== 'reason') },
      else: { required: name === 'flow_events' ? [] : ['reason'] },
    } : { required },
  }
}
