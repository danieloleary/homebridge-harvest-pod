import { authFix } from '../core/model.mjs'
import plugin from '../homebridge/package.json' with { type: 'json' }

export const serverVersion = plugin.version

const chargeTools = new Set([
  'glance', 'tank_state', 'showers_available', 'will_it_last', 'time_to_full',
  'guests_tonight', 'laundry_ok', 'comfort_ledger', 'system_health', 'selftest',
])

const fixes = {
  invalid_arguments: 'Use the input fields and bounds in the tool description.',
  invalid_range: 'Supply both timestamps with offsets and put the end after the start.',
  history_limit: 'Request a shorter period or check the logger snapshot size.',
  unknown_tool: 'Choose a read-only tool from the current tool list.',
  evidence_unavailable: 'Check the local paired export and its read permissions.',
  overlapping_intervals: 'Remove overlapping intervals from the paired meter export.',
  invalid_evidence_amount: 'Check the units and amounts in the paired meter export.',
  no_paired_morning: 'Pair room and target readings for that morning in the thermostat export.',
  no_priced_heating_intervals: 'Pair metered heating intervals with rates for this period.',
  vendor_report_contract_uncaptured: 'Check the vendor app for the report or use cost_truth with a paired export.',
  logger_history_required: 'Enable local history and collect flow samples for the requested period.',
  logger_history_unavailable: 'Check that the logger database is readable and covers this period.',
  history_unavailable: 'Check local history access and retry for a covered period.',
  insufficient_samples: 'Choose a period with more samples or wait for more readings.',
  insufficient_evening_history: 'Collect at least three evenings of flow readings from 3 pm to midnight Pacific.',
  insufficient_charging_history: 'Collect more complete charging runs before asking for refill time.',
  cheap_window_open: 'Ask again during the next evening wait or check the actual tariff.',
  forecast_horizon: 'Call schedule_read for past recharge starts and schedule limits. Check tank charge, flow and pump activity overnight, then ask again with a fresh reading.',
  reserve_unavailable: 'Check the reserve setting and tank capacity.',
  charging_unknown: 'Check pump power and collect another tank reading.',
  reading_disagreement: 'Compare the tank readings and capacity before using a budget.',
  tank_gallons_unavailable: 'Check the stored heat reading and tank capacity.',
  capacity_unavailable: 'Check the tank capacity and stored heat reading.',
  stale: 'Check the source and wait for a newer observation.',
  dead: 'Restore the source connection and wait for a new observation.',
  unavailable: 'Check the source connection and wait for a usable observation.',
  network_error: 'Check the connection to the Pod and retry.',
  sqlite_error: 'Check the local logger database and its read permissions.',
  read_failed: 'Check the source and retry the read.',
}

