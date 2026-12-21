import { decodeProbes } from './probes.mjs'
import { spokenTemperature, quantity } from './speech.mjs'

export const FRESHNESS_MS = 15 * 60_000
export const DEAD_MS = 60 * 60_000
export const CLOCK_SKEW_MS = 15_000
export const LOW_CHARGE_PERCENT = 25
export const KNOWN_FIRMWARE = ['2.5.21', '2.5.22']
const DEFAULT_SOC_MULTIPLIER = 1.84
// Logger rows omit Pod properties. Match the decoder's assumed tank size.
const LOGGER_CAPACITY = 119 * DEFAULT_SOC_MULTIPLIER
const ageList = new Intl.ListFormat('en-US')

// Generous residential telemetry bounds reject impossible values without
// rounding or replacing a missing sample with zero.
const inRange = (value, min, max) => Number.isFinite(value) && value >= min && value <= max ? value : null
const waterTemperature = (value) => inRange(value, -40, 250)
const volume = (value) => inRange(value, 0, 2_000)
const power = (value) => inRange(value, 0, 30_000)
export const flowRate = (value) => inRange(value, 0, 64)

export class PodError extends Error {
  constructor(code, message, options) {
    super(message, options)
    this.code = code
  }
}

// Logs and local clients see these messages. Raw exceptions can include
// owner paths, addresses or response data, even when the read failed.
export function safeError(error) {
  if (error instanceof PodError) return { code: error.code, message: error.message }
  if (error?.code === 'ERR_SQLITE_ERROR') {
    const reason = error.errstr
    return {
      code: 'sqlite_error',
      message: typeof reason === 'string' && /^[a-z][a-z ]{1,60}$/i.test(reason)
        ? `Logger database: ${reason}.` : 'Logger database could not be read.',
    }
  }
  return { code: 'read_failed', message: 'The telemetry read failed.' }
}

export function firmwareVersion(value) {
  return typeof value === 'string' && /^\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(value) ? value : null
}

// Compare only quantities with a shared reference. A supply pipe or mixed
// outlet can cool at rest and cannot contradict the energy in the tank.
function storedHeat(source, fields) {
  const capacity = volume(fields.capacity)
  const reported = inRange(fields.charge, 0, 100)
  const raw = volume(fields.gallons)
  const oversized = raw > 2 * (capacity > 0 ? capacity : LOGGER_CAPACITY)
  // The two-capacity check is a plausibility guard. A larger logger layout
  // needs corroboration before we spend a large, otherwise isolated value.
  const corroborated = source === 'logger-db' && fields.tankGallonsAgreement === 'agree'
  const rejected = fields.rejected || (fields.gallons != null && raw === null) || (oversized && !corroborated)
  const above = capacity > 0 && raw > capacity
  const ratio = capacity > 0 && raw !== null ? above ? 100 : 100 * raw / capacity : null
  const conflict = reported !== null && ratio !== null && (Number.isInteger(reported)
    ? Math.round(ratio) !== reported : Math.abs(reported - ratio) > 1e-9)
  // The default is only a hypothesis. A rounded logger percentage carries
  // no extra precision. Zero gallons implies zero under every positive size.
  const useReport = raw !== 0 && (conflict || ratio === null)
  const exact = useReport && Number.isInteger(reported) ? null : useReport ? reported : ratio
  const charge = exact ?? reported
  const coldTop = fields.tankPoint === 'top' && Number.isFinite(fields.tankTemp) &&
    fields.tankTemp < 110 && (charge >= 98 || fields.temperatureDisagreement)
  const issue = rejected ? 'rejected' : coldTop ? 'temperature_disagreement'
    : fields.tankGallonsAgreement === 'disagree' ? 'gallon_disagreement'
    : conflict ? 'capacity_disagreement' : fields.charge != null && reported === null ? 'invalid_percent'
    : above ? 'above_nominal' : null
  const hold = rejected || coldTop
  const disputedSize = conflict || (reported !== null && raw === null)
  return {
    ...(issue && { chargeIssue: issue }),
    percent: hold || charge === null ? null : Math.round(charge),
    exactPercent: hold ? null : exact,
    equivalentGallons: hold ? null : raw,
    capacityEquivalentGallons: disputedSize ? null : capacity,
    capacitySource: !disputedSize && capacity > 0 ? fields.capacitySource : null,
  }
}

