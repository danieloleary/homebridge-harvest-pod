import { podState, safeError, transportFor } from '../core/index.mjs'
import { configureAccessories } from './accessories.mjs'
import { localEndpoint, localHttpServer } from './http.mjs'

const plugin = 'homebridge-harvest-pod'
const platform = 'HarvestPod'

export default function register(api) {
  api.registerPlatform(plugin, platform, HarvestPodPlatform)
}

export class HarvestPodPlatform {
  constructor(log, config, api) {
    this.api = api
    this.config = config ?? {}
    this.cache = new Map()
    this.logEvent = (level, event, fields = {}) => log[level](JSON.stringify({ level, event, ...fields }))
    api.on('didFinishLaunching', () => this.start())
    api.on('shutdown', () => {
      this.stopPolling?.()
      this.server?.close()
      this.transport?.close?.()
    })
  }

  configureAccessory(accessory) {
    this.cache.set(accessory.UUID, accessory)
  }

  start() {
    const config = this.config
    const mode = config.transport ?? (config.dbPath ? 'logger-db' : 'native')
    const source = ['native', 'logger-db'].includes(mode) ? mode : 'unknown'
    this.logEvent('info', 'startup', { source })
    let transport
    try {
      transport = transportFor(config, { onEvent: this.logEvent, retainSnapshot: true })
    } catch (error) {
      this.logEvent('warn', 'setup_required', safeError(error))
      return
    }
    this.transport = transport
    // Wire all readers to this platform's state before the first poll. The
    // optional HTTP listener serves both REST and MCP from that state.
    const state = podState(transport, {
      onEvent: this.logEvent, plannedGallons: config.plannedGallons,
      reserveGallons: config.reserveGallons, galPerShower: config.galPerShower, galPerBath: config.galPerBath,
    })
    const refreshHomeKit = configureAccessories({
      api: this.api, cache: this.cache, state, plugin, platform, onEvent: this.logEvent,
    })
    if (config.listenerEnabled === true) {
      if (localEndpoint(config)) {
        this.server = localHttpServer(state, config, this.logEvent, { storagePath: this.api.user.storagePath() })
      }
      else this.logEvent('warn', 'local_server_setup_required', { message: 'Set a local listener address, port and owner access key.' })
    }
    refreshHomeKit()
    this.stopPolling = startPolling(state, refreshHomeKit, config.pollIntervalSeconds, source)
  }
}

export function startPolling(state, refreshHomeKit, seconds, source) {
  // Native polls are at least five minutes apart. The local database can
  // support reads every five seconds without contacting the Pod.
  const minimum = source === 'logger-db' ? 5 : 300
  const base = Number.isInteger(seconds) && seconds >= minimum && seconds <= 3600 ? seconds : 300
  let delay = base
  let timer
  let expiryTimer
  let stopped = false

  function scheduleExpiry() {
    clearTimeout(expiryTimer)
    const remaining = state.expiryDelay?.()
    if (remaining == null) return
    expiryTimer = setTimeout(() => {
      state.checkFreshness()
      refreshHomeKit()
      // Recheck the source deadline if the local clock moved during the wait.
      scheduleExpiry()
    }, remaining)
  }

  async function poll() {
    // A stale observation can still describe the past. With no usable
    // observation, leave more time between attempts.
    const { meta } = await state.refresh()
    if (stopped) return
    delay = meta.status === 'unavailable' || meta.status === 'dead' ? Math.min(delay * 2, 3600) : base
    // Schedule after completion so slow reads never overlap.
    timer = setTimeout(poll, delay * 1000)
    scheduleExpiry()
    refreshHomeKit()
  }

  void poll()
  return () => {
    // A read in flight during shutdown must not restart the timer.
    stopped = true
    clearTimeout(timer)
    clearTimeout(expiryTimer)
  }
}