function caveatsFor(name, data, tank, { metadata, latestRun, failure: sourceFailure }) {
  const caveats = []
  const add = (field, reason, fix = fixes[reason] ?? authFix(reason, data.source)) => caveats.push({ field, reason, fix })
  const missing = (field, reason, fix) => {
    if (data[field] == null) add(field, reason, fix)
  }
  function rechargeCaveat(field) {
    if (latestRun === undefined) add(field, 'history_unavailable')
    else if (latestRun) add(field, 'recharge_start_unknown',
      'I saw a recharge in progress. Look for an idle reading just before it to identify the start.')
    else add(field, 'no_observed_recharge', 'Look for a sustained recharge in the last 72 hours.')
  }
  const { status, availability, failure, temperature_safety: safety } = data
  if (data.reason === 'input_needed') {
    if (name === 'guests_tonight') add('showers', data.reason, 'Give the number of showers to plan for.')
    else add('hotGallons', data.reason, 'Give the gallons of hot water for that wash.')
    const loginFix = authFix(sourceFailure?.code, data.source)
    if (loginFix) add('sourceReachable', sourceFailure.code, loginFix)
  }
  const fix = authFix(data.reason, data.source)
  if (fix) add('answer', data.reason, fix)
  if (data.message) {
    const schedule = data.schedule_read
    const fix = schedule ? 'Check tank charge, water flow and pump activity overnight. Verify the programmed settings in the vendor app.' : fixes[data.reason]
    add('answer', data.reason, fix ?? fixes.read_failed)
    if (schedule?.reason) add('schedule_read', schedule.reason, schedule.fix)
    if (schedule?.limits) {
      add('schedule_read.intervals', 'schedule_intervals_uncaptured', 'Check programmed intervals in the vendor app.')
      add('schedule_read.reserve', 'reserve_read_contract_uncaptured', 'Check the configured reserve in the vendor app.')
      if (schedule.ratePlan == null) add('schedule_read.ratePlan', 'rate_plan_unavailable', 'Verify the rate plan with your utility.')
      if (schedule.last_charge_start == null) rechargeCaveat('schedule_read.last_charge_start')
    }
    return caveats
  }
  if (['stale', 'dead', 'unavailable'].includes(status)) add('observation', status)
  if (failure && !fix) add('sourceReachable', failure.code, fixes[failure.code] ?? fixes.read_failed)
  if (data.thermalNotice && !data.estimatesPaused) add('thermalNotice', 'thermal_notice', 'Compare the tank and pipe readings and check the rated capacity.')
  if (data.estimatesPaused) add('estimates', 'reading_disagreement')
  if (chargeTools.has(name) && tank) {
    if (data.status === 'fresh' && tank.capacityEquivalentGallons == null) add('capacityEquivalentGallons', 'capacity_unavailable')
    if (tank.percent == null) add('headline.percent', 'capacity_unavailable')
    if (tank.equivalentGallons == null) add('headline.gallons', 'tank_gallons_unavailable')
  }
  if (safety?.tank_at_or_below_floor) add('tank_temp_f', 'storage_at_or_below_floor', 'Check storage temperature with a qualified technician.')
  if (safety?.mixed_above_ceiling) add('hot_water_temp_f', 'delivery_above_ceiling', 'Check the mixing valve and delivery temperature before use.')
  if (name === 'tank_state' || name === 'glance') {
    if (tank.tank_temp_f == null) add('tank_temp_f', 'tank_probe_unavailable', 'Check the T4 tank-top probe.')
    if (tank.hot_water_temp_f == null) add('hot_water_temp_f', 'delivery_probe_unverified', 'Measure at the tap or verify a delivery probe.')
  }
  if (name === 'tank_state') {
    missing('t1_probe_f', 'supply_probe_unavailable', 'Check the T1 pipe probe.')
    missing('t10_probe_f', 'pipe_probe_unavailable', 'Check the T10 pipe probe.')
    if (data.planned_gal != null && data.enough_for_plan == null) add('enough_for_plan', 'budget_unavailable', 'Check fresh tank readings and the reserve.')
  }
  if (name === 'hot_water_now') {
    missing('gallonsPerMinute', 'flow_unavailable', 'Check the domestic flow sensor.')
    missing('temperatureF', 'delivery_probe_unverified', 'Measure at the tap or verify a delivery probe.')
    add('identity', 'flow_cannot_identify_people', 'Ask the person directly. Flow only measures water use.')
    if (data.shower_in_progress.in_use && !data.shower_in_progress.sustained) {
      add('shower_in_progress.approximate_gallons', 'single_flow_sample', 'Wait for another flowing sample.')
    }
  }
  if (['hot_water_running', 'shower_in_progress'].includes(name)) {
    missing('hot_water_gpm', 'flow_unavailable', 'Check the domestic flow sensor.')
    add('identity', 'flow_cannot_identify_people', 'Ask the person directly. Flow only measures water use.')
  }
  if (name === 'shower_in_progress' && data.in_use && !data.sustained) {
    add('approximate_gallons', 'single_flow_sample', 'Wait for another flowing sample.')
  }
  if (name === 'heat_pump_state' || name === 'glance') {
    missing('running', 'pump_power_unavailable', 'Check the heat pump power reading.')
    if (name === 'heat_pump_state') {
      missing('runtime', 'insufficient_samples')
      add('stage', 'stage_unavailable', 'Check the equipment display for compressor stage.')
    }
  }
  if (name === 'house_calls') {
    missing('call', 'thermostat_unavailable', 'Check the thermostat readout.')
    missing('tankDeliveringHeat', 'delivery_state_unavailable', 'Check the circulation reading.')
    missing('heatPumpRunning', 'pump_power_unavailable', 'Check the heat pump power reading.')
    missing('coolingApparentVA', 'cooling_power_unavailable', 'Check the cooling power sensor.')
  }
  if (name === 'glance' || name === 'system_health') {
    for (const [key, receipt] of Object.entries(metadata ?? {})) {
      if (receipt?.failure) add('metadata.' + key, receipt.failure.code, 'Check the Pod connection and retry the equipment details.')
    }
    missing('firmwareKnown', 'firmware_unavailable', 'Check the firmware on the Pod.')
    if (data.firmwareKnown === false) add('firmwareKnown', 'unknown_firmware', 'Compare the installed firmware with the supported list.')
    const reboot = name === 'glance' ? data.rebootPending : data.software?.rebootPending
    if (reboot == null) add('rebootPending', 'software_unavailable', 'Check software status on the Pod.')
    if (reboot) add('rebootPending', 'reboot_pending', 'Review the pending update on the Pod.')
    if (data.source === 'logger-db') add('podReachable', 'logger_only', 'Check Pod connectivity directly. The logger only proves logger access.')
    if (name === 'system_health' && data.pump_status === 'unavailable') {
      add('pump_status', 'pump_power_unavailable', 'Check the heat pump power reading.')
    }
  }
  if (name === 'selftest') {
    for (const check of data.checks) if (!check.passed) add(check.name, check.reason, check.fix)
  }
  if (name === 'schedule_read') {
    if (availability === 'unavailable') add('schedule', 'schedule_unavailable', 'Check the vendor app for the schedule and collect more complete days of readings.')
    add('intervals', 'schedule_intervals_uncaptured', 'Check programmed intervals in the vendor app.')
    add('reserve', 'reserve_read_contract_uncaptured', 'Check the configured reserve in the vendor app.')
    missing('ratePlan', 'rate_plan_unavailable', 'Verify the rate plan with your utility.')
    missing('firmware', 'firmware_unavailable', 'Check the firmware on the Pod.')
    if (data.last_charge_start == null) rechargeCaveat('last_charge_start')
    missing('learned', 'pattern_unavailable', 'Collect more complete days of tank and pump readings.')
  }
  if (name === 'comfort_ledger') {
    add('occupancy', 'occupancy_unavailable', 'Check directly. Pump activity cannot establish occupancy.')
    add('vacation_hold', 'vacation_hold_unavailable', 'Check vacation settings in the vendor app.')
    missing('warmth_bought_morning', 'insufficient_samples')
    if (data.coast_tonight.reason) add('coast_tonight', data.coast_tonight.reason)
  }
  if (data.learned_schedule?.complete_days < data.learned_schedule?.minimum_days) {
    add('learned_schedule', 'insufficient_complete_days', 'Collect at least three complete Pacific days of tank and pump readings.')
  }
  if (Object.hasOwn(data, 'reserve_gal')) {
    missing('reserve_gal', 'reserve_unavailable')
    if (data.reserve_source === 'default') add('reserve_gal', 'assumed_reserve', 'Check the configured reserve before planning use.')
  }
  if (name === 'time_to_full') {
    missing('charging', 'charging_unknown')
    if (data.reason !== 'already_full') missing('charge_gal_per_hour', 'insufficient_charging_history')
  }
  if (name === 'glance' || name === 'will_it_last') {
    const reason = data.forecast_reason ?? data.reason
    if (reason) add('lasts_to_next_charge', reason)
    else add('lasts_to_next_charge', 'assumed_rate_and_usage', 'Verify the rate plan and allow for heating, heat loss and unusual draws.')
  }
  if (data.coveredSeconds < data.requestedSeconds) {
    add('coverage', 'partial_history', 'Check for gaps before comparing totals.')
  }
  if (data.events?.some(event => event.gallons === null)) add('events.gallons', 'insufficient_samples')
  if (name === 'flow_events' && !data.samples && !data.reason) add('events', 'insufficient_samples')
  if (['week_summary', 'yesterday_summary'].includes(name) && availability === 'available') {
    missing('runtime', 'insufficient_samples')
    missing('estimatedGallons', 'insufficient_samples')
  }
  if (availability === 'unavailable' && data.reason && !caveats.some(c => c.reason === data.reason)) {
    add('answer', data.reason, fixes[data.reason] ?? fixes.read_failed)
  }
  if (availability === 'unavailable' && !caveats.length) {
    add('answer', 'missing_readings', 'Check the required readings and settings for this question.')
  }
  return caveats
}

export function envelope(name, data, snapshot = {}) {
  const charge = chargeTools.has(name) ? snapshot.answers?.tank_state : null
  const headline = {
    verdict: data.sentence,
    percent: charge?.percent ?? null,
    gallons: charge?.equivalentGallons ?? null,
  }
  const caveats = caveatsFor(name, data, charge, snapshot)
  const result = { ...data, serverVersion, headline, caveats }
  if (data.availability === 'unavailable') {
    const primary = caveats.find(c => c.reason === data.reason) ?? caveats[0]
    result.reason = primary.reason
    result.fix = primary.fix
  }
  return result
}