// Both transports meet here. Without a source clock the whole sample is
// unusable. A missing measurement only removes its own evidence, since
// turning an unknown rate into zero would falsely report an idle system.
export function normalizeObservation(source, fields) {
  if (!Number.isSafeInteger(fields.time) || fields.time <= 0 || fields.time >= 8.64e15) {
    throw new PodError('api_drift', 'Observation has no valid source timestamp.')
  }
  const call = typeof fields.call === 'string' ? fields.call.trim().toLowerCase() : ''
  const validCall = /^(?:off|fan|(?:heat|cool)(?: stage [1-9]\d*)?)$/.test(call)
  const battery = storedHeat(source, fields)
  const draw = flowRate(fields.draw)
  const watts = power(fields.watts)
  const circulation = flowRate(fields.circulation)

  return {
    source,
    time: fields.time,
    observedAt: new Date(fields.time).toISOString(),
    ThermalBattery: battery,
    reserveEquivalentGallons: volume(fields.reserve),
    ...(fields.tankPoint && { tankPoint: fields.tankPoint }),
    TankTemp: { fahrenheit: waterTemperature(fields.tankTemp) },
    HotWaterTemp: { fahrenheit: waterTemperature(fields.hotWaterTemp) },
    WaterFlow: { gallonsPerMinute: draw, active: draw === null ? null : draw > 0 },
    HeatCall: { label: validCall ? call : null, active: validCall ? call.startsWith('heat') : null },
    HeatPump: { watts, running: watts === null ? null : watts > 100 },
    circulationGpm: circulation,
    tankDeliveringHeat: circulation === null ? null : circulation > 0,
    outdoorF: inRange(fields.outdoor, -100, 160),
    heatOutputBtuPerHour: inRange(fields.heatOutput, 0, 100_000),
    airHandlerVA: power(fields.airHandler),
    coolingVA: power(fields.cooling),
    firmware: firmwareVersion(fields.firmware),
    tankGallonsAgreement: fields.tankGallonsAgreement ?? (battery.equivalentGallons === null ? 'missing' : 'single'),
  }
}

// One decoder per source. Losing a previously known layout, size or
// reserve must not silently switch a retry to a less restrictive default.
export function nativeDecoder() {
  const prior = {}
  return (data, properties, firmware) => {
    const sample = mapNative(data, properties, firmware, prior)
    if (firmware) prior.unknown = !KNOWN_FIRMWARE.includes(firmware)
    prior.capacity ||= sample.ThermalBattery.capacityEquivalentGallons > 0
    prior.reserve ||= sample.reserveEquivalentGallons !== null
    prior.labeled ||= data.sensors !== undefined || data.snapshot.sensors !== undefined || properties?.sensors !== undefined
    return sample
  }
}

