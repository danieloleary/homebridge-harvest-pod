import { isAbsolute } from 'node:path'
import { FRESHNESS_MS, freshness, PodError, tankSummary } from './model.mjs'
import { loggerTransport } from './logger-db.mjs'
import { nativeTransport } from './native.mjs'

export { CLOCK_SKEW_MS, FRESHNESS_MS, KNOWN_FIRMWARE, LOW_CHARGE_PERCENT, PodError, tankSummary } from './model.mjs'
export { timeRange } from './logger-db.mjs'

export function transportFor(config, dependencies = {}) {
  const mode = config.transport ?? (config.dbPath ? 'logger-db' : 'native')
  if (mode === 'native') return nativeTransport({ ...config, ...dependencies })
  if (mode === 'logger-db' && typeof config.dbPath === 'string' && isAbsolute(config.dbPath)) {
    return loggerTransport(config.dbPath)
  }
  throw new PodError('invalid_config', 'Select Native Pod or enter an absolute SQLite path for Segmented network.')
}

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

export function podState(transport, { now = Date.now, onEvent = () => {} } = {}) {
  let current = null
  let previous = null
  let reachable = null
  let lastStatus = 'unavailable'
  let pending
  let failure = null

  const read = () => ({
    observation: current,
    meta: freshness(current, now(), transport.source),
    reachable,
    failure,
    software: transport.software?.() ?? null,
  })

  const transition = () => {
    const next = read().meta.status
    if (next === 'stale' && lastStatus !== 'stale') onEvent('warn', 'stale_fault', { source: transport.source })
    if (next === 'fresh' && lastStatus === 'stale') onEvent('info', 'recovery', { source: transport.source })
    lastStatus = next
    return next
  }

  async function pollOnce() {
    const wasReachable = reachable
    transition()
    try {
      const latest = await transport.latest()
      if (latest && freshness(latest, now()).status === 'unavailable') {
        throw new PodError('api_drift', 'The observation clock is more than 15 seconds ahead.')
      }
      if (latest && (!current || latest.time >= current.time)) {
        if (current && latest.time > current.time) previous = current
        current = latest
      }
      reachable = true
      failure = null
      if (wasReachable === false && read().meta.status === 'fresh' && lastStatus === 'fresh') {
        onEvent('info', 'recovery', { source: transport.source })
      }
      onEvent('info', 'poll_success', { source: transport.source, status: transition(), sample: latest !== null })
    } catch (error) {
      reachable = false
      failure = safeError(error)
      if (failure.code === 'api_drift') onEvent('warn', 'api_drift', failure)
      onEvent('warn', 'poll_failure', { source: transport.source, ...failure, status: transition() })
    }
    return read()
  }

  return {
    read,
    refresh() {
      pending ??= pollOnce().finally(() => { pending = undefined })
      return pending
    },
    async trend() {
      const latest = current
      if (read().meta.status !== 'fresh' || !Number.isFinite(latest?.ThermalBattery.equivalentGallons)) return null
      let earlier = previous
      if (!earlier && transport.history) {
        try {
          const rows = await transport.history(new Date(latest.time - FRESHNESS_MS).toISOString(), latest.observedAt)
          earlier = rows.at(-1)
        } catch {
          return null
        }
      }
      const before = earlier?.ThermalBattery.equivalentGallons
      const after = latest.ThermalBattery.equivalentGallons
      if (!Number.isFinite(before) || latest.time - earlier.time > FRESHNESS_MS) return null
      return after > before ? 'rising' : after < before ? 'falling' : 'steady'
    },
    history: transport.history,
    settings: transport.settings,
  }
}

export function siriState({ observation, meta }, plannedGallons) {
  const summary = tankSummary(observation, meta, plannedGallons)
  return {
    ...meta,
    observed_at: meta.observedAt,
    age_seconds: meta.ageSeconds,
    tank_charge_pct: observation?.ThermalBattery.percent ?? null,
    tank_gal: observation?.ThermalBattery.equivalentGallons ?? null,
    thermostat_call: observation?.HeatCall.label ?? null,
    sanco2_w: observation?.HeatPump.watts ?? null,
    hot_water_gpm: observation?.WaterFlow.gallonsPerMinute ?? null,
    tank_temp_f: observation?.TankTemp.fahrenheit ?? null,
    hot_water_temp_f: observation?.HotWaterTemp.fahrenheit ?? null,
    sentence: summary.sentence,
  }
}
