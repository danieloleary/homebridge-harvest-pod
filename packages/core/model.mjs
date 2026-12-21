import { spokenTemperature, quantity } from './speech.mjs'

export const FRESHNESS_MS = 15 * 60_000
export const DEAD_MS = 60 * 60_000
export const CLOCK_SKEW_MS = 15_000
export const LOW_CHARGE_PERCENT = 25
const NEAR_FULL_PERCENT = 95
const COLD_PROBE_F = 100
export const temperatureDisagreementMessage = "My charge and temperature readings disagree. I need consistent readings to estimate hot water use or refill time."
export const KNOWN_FIRMWARE = ['2.5.21', '2.5.22']
const DEFAULT_SOC_MULTIPLIER = 1.84
// Logger rows omit Pod properties. Match the decoder's assumed tank size.
const LOGGER_CAPACITY = 119 * DEFAULT_SOC_MULTIPLIER
const ageList = new Intl.ListFormat('en-US')

// Generous residential telemetry bounds reject impossible values without
// rounding or replacing a missing sample with zero.
const inRange = (value, min, max) => Number.isFinite(value) && value >= min && value <= max ? value : null
const waterTemperature = (value) => inRange(value, -40, 250)
const clampPercent = value => Math.max(0, Math.min(100, value))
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

// Both transports meet here. Without a source clock the whole sample is
// unusable. A missing measurement only removes its own evidence, since
// turning an unknown rate into zero would falsely report an idle system.
export function normalizeObservation(source, fields) {
  if (!Number.isSafeInteger(fields.time) || fields.time <= 0 || fields.time >= 8.64e15) {
    throw new PodError('api_drift', 'Observation has no valid source timestamp.')
  }
  const call = typeof fields.call === 'string' ? fields.call.trim().toLowerCase() : ''
  const validCall = /^(?:off|fan|(?:heat|cool)(?: stage [1-9]\d*)?)$/.test(call)
  const gallons = volume(fields.gallons)
  const capacity = volume(fields.capacity)
  // Only the gauge saturates. Keep all valid SOC for the reserve budget.
  const exactPercent = capacity > 0 && gallons !== null ? clampPercent(100 * gallons / capacity) : null
  // Below full, the logger may know a more specific capacity than our default.
  const reported = Number.isFinite(fields.charge) ? clampPercent(fields.charge) : null
  // Every positive capacity gives zero charge for an empty tank.
  const displayPercent = exactPercent === 0 || exactPercent === 100
    ? exactPercent : reported ?? (exactPercent === null ? null : Math.round(exactPercent))
  const draw = flowRate(fields.draw)
  const watts = power(fields.watts)
  const circulation = flowRate(fields.circulation)

  return {
    source,
    time: fields.time,
    observedAt: new Date(fields.time).toISOString(),
    ThermalBattery: {
      percent: displayPercent,
      exactPercent,
      equivalentGallons: gallons,
      capacityEquivalentGallons: capacity,
      capacitySource: capacity > 0 ? fields.capacitySource : null,
    },
    reserveEquivalentGallons: volume(fields.reserve),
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
    tankGallonsAgreement: fields.tankGallonsAgreement ?? (gallons === null ? 'missing' : 'single'),
  }
}