export function mapNative(data, properties, firmware, prior = {}) {
  const raw = data?.snapshot
  if (!raw || !Object.hasOwn(raw, 'TS')) {
    throw new PodError('api_drift', 'Installer data is missing data.snapshot.TS.')
  }
  // SOC already measures equivalent gallons of 110 °F water. The multiplier
  // converts physical tank volume to the same scale for the denominator only.
  // With the fixture’s 119 gallons and default 1.84, full is 218.96 equivalent
  // gallons. SOC 110 then rounds to 50%. Keep SOC even if capacity is unknown.
  const tank = properties?.tank
  const primary = volume(tank?.primary?.volume)
  const secondary = volume(tank?.secondary?.volume ?? 0)
  const configuredMultiplier = tank?.soc_multiplier
  const multiplier = configuredMultiplier == null || configuredMultiplier === 0
    ? DEFAULT_SOC_MULTIPLIER : inRange(configuredMultiplier, 0, 10)
  const capacity = primary !== null && secondary !== null && multiplier !== null
    ? volume((primary + secondary) * multiplier) : null
  const unknown = firmware ? !KNOWN_FIRMWARE.includes(firmware) : prior.unknown
  const layouts = [data.sensors, raw.sensors, properties?.sensors].filter(value => value !== undefined)
  if (!layouts.length && (prior.labeled || unknown)) layouts.push(null)
  const probes = decodeProbes(raw, ...layouts)
  const { supply: t1, inlet: t2, returning: t3 } = probes
  // Only mixing math may use the legacy 125 °F estimate. Temperature
  // reporting and safety comparisons always need a measured mixed probe.
  const estimatedMixed = !probes.tankPoint && t1 !== null ? Math.min(t1, 125) : null
  const mixed = probes.hotWaterTemp ?? estimatedMixed
  const draw = flowRate(raw.DF1)
  const hydronic = flowRate(raw.DF2)
  // DF2 counts 64 pulses per gallon. Convert pulses per second to gpm for
  // the heating loop, which can move water without anyone opening a tap.
  const circulation = hydronic === null ? null : hydronic * 60 / 64
  // Mixing conserves heat. Each gallon from T1 carries (T1 − T2) degrees
  // of rise above the inlet, so it supplies that rise divided by the rise
  // at the tap. Fall back to DF1 when the correction cannot be made.
  const measuredDraw = draw !== null && draw > 0 && t1 !== null && t2 !== null && mixed !== null && mixed > t2 && mixed <= t1
    ? draw * (t1 - t2) / (mixed - t2) : draw
  let call = raw.DS === 0 || !Number.isSafeInteger(raw.CALL) ? null : data.thermostat_call_mapping?.[String(raw.CALL)]
  if (call === 'HEAT' && typeof raw.HEATER_BOOST !== 'undefined') {
    call = [true, 1].includes(raw.HEATER_BOOST) ? 'HEAT STAGE 2'
      : [false, 0].includes(raw.HEATER_BOOST) ? 'HEAT STAGE 1' : null
  }
  // Water weighs about 8.34 lb/gal and releases about 1 BTU per lb per °F.
  // The supply-to-return drop turns loop gpm into BTU/h after scaling by 60.
  const heat = circulation !== null && t1 !== null && t3 !== null
    ? circulation * (t1 - t3) * 8.34 * 60 : null

  const reserve = volume(tank?.hot_water_reserve_gal) ?? volume(properties?.hot_water_reserve_gal)
  const lostMetadata = (prior.capacity && !(capacity > 0)) || (prior.reserve && reserve === null)
  return normalizeObservation('native', {
    rejected: lostMetadata && volume(raw.SOC) > 0,
    time: raw.TS,
    gallons: raw.SOC, capacity, capacitySource: 'pod_properties',
    reserve,
    tankTemp: probes.tankTemp, tankPoint: probes.tankPoint, hotWaterTemp: probes.hotWaterTemp, draw: measuredDraw, call,
    watts: raw.P1, circulation, outdoor: raw.OUTDOOR_TEMP,
    heatOutput: heat <= 50_000 ? heat : null,
    airHandler: properties?.system_type === 'OPEN' ? raw.P2 : null,
    cooling: properties?.system_type === 'OPEN' ? raw.P6 : null,
    firmware,
  })
}

// Date.parse normalizes impossible days and 24:00 to the next day.
export function calendarDate(value) {
  const time = Date.parse(value + 'T00:00:00Z')
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value
}

export const isoTimestamp = /^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/

export function timestampMillis(value) {
  return typeof value === 'string' && isoTimestamp.test(value) && calendarDate(value.slice(0, 10)) ? Date.parse(value) : NaN
}

// Some logger exports retain sub-millisecond precision. Truncate only
// fractional seconds, leaving the public MCP timestamp contract unchanged.
export function loggerTime(value) {
  return typeof value === 'string' ? timestampMillis(value.replace(/(\.\d{3})\d{1,6}(?=Z|[+-])/, '$1')) : NaN
}

// The logger already supplies charge and flow in display units. Applying
// the native tank multiplier or mixing correction here would count it twice.
export function mapLogger(row) {
  const logged = volume(row.tank_gal)
  const protocol = volume(row.protocol_soc_gal)
  // These are the same quantity at the same timestamp. Allow one tenth of a
  // gallon for rounding, including small floating-point error at the boundary.
  const agreement = logged === null && protocol === null ? 'missing'
    : logged === null || protocol === null ? 'single'
    : Math.abs(logged - protocol) <= 0.1 + 1e-12 ? 'agree' : 'disagree'
  const probes = row.probe_json ? JSON.parse(row.probe_json) : null
  return normalizeObservation('logger-db', {
    time: loggerTime(row.timestamp),
    charge: agreement === 'disagree' ? null : row.tank_charge_pct,
    gallons: agreement === 'disagree' ? null : logged ?? protocol,
    rejected: (row.tank_gal != null && logged === null) || (row.protocol_soc_gal != null && protocol === null),
    tankGallonsAgreement: agreement,
    capacity: LOGGER_CAPACITY, capacitySource: 'default',
    ...(probes ? decodeProbes(probes, probes.sensors)
      : { tankTemp: row.tank_temp_f, hotWaterTemp: row.dhw_temp_f }),
    draw: row.hot_water_gpm,
    call: row.thermostat_call,
    watts: row.sanco2_w,
    circulation: row.circ_pump_gpm,
    outdoor: row.outdoor_f,
    heatOutput: row.heater_output_btu,
    airHandler: row.air_handler_va,
    cooling: row.hpac_va,
  })
}

