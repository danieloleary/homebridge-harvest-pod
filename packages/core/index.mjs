import { isAbsolute } from 'node:path'
import { currentDraw, ownerAnswers } from './answers.mjs'
import { ev2aWindow, recentHistory } from './forecast.mjs'
import { FRESHNESS_MS, freshness, hasTelemetry, PodError } from './model.mjs'
import { loggerTransport } from './logger-db.mjs'
import { nativeTransport } from './native.mjs'
import { workerTransport } from './worker-transport.mjs'

export { CLOCK_SKEW_MS, FRESHNESS_MS, KNOWN_FIRMWARE, LOW_CHARGE_PERCENT, PodError, tankSummary } from './model.mjs'
export { timeRange } from './logger-db.mjs'

export function transportFor(config, dependencies = {}) {
  if (!config || typeof config !== 'object' || Array.isArray(config)) {
    throw new PodError('invalid_config', 'Harvest Pod settings must be a configuration object.')
  }
  const mode = config.transport ?? (config.dbPath ? 'logger-db' : 'native')
  const { retainSnapshot, storagePath, onEvent } = dependencies
  if (mode === 'native') {
    const transport = nativeTransport({ host: config.host, ...dependencies })
    if (!retainSnapshot) return transport
    return { ...transport, ...workerTransport(transport.source, config.host, storagePath, onEvent) }
  }
  if (mode === 'logger-db' && typeof config.dbPath === 'string' && isAbsolute(config.dbPath) && !config.dbPath.includes('\0')) {
    return retainSnapshot ? workerTransport('logger-db', config.dbPath, storagePath, onEvent)
      : loggerTransport(config.dbPath, dependencies)
  }
  throw new PodError('invalid_config', 'Select Native Pod or enter an absolute SQLite path for Segmented network.')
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

// Each platform shares one observation and its derived answers. The poller
// calls refresh() to advance them. HomeKit, REST and MCP can call read() as
// often as needed without starting another telemetry request.
export function podState(transport, { now = Date.now, onEvent = () => {}, plannedGallons, reserveGallons, galPerShower } = {}) {
  let current = null
  let previous = null
  let draw = null
  let previousDraw = null
  let measuredTrend = null
  const emptyHistory = { evenings: [], charging: null }
  let historySummary = emptyHistory
  let answerSnapshot
  let reachable = null
  let covered = false
  let lastStatus = 'unavailable'
  let settings
  let pending
  let failure = null

  const getMeta = (time = now()) => {
    const meta = freshness(current, time, transport.source)
    // Keep the last timestamp for diagnostics when a poll withdraws coverage.
    return covered ? meta : { ...meta, status: 'unavailable' }
  }
  const read = ({ plannedGallons: demand = plannedGallons } = {}) => {
    const time = now()
    const meta = getMeta(time)
    const observation = meta.status === 'unavailable' ? null : current
    const window = ev2aWindow(time)
    const staleMinutes = meta.status === 'stale' ? Math.floor(meta.ageSeconds / 60) : null
    // A quiet source can cross the stale boundary or a tariff boundary between
    // polls. Reuse the wording only while its time and demand inputs still match.
    if (!answerSnapshot || answerSnapshot.status !== meta.status ||
        answerSnapshot.staleMinutes !== staleMinutes || answerSnapshot.demand !== demand ||
        answerSnapshot.windowStart !== window.start || answerSnapshot.windowOpen !== window.open) {
      answerSnapshot = {
        status: meta.status, staleMinutes, demand, windowStart: window.start, windowOpen: window.open,
        answers: ownerAnswers(observation, meta, draw, measuredTrend, {
          plannedGallons: demand, reserveGallons, galPerShower, window,
          ...(observation ? historySummary : emptyHistory),
        }),
      }
    }
    return {
      observation,
      meta,
      reachable,
      failure,
      software: observation ? transport.software?.() ?? null : null,
      answers: answerSnapshot.answers,
    }
  }

  const transition = (restored = false) => {
    const next = getMeta().status
    if (next === 'stale' && lastStatus !== 'stale') onEvent('warn', 'stale_fault', { source: transport.source })
    if (next === 'fresh' && (restored || lastStatus === 'stale')) {
      onEvent('info', 'recovery', { source: transport.source })
    }
    lastStatus = next
    return next
  }

  async function tankTrend(latest, earlier) {
    const after = latest.ThermalBattery.equivalentGallons
    if (!Number.isFinite(after)) return null
    if (!earlier && transport.history) {
      try {
        const rows = await transport.history(new Date(latest.time - FRESHNESS_MS).toISOString(), latest.observedAt)
        earlier = rows.at(-1)
      } catch {
        return null
      }
    }
    const before = earlier?.ThermalBattery.equivalentGallons
    if (!Number.isFinite(before) || latest.time - earlier.time > FRESHNESS_MS) return null
    return after > before ? 'rising' : after < before ? 'falling' : 'steady'
  }

  async function forecastHistory(latest, status, advanced) {
    if (status !== 'fresh' || !transport.history) return emptyHistory
    if (!advanced) return historySummary
    try {
      return await (transport.recent ? transport.recent(latest) : recentHistory(transport.history, latest))
    } catch {
      // A history failure should withhold the forecast without faulting the current tank reading.
      return emptyHistory
    }
  }

  async function pollOnce() {
    const restored = reachable !== null && !covered
    transition()
    try {
      const latest = await transport.latest()
      const status = freshness(latest, now()).status
      if (latest && status === 'unavailable') {
        throw new PodError('api_drift', 'The observation clock is more than 15 seconds ahead.')
      }
      if (latest && !hasTelemetry(latest)) {
        throw new PodError('api_drift', 'The observation has no usable telemetry.')
      }
      if (!latest) covered = false
      if (latest && (!current || latest.time >= current.time)) {
        // A correction at the same timestamp replaces the current sample. Compare
        // it with the previous distinct sample so a repeat cannot extend a shower
        // or turn a rising tank into a steady one.
        const advanced = latest.time !== current?.time
        if (status === 'fresh' && transport.record) {
          try {
            await transport.record(latest, now())
          } catch (error) {
            onEvent('warn', 'history_write_failed', safeError(error))
          }
        }
        const trend = status === 'fresh' ? await tankTrend(latest, advanced ? current : previous) : null
        const nextDraw = status !== 'fresh' ? null : transport.draw
          ? await transport.draw(latest).catch(() => currentDraw(latest))
          : currentDraw(latest, advanced ? draw : previousDraw, transport.flowBefore)
        const nextHistory = await forecastHistory(latest, status, advanced || !covered)
        // Publish the charge and history together so HTTP and MCP see the same forecast.
        if (advanced) {
          previous = current
          previousDraw = draw
        }
        current = latest
        draw = nextDraw
        measuredTrend = trend
        historySummary = nextHistory
        covered = true
        answerSnapshot = undefined
      }
      settings = undefined
      reachable = true
      failure = null
      onEvent('info', 'poll_success', { source: transport.source, status: transition(restored), sample: latest !== null })
    } catch (error) {
      covered = false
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
      // Concurrent refresh callers share even a slow read. Clear failures too
      // so the next scheduled poll can recover.
      pending ??= pollOnce().finally(() => { pending = undefined })
      return pending
    },
    history: transport.history,
    flow: transport.flow,
    runtime: transport.runtime,
    // Share even a failed request until the next successful poll.
    settings: transport.settings && (() => {
      if (!reachable) return { ratePlan: null, intervals: null, reserve: null }
      return settings ??= transport.settings()
    }),
  }
}

export function siriState({ observation, meta, answers }) {
  const tank = answers.tank_state
  const present = meta.status === 'fresh' ? observation : null
  return {
    ...meta,
    observed_at: meta.observedAt,
    age_seconds: meta.ageSeconds,
    tank_charge_pct: tank.percent ?? null,
    tank_gal: tank.equivalentGallons ?? null,
    thermostat_call: present?.HeatCall.label ?? null,
    sanco2_w: present?.HeatPump.watts ?? null,
    hot_water_gpm: answers.hot_water_running.hot_water_gpm,
    tank_temp_f: tank.tank_temp_f,
    hot_water_temp_f: tank.hot_water_temp_f,
    sentence: tank.sentence,
  }
}
