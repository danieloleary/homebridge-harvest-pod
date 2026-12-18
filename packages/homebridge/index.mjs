import { podState, safeError, transportFor } from '../core/index.mjs'
import { configureAccessories } from './accessories.mjs'
import { localEndpoint, localHttpServer } from './http.mjs'
import { startPolling } from './polling.mjs'

export { startPolling } from './polling.mjs'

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
    const mode = config.transport ?? (config.dbPath ? 'logger-db' : 'native')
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
    const refreshHomeKit = configureAccessories({
      api: this.api, cache: this.cache, state, plugin, platform, onEvent: this.logEvent,
    })
    if (config.listenerEnabled === true) {
      if (localEndpoint(config)) {
        this.server = localHttpServer(state, config, this.logEvent, { storagePath: this.api.user.storagePath() })
      }
      else this.logEvent('warn', 'local_server_setup_required', { message: 'Set a local listener address, port and owner access key.' })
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
    refreshHomeKit()
    this.stopPolling = startPolling(state, refreshHomeKit, config.pollIntervalSeconds)
  }
}