export function hasTelemetry(observation) {
  const { ThermalBattery, TankTemp, HotWaterTemp, WaterFlow, HeatCall, HeatPump } = observation
  return [ThermalBattery.percent, ThermalBattery.equivalentGallons, TankTemp.fahrenheit, HotWaterTemp.fahrenheit,
    WaterFlow.gallonsPerMinute, HeatCall.label, HeatPump.watts, observation.circulationGpm,
    observation.outdoorF, observation.heatOutputBtuPerHour, observation.airHandlerVA, observation.coolingVA]
    .some((value) => value !== null)
}

// Source age alone sets the bands: 5 and 15 minutes are fresh, over 15
// minutes is stale, and 60 minutes or more is dead. A dead sample retains
// diagnostics only. The state also checks whether the latest read supplied data.
export function freshness(observation, now = Date.now(), source = observation?.source ?? null) {
  const ageMs = Number.isSafeInteger(observation?.time) && observation.time > 0 && observation.time < 8.64e15 &&
    Number.isSafeInteger(now) ? now - observation.time : null
  const status = ageMs === null || ageMs < -CLOCK_SKEW_MS
    ? 'unavailable' : ageMs >= DEAD_MS ? 'dead' : ageMs > FRESHNESS_MS ? 'stale' : 'fresh'
  return {
    source,
    status,
    observedAt: observation?.observedAt ?? null,
    tankGallonsAgreement: observation?.tankGallonsAgreement ?? null,
    ageSeconds: ageMs === null ? null : Math.floor(Math.max(ageMs, 0) / 1000),
  }
}

export function readingAge(ageSeconds) {
  const minutes = Math.floor(ageSeconds / 60)
  const parts = [
    [Math.floor(minutes / 1440), 'day'],
    [Math.floor(minutes / 60) % 24, 'hour'],
    [minutes % 60, 'minute'],
  ].filter(([count]) => count)
  return ageList.format(parts.map(([count, unit]) => `${count} ${unit}${count === 1 ? '' : 's'}`))
}

// Pump power above 100 W indicates operation. To infer charging we also
// need evidence that domestic water and space heating are both idle.
// An unknown competing load leaves charging uncertain.
export function tankCharging({ HeatPump, WaterFlow, HeatCall, tankDeliveringHeat }) {
  if (HeatPump.running === false || WaterFlow.active || HeatCall.active || tankDeliveringHeat) return false
  return HeatPump.running && WaterFlow.active === false && HeatCall.active === false && tankDeliveringHeat === false
    ? true : null
}

export function agedReading(meta, subject) {
  if (meta.status === 'dead') return `I've only got an expired ${subject}, ${readingAge(meta.ageSeconds)} old.`
  if (meta.status === 'stale') return `My last ${subject} is ${readingAge(meta.ageSeconds)} old, so it's stale.`
  return null
}

// Ignore binary arithmetic noise at decimal boundaries (for example,
// 70.1 minus 60). Never use the rounded spoken amount for a decision.
export const budgetValue = value => Number(value.toPrecision(14))

const reserveLabels = { configured: 'configured', pod_properties: 'Pod', default: 'assumed' }

