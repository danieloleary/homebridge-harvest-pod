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
      transport = transportFor(config, { onEvent: this.logEvent })
    } catch (error) {
      this.logEvent('warn', 'setup_required', safeError(error))
      return
    }
    // Wire all readers to this platform’s state before the first poll. The
    // optional HTTP listener hosts both REST and MCP, so enabling it adds no
    // second telemetry loop.
    const state = podState(transport, { ...config, onEvent: this.logEvent })
    const refreshHomeKit = configureAccessories({
      api: this.api, cache: this.cache, state, plugin, platform, onEvent: this.logEvent,
    })
    if (config.listenerEnabled) {
      if (localEndpoint(config)) this.server = localHttpServer(state, config, this.logEvent)
      else this.logEvent('warn', 'local_server_setup_required', { message: 'Set a local listener address, port and owner access key.' })
    }
    refreshHomeKit()
    this.stopPolling = startPolling(state, refreshHomeKit, config.pollIntervalSeconds)
  }
}

// Poll immediately, then leave five minutes of quiet by default. A configured
// interval can range from five seconds to an hour. Each failure doubles the
// wait up to an hour, and the first successful read restores the base delay.
export function startPolling(state, refreshHomeKit, seconds) {
  const base = Number.isInteger(seconds) && seconds >= 5 && seconds <= 3600 ? seconds : 300
  let delay = base
  let timer
  let stopped = false

  async function poll() {
    // A stale observation can still be a successful read. Only back off on failure.
    const { reachable } = await state.refresh()
    if (stopped) return
    delay = reachable ? base : Math.min(delay * 2, 3600)
    // Schedule after completion so slow reads never overlap.
    timer = setTimeout(poll, delay * 1000)
    refreshHomeKit()
  }

  void poll()
  return () => {
    // A read in flight during shutdown must not restart the timer.
    stopped = true
    clearTimeout(timer)
  }
}
