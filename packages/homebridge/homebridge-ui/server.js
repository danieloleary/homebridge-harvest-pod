import { HomebridgePluginUiServer } from '@homebridge/plugin-ui-utils'
import { randomBytes } from 'node:crypto'
import { podState, safeError, siriState, transportFor } from '../../core/index.mjs'
import { designTokens, instruments } from '../../core/presentation.mjs'
import { localEndpoint } from '../http.mjs'
import { pairingView } from './pairing.mjs'

class HarvestSettings extends HomebridgePluginUiServer {
  constructor() {
    super()
    this.onRequest('/presentation', async () => ({ tokens: designTokens, instruments }))
    this.onRequest('/pairing', () => pairingView(this.homebridgeStoragePath, this.homebridgeConfigPath))
    this.onRequest('/new-key', async () => randomBytes(24).toString('hex'))
    // A connection test can target unsaved settings, so give it a one-shot
    // read isolated from the child bridge. Routine dashboard updates below
    // use the bridge snapshot to avoid polling the Pod at UI refresh speed.
    this.onRequest('/preview', async (config) => {
      try {
        const state = podState(transportFor(config), config)
        const reading = await state.refresh()
        return { ...reading, siri: siriState(reading) }
      } catch (error) {
        return { failure: safeError(error) }
      }
    })
    this.onRequest('/dashboard', async (config) => {
      const endpoint = localEndpoint(config)
      if (!config.listenerEnabled || !endpoint) return null
      try {
        const response = await fetch(`http://${endpoint.host}:${endpoint.port}/state.json`, {
          headers: { Authorization: `Bearer ${config.agentToken}` },
          redirect: 'error',
          signal: AbortSignal.timeout(3500),
        })
        return response.ok ? await response.json() : null
      } catch {
        return null
      }
    })
    this.ready()
  }
}

new HarvestSettings()
