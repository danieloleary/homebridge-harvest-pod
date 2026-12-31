import { authFix } from '../core/model.mjs'
import { podState, safeError, transportFor, transportMode } from '../core/index.mjs'
import { configureAccessories } from './accessories.mjs'
import { localEndpoint, localHttpServer } from './http.mjs'
import { startPolling } from './polling.mjs'

export { startPolling } from './polling.mjs'

const plugin = 'homebridge-harvest-pod'
const platform = 'HarvestPod'

const messages = {
  pod_login: 'The Pod accepted the app login.',
  startup: 'Starting Harvest Pod.',
  poll_success: 'Finished checking for a tank reading.',
  stale_fault: 'The tank reading is stale. Apple Home readings are unavailable until a fresh observation arrives.',
  recovery: 'Fresh tank readings have returned.',
  metadata_recovery: 'Pod details are available again.',
  source_clock_reset: 'The Pod observation clock moved backward. Waiting for a newer observation.',
  history_read_failed: 'Local Pod history could not be read.',
  snapshot_cleanup_failed: 'Could not clean up the temporary logger copy.',
  local_server_started: 'Harv and local agents are ready.',
  remote_pilot_denied: 'The remote pilot request was denied.',
}

function ownerAction(event, fields) {
  if (event === 'poll_failure' || event === 'metadata_failure') {
    const fix = authFix(fields.code, fields.source)
    if (fix) return fix
    if (/HTTP (401|403)\./.test(fields.message ?? '')) return 'The Pod refused the read. Check access on the Pod network.'
    if (fields.code === 'network_error') return 'Check that Homebridge can reach the Pod.'
    if (fields.code?.startsWith('logger_') || fields.code === 'sqlite_error') return 'Check the logger database path and permissions in settings.'
    if (fields.code === 'api_drift') return 'Check the Pod connection and software version.'
    if (fields.code === 'source_clock_reset') return 'Check the clock on the Pod or logger and wait for a newer reading.'
  }
  if (event === 'local_server_error') return 'Check the Homebridge network address and app port in settings.'
  if (event === 'setup_required') return 'Open Harvest Pod settings and enter your connection details.'
}

// Homebridge's debug switch exposes the structured lifecycle and poll trace.
// Normal output is reserved for faults, with a reminder after one hour.
function homebridgeLogger(log) {
  const warnings = new Map()
  const keyFor = (event, fields) => [event, fields.endpoint ?? '', fields.accessory ?? ''].join(':')
  const clear = event => {
    for (const key of warnings.keys()) if (key.startsWith(event + ':')) warnings.delete(key)
  }
  return (level, event, fields = {}) => {
    if (event === 'poll_success') {
      clear('poll_failure')
      if (fields.status === 'fresh') {
        clear('stale_fault')
        clear('reading_unavailable')
      }
      if (fields.status === 'unavailable') {
        write('warn', 'reading_unavailable', { source: fields.source,
          message: 'No current tank reading. Check the Pod or logger connection in settings.' })
      }
    }
    if (event === 'metadata_recovery') warnings.delete(keyFor('metadata_failure', fields))
    // The poll failure already carries the drift code and safe error text.
    if ((event === 'api_drift' && fields.scope === 'poll') || event === 'source_clock_reset') level = 'debug'
    const { observedAt, previousObservedAt, ...safeFields } = fields
    write(level === 'info' ? 'debug' : level, event, safeFields)
  }

  function write(level, event, fields) {
    const action = ownerAction(event, fields)
    const entry = { level, event, ...fields,
      message: fields.message ?? messages[event] ?? 'Harvest Pod needs attention.',
      ...(action ? { action } : {}),
    }
    if (level === 'warn' || level === 'error') {
      const key = keyFor(event, fields)
      const fingerprint = JSON.stringify(entry)
      const previous = warnings.get(key)
      const now = Date.now()
      if (previous?.fingerprint === fingerprint && now - previous.time < 3600_000) {
        log.debug?.(JSON.stringify({ ...entry, level: 'debug' }))
        return
      }
      warnings.set(key, { fingerprint, time: now })
    }
    log[level]?.(JSON.stringify(entry))
  }
}