export function mapNative(data, properties, firmware) {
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
  const reportedGallons = volume(raw.SOC)
  // Valid charge may exceed nominal capacity. Discard reported gallons above
  // twice the configured capacity.
  const gallons = capacity > 0 && reportedGallons > 2 * capacity ? null : reportedGallons
  const t1 = waterTemperature(raw.T1)
  const t2 = waterTemperature(raw.T2)
  const t3 = waterTemperature(raw.T3)
  // T1 and T10 are raw protocol probes; their physical positions are unverified.
  // Preserve the existing flow calculation and its bounds.
  // When T10 is unavailable, cap the mixing estimate at 125 °F and at the
  // T1 reading. This fallback is only for flow math.
  const mixed = waterTemperature(raw.T10) ?? (t1 === null ? null : Math.min(t1, 125))
  const draw = flowRate(raw.DF1)
  const hydronic = flowRate(raw.DF2)
  // DF2 counts 64 pulses per gallon. Convert pulses per second to gpm for
  // the heating loop, which can move water without anyone opening a tap.
  const circulation = hydronic === null ? null : hydronic * 60 / 64
  // Mixing conserves heat. Each gallon from T1 carries (T1 − T2) degrees
  // of rise above the inlet, so it supplies that rise divided by the rise
  // at the tap. Fall back to DF1 when the correction cannot be made.
  const measuredDraw = draw !== null && draw > 0 && t1 !== null && t2 !== null && mixed > t2 && mixed <= t1
    ? draw * (t1 - t2) / (mixed - t2) : draw
  let call = raw.DS === 0 ? null : data.thermostat_call_mapping?.[String(raw.CALL)]
  if (call === 'HEAT' && typeof raw.HEATER_BOOST !== 'undefined') {
    call = raw.HEATER_BOOST ? 'HEAT STAGE 2' : 'HEAT STAGE 1'
  }
  // Water weighs about 8.34 lb/gal and releases about 1 BTU per lb per °F.
  // The supply-to-return drop turns loop gpm into BTU/h after scaling by 60.
  const heat = circulation !== null && t1 !== null && t3 !== null
    ? circulation * (t1 - t3) * 8.34 * 60 : null

  return normalizeObservation('native', {
    time: raw.TS,
    gallons, capacity, capacitySource: 'pod_properties',
    reserve: volume(tank?.hot_water_reserve_gal) ?? volume(properties?.hot_water_reserve_gal),
    tankTemp: t1, hotWaterTemp: raw.T10, draw: measuredDraw, call,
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
  return normalizeObservation('logger-db', {
    time: loggerTime(row.timestamp),
    charge: agreement === 'disagree' ? null : row.tank_charge_pct,
    gallons: agreement === 'disagree' ? null : logged ?? protocol,
    tankGallonsAgreement: agreement,
    capacity: LOGGER_CAPACITY, capacitySource: 'default',
    tankTemp: row.tank_temp_f,
    hotWaterTemp: row.dhw_temp_f,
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

// Preserve the historical normalized measurement format on disk. The public
// temperature services are unavailable until the probe positions are verified.
export function ownerObservation(observation) {
  if (!observation) return null
  return { ...observation,
    unverifiedProbes: { T1: observation.TankTemp.fahrenheit, T10: observation.HotWaterTemp.fahrenheit },
    TankTemp: { fahrenheit: null }, HotWaterTemp: { fahrenheit: null },
  }
}

// A near-full reported charge contradicts even one cold protocol probe. This
// is a conservative estimate gate; the probes do not establish water safety.
export function temperatureDisagreement(observation) {
  const battery = observation?.ThermalBattery
  if (!battery || (battery.percent === null && battery.exactPercent === null)) return null
  if (!(battery.percent >= NEAR_FULL_PERCENT || battery.exactPercent >= NEAR_FULL_PERCENT)) return false
  const probes = [observation.TankTemp.fahrenheit, observation.HotWaterTemp.fahrenheit]
  if (probes.some(value => Number.isFinite(value) && value < COLD_PROBE_F)) return true
  return probes.every(Number.isFinite) ? false : null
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
  const disagreement = meta.status === 'fresh' ? temperatureDisagreement(observation) : null
  const usable = soc === null || reserve === null || disagreement === true ? null : budgetValue(Math.max(0, soc - reserve))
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
    label: reserveLabels[source], caution, temperatureDisagreement: disagreement,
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
  const gallonsUnit = plan.temperatureDisagreement ? 'equivalent gallon' : 'gallon'
  const waterReference = plan.temperatureDisagreement ? 'at' : 'of hot water at'
  const measures = [
    percent === null ? null : `${Math.round(percent)} percent`,
    equivalentGallons === null ? null : `${equivalentGallons >= 1 ? 'about ' : ''}${quantity(equivalentGallons, gallonsUnit)} ${waterReference} ${spokenTemperature(110, unit)}`,
  ].filter(Boolean).join(', ')
  const temperatureSentence = ' I need verified probe positions to report tank and hot water temperatures.'
  if (meta.status === 'stale') {
    return { trend: null, sentence: `My last Thermal Battery reading is stale. I was at ${measures}, ${readingAge(meta.ageSeconds)} ago.${temperatureSentence}` }
  }
  if (plan.temperatureDisagreement) {
    return { trend: null, sentence: `My Thermal Battery reports ${measures}.${temperatureSentence} ${temperatureDisagreementMessage}` }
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
  const opening = observation.ThermalBattery.exactPercent >= 98 && usable > 0
    ? "I'm comfortably full at" : 'My Thermal Battery is at'
  return { trend, sentence: `${opening} ${measures}.${temperatureSentence}${judgment}` }
}
