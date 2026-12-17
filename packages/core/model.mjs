export const FRESHNESS_MS = 15 * 60_000
export const CLOCK_SKEW_MS = 15_000
export const LOW_CHARGE_PERCENT = 25
export const KNOWN_FIRMWARE = ['2.5.21', '2.5.22']
const DEFAULT_SOC_MULTIPLIER = 1.84

const finite = (value) => Number.isFinite(value) ? value : null
const nonnegative = (value) => Number.isFinite(value) && value >= 0 ? value : null
const pulseRate = (value) => nonnegative(value) !== null && value <= 64 ? value : null

export class PodError extends Error {
  constructor(code, message, options) {
    super(message, options)
    this.code = code
  }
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
  const charge = nonnegative(fields.charge)
  const draw = nonnegative(fields.draw)
  const watts = nonnegative(fields.watts)
  const circulation = nonnegative(fields.circulation)

  return {
    source,
    time: fields.time,
    observedAt: new Date(fields.time).toISOString(),
    ThermalBattery: {
      percent: charge !== null && charge <= 100 ? charge : null,
      equivalentGallons: nonnegative(fields.gallons),
      capacityEquivalentGallons: nonnegative(fields.capacity),
    },
    reserveEquivalentGallons: nonnegative(fields.reserve),
    TankTemp: { fahrenheit: finite(fields.tankTemp) },
    HotWaterTemp: { fahrenheit: finite(fields.hotWaterTemp) },
    WaterFlow: { gallonsPerMinute: draw, active: draw === null ? null : draw > 0 },
    HeatCall: { label: validCall ? call : null, active: validCall ? call.startsWith('heat') : null },
    HeatPump: { watts, running: watts === null ? null : watts > 100 },
    circulationGpm: circulation,
    tankDeliveringHeat: circulation === null ? null : circulation > 0,
    outdoorF: finite(fields.outdoor),
    heatOutputBtuPerHour: nonnegative(fields.heatOutput),
    airHandlerVA: nonnegative(fields.airHandler),
    coolingVA: nonnegative(fields.cooling),
    firmware: firmwareVersion(fields.firmware),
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
  const primary = nonnegative(tank?.primary?.volume)
  const secondary = nonnegative(tank?.secondary?.volume ?? 0)
  const configuredMultiplier = tank?.soc_multiplier
  const multiplier = configuredMultiplier == null || configuredMultiplier === 0
    ? DEFAULT_SOC_MULTIPLIER : nonnegative(configuredMultiplier)
  const capacity = primary !== null && secondary !== null && multiplier !== null
    ? (primary + secondary) * multiplier : null
  const gallons = nonnegative(raw.SOC)
  const t1 = finite(raw.T1)
  const t2 = finite(raw.T2)
  const t3 = finite(raw.T3)
  // When T10 is missing, cap the mixing estimate at 125 °F and at the tank
  // temperature. Only an actual T10 can populate the hot water thermometer.
  const mixed = finite(raw.T10) ?? (t1 === null ? null : Math.min(t1, 125))
  const draw = pulseRate(raw.DF1)
  const hydronic = pulseRate(raw.DF2)
  // DF2 counts 64 pulses per gallon. Convert pulses per second to gpm for
  // the heating loop, which can move water without anyone opening a tap.
  const circulation = hydronic === null ? null : hydronic * 60 / 64
  // Mixing conserves heat. Each gallon from T1 carries (T1 − T2) degrees
  // of rise above the inlet, so it supplies that rise divided by the rise
  // at the tap. Fall back to DF1 when the correction cannot be made.
  const measuredDraw = draw !== null && draw > 0 && t1 !== null && t2 !== null && mixed > t2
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
    charge: capacity > 0 && gallons !== null ? Math.min(100, Math.round(100 * gallons / capacity)) : null,
    gallons, capacity,
    reserve: nonnegative(tank?.hot_water_reserve_gal) ?? nonnegative(properties?.hot_water_reserve_gal),
    tankTemp: t1, hotWaterTemp: raw.T10, draw: measuredDraw, call,
    watts: raw.P1, circulation, outdoor: raw.OUTDOOR_TEMP,
    heatOutput: heat <= 50_000 ? heat : null,
    airHandler: properties?.system_type === 'OPEN' ? raw.P2 : null,
    cooling: properties?.system_type === 'OPEN' ? raw.P6 : null,
    firmware,
  })
}