export default function register(api) {
  api.registerPlatform(plugin, platform, HarvestPodPlatform)
  if (api.isHapEnabled?.() === false) api.registerPlatform(plugin, 'HarvestPodMatter', HarvestPodPlatform)
}

export class HarvestPodPlatform {
  constructor(log, config, api) {
    this.api = api
    this.config = config ?? {}
    this.cache = new Map()
    this.logEvent = homebridgeLogger(log)
    api.on('didFinishLaunching', () => this.start())
    api.on('shutdown', () => {
      this.stopPolling?.()
      this.remotePilot?.stop()
      this.server?.close()
      this.storageShutdown = this.transport?.close?.().catch((error) => this.logEvent('warn', 'storage_shutdown_failed', safeError(error)))
    })
  }

  configureAccessory(accessory) {
    this.cache.set(accessory.UUID, accessory)
  }

  start(pilot, connectPilot) {
    const config = this.config
    const mode = transportMode(config)
    const source = ['native', 'logger-db'].includes(mode) ? mode : 'unknown'
    this.logEvent('info', 'startup', { source })
    let transport
    try {
      transport = transportFor(config, {
        onEvent: this.logEvent, retainSnapshot: true, storagePath: this.api.user?.storagePath(),
      })
    } catch (error) {
      this.logEvent('warn', 'setup_required', safeError(error))
      return
    }
    this.transport = transport
    void transport.recover?.().catch((error) => this.logEvent('warn', 'snapshot_cleanup_failed', safeError(error)))
    // Wire all readers to this platform's state before the first poll. The
    // optional HTTP listener serves both REST and MCP from that state.
    const state = podState(transport, {
      onEvent: this.logEvent, plannedGallons: config.plannedGallons,
      reserveGallons: config.reserveGallons, galPerShower: config.galPerShower, galPerBath: config.galPerBath,
    })
    const refreshHomeKit = this.api.isHapEnabled?.() === false ? () => {} : configureAccessories({
      api: this.api, cache: this.cache, state, plugin, platform, onEvent: this.logEvent,
      deliveryTemperatureSource: source === 'logger-db' ? config.deliveryTemperatureSource : undefined,
    })
    if (config.matter?.enabled === true) {
      this.matterReady = import('./matter.mjs').then(({ startMatter }) => startMatter({
        api: this.api, plugin, platform: config.platform === 'HarvestPodMatter' ? config.platform : platform,
        state, onEvent: this.logEvent, recordReadback: config.matter.recordReadback === true,
      })).then(refresh => {
        this.refreshMatter = refresh
        refresh()
      }).catch(() => this.logEvent('error', 'matter_start_failed', {
        message: 'Check the child bridge Matter settings and installed Homebridge version.',
      }))
    }
    if (config.listenerEnabled === true) {
      if (localEndpoint(config)) {
        this.server = localHttpServer(state, config, this.logEvent, { storagePath: this.api.user.storagePath() })
      }
      else this.logEvent('warn', 'local_server_setup_required', { message: 'Enable Harv with a valid Homebridge network address, app port and owner access key.' })
    }
    // Only a programmatic synthetic harness can opt in. Normal Homebridge
    // launches call start() with no pilot binding or credentials.
    if (pilot) {
      try {
        if (source !== 'native' || !/^127\.0\.0\.1:\d+$/.test(config.host)) throw Error('pilot_setup_denied')
        this.remotePilot = connectPilot(state, { ...pilot, onEvent: this.logEvent })
        void this.remotePilot.start()
      } catch {
        this.logEvent('warn', 'remote_pilot_denied', { reason: 'setup_denied' })
      }
    }
    const refresh = () => {
      refreshHomeKit()
      this.refreshMatter?.()
    }
    refresh()
    this.stopPolling = startPolling(state, refresh, config.pollIntervalSeconds)
  }
}
