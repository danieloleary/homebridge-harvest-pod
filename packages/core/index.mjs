import { isAbsolute } from 'node:path'
import { isDeepStrictEqual } from 'node:util'
import { currentDraw, ownerAnswers } from './answers.mjs'
import { ev2aWindow, recentHistory } from './forecast.mjs'
import { FRESHNESS_MS, freshness, hasTelemetry, PodError } from './model.mjs'
import { loggerTransport } from './logger-db.mjs'
import { sharedNative } from './pod-spacing.mjs'
import { nativeTransport, podOrigin } from './native.mjs'
import { workerTransport } from './worker-transport.mjs'

export { CLOCK_SKEW_MS, DEAD_MS, FRESHNESS_MS, KNOWN_FIRMWARE, LOW_CHARGE_PERCENT, PodError, tankSummary } from './model.mjs'
export { timeRange } from './logger-db.mjs'

// A saved SQLite path still selects the logger for legacy settings without a
// transport field. Preview and bridge must agree so an upgrade keeps its source.
export function transportMode(config) {
  return config?.transport ?? (config?.dbPath ? 'logger-db' : 'native')
}

export function transportFor(config, dependencies = {}) {
  if (!config || typeof config !== 'object' || Array.isArray(config)) {
    throw new PodError('invalid_config', 'Harvest Pod settings must be a configuration object.')
  }
  const mode = transportMode(config)
  const { retainSnapshot, storagePath, onEvent } = dependencies
  if (mode === 'native') {
    const client = nativeTransport({
      host: config.host, podUsername: config.podUsername,
      podAppPassword: process.env.HARVEST_POD_APP_PASSWORD || config.podAppPassword, ...dependencies,
    })
    // Both Homebridge entry points provide storage, even when unavailable.
    // Standalone decoder fixtures can still exercise an isolated transport.
    const transport = retainSnapshot || Object.hasOwn(dependencies, 'storagePath')
      ? sharedNative(client, podOrigin(config.host), storagePath, dependencies.now ?? Date.now)
      : client
    if (!retainSnapshot) return transport
    return { ...transport, ...workerTransport(transport.source, config.host, storagePath, onEvent) }
  }
  if (mode === 'logger-db' && typeof config.dbPath === 'string' && isAbsolute(config.dbPath) && !config.dbPath.includes('\0')) {
    return retainSnapshot ? workerTransport('logger-db', config.dbPath, storagePath, onEvent, config.host)
      : loggerTransport(config.dbPath, dependencies)
  }
  throw new PodError('invalid_config', 'Select Direct to Pod or enter the full logger database path for Segmented network.')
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
export function podState(transport, { now = Date.now, onEvent = () => {}, plannedGallons, reserveGallons, galPerShower, galPerBath } = {}) {
  // Keep counts only. Reopening a dashboard or repeating a timestamp must
  // never increase the weight of an observation in the recent sample.
  let recentQuality = []
  let firstFreshAt = null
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
  let readSettings
  let software = null
  let metadata = null
  let pending
  let failure = null
  let resetCandidate = null
  let rejectedFutureTime = null
  let historyFloor = -Infinity

  const getMeta = (time = now()) => {
    const meta = freshness(current, time, transport.source)
    // Keep the last timestamp for diagnostics when a poll withdraws coverage.
    if (covered) return meta
    const { thermalNotice, estimatesPaused, ...unavailable } = meta
    return { ...unavailable, status: 'unavailable' }
  }
  const read = ({ plannedGallons: demand = plannedGallons, temperatureUnit = 'F' } = {}) => {
    const time = now()
    const meta = getMeta(time)
    const observation = meta.status === 'fresh' || meta.status === 'stale' ? current : null
    const window = ev2aWindow(time)
    const ageMinutes = Math.floor(meta.ageSeconds / 60)
    // Age can change reserve confidence, expiry wording, or the tariff window
    // between polls. Reuse answers while time, demand and temperature units match.
    if (!answerSnapshot || answerSnapshot.status !== meta.status ||
        answerSnapshot.temperatureUnit !== temperatureUnit ||
        answerSnapshot.ageMinutes !== ageMinutes || answerSnapshot.demand !== demand || answerSnapshot.failure !== failure ||
        answerSnapshot.windowStart !== window.start || answerSnapshot.windowOpen !== window.open) {
      answerSnapshot = {
        status: meta.status, ageMinutes, demand, temperatureUnit, failure, windowStart: window.start, windowOpen: window.open,
        answers: ownerAnswers(observation, meta, draw, measuredTrend, {
          plannedGallons: demand, temperatureUnit, reserveGallons, galPerShower, galPerBath, window,
          ...(observation ? historySummary : emptyHistory),
        }, failure),
      }
    }
    return {
      observation,
      meta,
      reachable,
      firstFreshAt,
      recentQuality,
      failure,
      software,
      metadata,
      latestRun: observation ? historySummary.latestRun : undefined,
      learnedSchedule: meta.status === 'fresh' ? historySummary.learnedSchedule ?? null : null,
      answers: answerSnapshot.answers,
    }
  }

  const transition = (restored = false) => {
    const { status: next, ageSeconds } = getMeta()
    if ((next === 'stale' || next === 'dead') && lastStatus !== 'stale' && lastStatus !== 'dead') {
      onEvent('warn', 'stale_fault', { source: transport.source, status: next, ageSeconds })
    }
    if (next === 'fresh' && (restored || lastStatus === 'stale' || lastStatus === 'dead')) {
      onEvent('info', 'recovery', { source: transport.source })
    }
    lastStatus = next
    return next
  }

  const analysisHistory = transport.history && ((from, to) => {
    if (historyFloor >= Date.parse(to)) return []
    const start = historyFloor > Date.parse(from) ? new Date(historyFloor).toISOString() : from
    return transport.history(start, to)
  })

  async function tankTrend(latest, earlier) {
    const after = latest.ThermalBattery.equivalentGallons
    if (!Number.isFinite(after)) return null
    if (!earlier && analysisHistory) {
      try {
        const rows = await analysisHistory(new Date(latest.time - FRESHNESS_MS).toISOString(), latest.observedAt)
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
    if (status !== 'fresh' || !analysisHistory) return emptyHistory
    if (!advanced) return historySummary
    try {
      return await (transport.recent ? transport.recent(latest, historyFloor)
        : recentHistory(transport.history, latest, historyFloor))
    } catch {
      // A history failure should withhold the forecast without faulting the current tank reading.
      if (transport.source === 'native') {
        onEvent('warn', 'history_read_failed', { source: 'native', code: 'history_unavailable' })
        return { ...emptyHistory, historyUnavailable: true }
      }
      return emptyHistory
    }
  }

  async function pollOnce() {
    const restored = !covered && (reachable !== null || failure !== null)
    transition()
    let reached = false
    try {
      const latest = await transport.latest()
      reached = true
      const status = freshness(latest, now()).status
      if (latest && status === 'unavailable') {
        // A future row could later fall inside a timestamp-ordered history
        // window. Bound inferred history beyond it before trusting that window.
        historyFloor = Math.max(historyFloor, latest.time + 1)
        rejectedFutureTime = latest.time
        throw new PodError('api_drift', 'The observation clock is more than 15 seconds ahead.')
      }
      if (latest && latest.time === rejectedFutureTime) {
        throw new PodError('api_drift', 'Waiting for a new observation after the source clock stepped ahead.')
      }
      if (latest && !hasTelemetry(latest)) {
        throw new PodError('api_drift', 'The observation has no usable telemetry.')
      }
      if (!latest) covered = false
      if (latest) {
        rejectedFutureTime = null
        const recoveringClock = resetCandidate !== null
        if ((!recoveringClock && current && latest.time < current.time) ||
            (recoveringClock && latest.time <= resetCandidate)) {
          if (resetCandidate === null) {
            historyFloor = Math.max(historyFloor, current.time + 1)
            onEvent('warn', 'source_clock_reset', { source: transport.source,
              previousObservedAt: current.observedAt, observedAt: latest.observedAt })
          }
          resetCandidate = latest.time
          throw new PodError('source_clock_reset', 'The observation clock moved backward. Waiting for a newer reading.')
        }
        resetCandidate = null
        // A correction at the same timestamp replaces the current sample. Compare
        // it with the previous distinct sample so a repeat cannot extend a shower
        // or turn a rising tank into a steady one.
        const advanced = recoveringClock || latest.time !== current?.time
        const earlier = recoveringClock ? null : advanced ? current : previous
        const earlierDraw = recoveringClock ? null : advanced ? draw : previousDraw
        if (status === 'fresh' && transport.record) {
          try {
            await transport.record(latest, now())
          } catch (error) {
            onEvent('warn', 'history_write_failed', safeError(error))
          }
        }
        const trend = status === 'fresh' ? await tankTrend(latest, earlier) : null
        const nextDraw = status !== 'fresh' ? null : transport.draw
          ? await transport.draw(latest, earlierDraw, historyFloor).catch(() => currentDraw(latest, earlierDraw))
          : currentDraw(latest, earlierDraw, transport.flowBefore, historyFloor)
        // A correction can change the last charging interval without
        // advancing the clock. Recompute against the latest replacement.
        const corrected = !advanced && !isDeepStrictEqual(current, latest)
        const nextHistory = await forecastHistory(latest, status, advanced || !covered || corrected)
        // Publish the charge and history together so HTTP and MCP see the same forecast.
        if (advanced) {
          previous = earlier
          previousDraw = earlierDraw
        }
        current = latest
        draw = nextDraw
        measuredTrend = trend
        historySummary = nextHistory
        covered = true
        answerSnapshot = undefined
      }
      // The transport can change its metadata before the poll's history
      // reads finish. Only expose details from the published cycle.
      software = transport.software?.() ?? null
      metadata = transport.metadata?.() ?? null
      readSettings = transport.settingsForCycle?.() ?? transport.settings
      settings = undefined
      reachable = true
      failure = null
      onEvent('info', 'poll_success', { source: transport.source, status: transition(restored), sample: latest !== null })
    } catch (error) {
      covered = false
      software = null
      metadata = null
      failure = safeError(error)
      reachable = reached
      if (failure.code === 'api_drift') onEvent('warn', 'api_drift', { ...failure, scope: 'poll' })
      onEvent('warn', 'poll_failure', { source: transport.source, ...failure, status: transition() })
    }
    const reading = read()
    if (reading.observation) {
      const { observedAt, status } = reading.meta
      if (status === 'fresh') firstFreshAt ??= observedAt
      const answers = Object.values(reading.answers).filter(answer => Object.hasOwn(answer, 'availability'))
      const available = status === 'fresh' ? answers.filter(answer => answer.availability === 'available').length : 0
      recentQuality = [...recentQuality.filter(item => item.observedAt !== observedAt),
        { observedAt, status, available, total: answers.length }].slice(-5)
    }
    return { ...reading, firstFreshAt, recentQuality }
  }

  return {
    read,
    expiryDelay() {
      const time = now()
      return getMeta(time).status === 'fresh' ? current.time + FRESHNESS_MS + 1 - time : null
    },
    checkFreshness: transition,
    faultPolling(phase) {
      // Keep the last observation time for provenance and withdraw its values.
      covered = false
      reachable = null
      lastStatus = 'unavailable'
      // Unexpected callback errors may contain owner data in any field.
      failure = { code: 'poll_callback_failed', message: 'A telemetry callback failed.' }
      onEvent('error', 'poll_callback_failed', { source: transport.source, phase, ...failure })
    },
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
      if (!reachable || (transport.sharedCycle && getMeta().status !== 'fresh')) return { ratePlan: null, intervals: null, reserve: null }
      return settings ??= readSettings()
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
    heat_pump_status: answers.heat_pump_state.pump_status,
    heat_pump_sentence: answers.heat_pump_state.sentence,
    hot_water_gpm: answers.hot_water_running.hot_water_gpm,
    tank_temp_f: tank.tank_temp_f,
    hot_water_temp_f: tank.hot_water_temp_f,
    temperature_safety: tank.temperature_safety,
    sentence: tank.sentence,
  }
}