// The logger already supplies charge and flow in display units. Applying
// the native tank multiplier or mixing correction here would count it twice.
export function mapLogger(row) {
  return normalizeObservation('logger-db', {
    time: Date.parse(row.timestamp),
    charge: row.tank_charge_pct,
    gallons: row.tank_gal,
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

// Only the source clock dates the measurement. Allow 15 seconds of clock
// skew and keep exactly 15 minutes fresh, even if the last poll failed.
export function freshness(observation, now = Date.now(), source = observation?.source ?? null) {
  const ageMs = observation ? now - observation.time : null
  const status = ageMs === null || ageMs < -CLOCK_SKEW_MS
    ? 'unavailable' : ageMs > FRESHNESS_MS ? 'stale' : 'fresh'
  return {
    source,
    status,
    observedAt: observation?.observedAt ?? null,
    ageSeconds: ageMs === null ? null : Math.floor(Math.max(ageMs, 0) / 1000),
  }
}

// Pump power above 100 W indicates operation. To infer charging we also
// need evidence that domestic water and space heating are both idle.
// An unknown competing load leaves charging uncertain.
export function tankCharging({ HeatPump, WaterFlow, HeatCall, tankDeliveringHeat }) {
  if (HeatPump.running === false || WaterFlow.active || HeatCall.active || tankDeliveringHeat) return false
  return HeatPump.running && WaterFlow.active === false && HeatCall.active === false && tankDeliveringHeat === false
    ? true : null
}

export function tankSummary(observation, meta, plannedGallons) {
  const { percent, equivalentGallons } = observation?.ThermalBattery ?? { percent: null, equivalentGallons: null }
  if (meta.status === 'unavailable' || (percent === null && equivalentGallons === null)) {
    return { trend: null, sentence: "I can't see a Thermal Battery reading right now." }
  }
  const measures = [
    percent === null ? null : `${Math.round(percent)} percent`,
    equivalentGallons === null ? null : `about ${Math.round(equivalentGallons)} gallons of hot water equivalent`,
  ].filter(Boolean).join(', ')
  const verb = meta.status === 'stale' ? 'was' : 'is'
  const tankTemp = observation.TankTemp?.fahrenheit
  const hotWaterTemp = observation.HotWaterTemp?.fahrenheit
  const temperatures = [
    Number.isFinite(tankTemp) ? `tank ${verb} ${tankTemp} degrees Fahrenheit` : null,
    Number.isFinite(hotWaterTemp) ? `hot water ${verb} ${hotWaterTemp} degrees Fahrenheit` : null,
  ].filter(Boolean).join(' and the ')
  const temperatureSentence = temperatures ? ` My ${temperatures}.` : ''
  if (meta.status === 'stale') {
    return { trend: null, sentence: `My last Thermal Battery reading is stale. It was ${measures}, ${Math.floor(meta.ageSeconds / 60)} minutes ago.${temperatureSentence}` }
  }
  const trend = tankCharging(observation) ? 'charging' : null
  let judgment = trend === 'charging' ? ' The heat pump is charging me up.' : ''
  if (equivalentGallons !== null && plannedGallons > 0) {
    judgment += equivalentGallons >= plannedGallons
      ? " I've got enough for the hot water you planned to use."
      : " I'm short of the hot water you planned to use."
  }
  return { trend, sentence: `My Thermal Battery is at ${measures}.${temperatureSentence}${judgment}` }
}