// SOC and the reserve are already 110 °F equivalents. Never reconstruct
// spendable gallons from a rounded percentage or spend the reserve twice.
export function readiness(observation, meta, { plannedGallons, reserveGallons } = {}) {
  const soc = meta.status === 'fresh' ? observation.ThermalBattery.equivalentGallons : null
  const podReserve = observation?.reserveEquivalentGallons
  const configured = reserveGallons != null
  const reserve = configured ? volume(reserveGallons) : podReserve ?? 60
  const source = configured ? 'configured' : podReserve != null ? 'pod_properties' : 'default'
  const usable = soc === null || reserve === null ? null : budgetValue(Math.max(0, soc - reserve))
  const demand = Number.isFinite(plannedGallons) && plannedGallons > 0 && plannedGallons <= 10000 ? plannedGallons : null
  // After a nominal sample period, unobserved draws make even a known
  // reserve less informative. These are qualitative limits, not probabilities.
  const aging = meta.ageSeconds >= 300
  const confidence = usable === null ? 'unavailable' : aging || source === 'default' ? 'low' : 'moderate'
  const caution = aging ? ` My reading is ${readingAge(meta.ageSeconds)} old, so I may have missed some use.`
    : source === 'default' ? " I'm less certain because I'm assuming the reserve." : ''
  return {
    budget: { soc_gal: soc, reserve_gal: reserve, reserve_source: source, gallons_above_reserve: usable, confidence },
    planned_gal: demand, enough_for_plan: usable === null || demand === null ? null : usable >= demand,
    label: reserveLabels[source], caution,
  }
}

export function tankSummary(observation, meta, plannedGallons) {
  return describeTank(observation, meta, readiness(observation, meta, { plannedGallons }))
}

export function describeTank(observation, meta, plan, unit) {
  if (meta.status === 'dead') return { trend: null, sentence: agedReading(meta, 'Thermal Battery reading') }
  const { percent, equivalentGallons } = observation?.ThermalBattery ?? { percent: null, equivalentGallons: null }
  if (meta.status === 'fresh' && observation?.tankGallonsAgreement === 'disagree') {
    return { trend: null, sentence: "My tank readings disagree, so I can't report the charge." }
  }
  if (meta.status === 'unavailable' || (percent === null && equivalentGallons === null)) {
    const sentence = meta.status === 'stale'
      ? `My last Pod reading is ${readingAge(meta.ageSeconds)} old, so it's stale. I had no Thermal Battery charge reading then.`
      : "I can't see a Thermal Battery reading right now."
    return { trend: null, sentence }
  }
  const measures = [
    percent === null ? null : `${Math.round(percent)} percent`,
    equivalentGallons === null ? null : `${equivalentGallons >= 1 ? 'about ' : ''}${quantity(equivalentGallons, 'gallon')} of hot water at ${spokenTemperature(110, unit)}`,
  ].filter(Boolean).join(', ')
  const verb = meta.status === 'stale' ? 'was' : 'is'
  const tankTemp = observation?.TankTemp?.fahrenheit
  const hotWaterTemp = observation?.HotWaterTemp?.fahrenheit
  const temperatures = [
    Number.isFinite(tankTemp) ? `tank${observation.tankPoint === 'top' ? ' top' : ''} ${verb} ${spokenTemperature(tankTemp, unit)}` : null,
    Number.isFinite(hotWaterTemp) ? `hot water ${verb} ${spokenTemperature(hotWaterTemp, unit)}` : null,
  ].filter(Boolean).join(' and the ')
  const temperatureSentence = temperatures ? ` My ${temperatures}.` : ''
  if (meta.status === 'stale') {
    return { trend: null, sentence: `My last Thermal Battery reading is stale. I was at ${measures}, ${readingAge(meta.ageSeconds)} ago.${temperatureSentence}` }
  }
  const trend = tankCharging(observation) ? 'charging' : null
  let judgment = trend === 'charging' ? " I'm charging up with the heat pump." : ''
  const { gallons_above_reserve: usable, reserve_gal: reserve } = plan.budget
  if (usable !== null) {
    judgment += ` I estimate ${quantity(usable, 'gallon')} above the ${plan.label} reserve of ${quantity(reserve, 'gallon')}.`
    if (usable === 0) judgment += " I'd be careful with hot water."
    if (plan.enough_for_plan !== null) {
      judgment += plan.enough_for_plan
        ? " I think I've got enough for the hot water you planned to use."
        : " I'm afraid I'm short of the hot water you planned to use."
    }
    judgment += plan.caution
  } else {
    judgment += reserve === null ? " I need a valid reserve to estimate how much I can use." : " I need a gallon reading to estimate what's left above reserve."
  }
  const opening = observation.ThermalBattery.capacityEquivalentGallons > 0 && observation.ThermalBattery.exactPercent >= 98 && usable > 0
    ? "I'm comfortably full at" : 'My Thermal Battery is at'
  return { trend, sentence: `${opening} ${measures}.${temperatureSentence}${judgment}` }
}
