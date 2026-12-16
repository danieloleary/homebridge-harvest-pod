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
      clearInterval(this.pollTimer)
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
    const state = podState(transport, { ...config, onEvent: this.logEvent })
    const refreshHomeKit = configureAccessories({
      api: this.api, cache: this.cache, state, plugin, platform, onEvent: this.logEvent,
    })
    if (config.listenerEnabled) {
      if (localEndpoint(config)) this.server = localHttpServer(state, config, this.logEvent)
      else this.logEvent('warn', 'local_server_setup_required', { message: 'Set a local listener address, port and owner access key.' })
    }
    const configuredInterval = config.pollIntervalSeconds
    const interval = Number.isInteger(configuredInterval) && configuredInterval >= 5 && configuredInterval <= 3600
      ? configuredInterval : 60
    const poll = async () => {
      await state.refresh()
      refreshHomeKit()
    }
    refreshHomeKit()
    void poll()
    this.pollTimer = setInterval(poll, interval * 1000)
  }
}
