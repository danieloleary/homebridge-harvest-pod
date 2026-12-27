import { HomebridgePluginUiServer, RequestError } from '@homebridge/plugin-ui-utils'
import { randomBytes } from 'node:crypto'
import { DEAD_MS, FRESHNESS_MS } from '../../core/model.mjs'
import { designTokens, instruments } from '../../core/presentation.mjs'
import { openHouseholdKeys } from '../household-keys.mjs'
import { dashboard, previewHandler, setupView } from './reads.mjs'
import { pairingView } from './pairing.mjs'

class HarvestSettings extends HomebridgePluginUiServer {
  constructor() {
    super()
    this.onRequest('/presentation', async () => ({ tokens: designTokens, instruments, freshnessMs: FRESHNESS_MS, expiryMs: DEAD_MS }))
    this.onRequest('/pairing', () => pairingView(this.homebridgeStoragePath, this.homebridgeConfigPath))
    this.onRequest('/new-key', async () => randomBytes(24).toString('hex'))
    this.onRequest('/household-keys', () => this.withHouseholdKeys((keys) => keys.list()))
    this.onRequest('/new-household-key', ({ label }) => this.withHouseholdKeys((keys) => keys.generate(label)))
    this.onRequest('/revoke-household-key', ({ id }) => this.withHouseholdKeys((keys) => keys.revoke(id)))
    this.onRequest('/preview', previewHandler(Date.now, this.homebridgeStoragePath))
    this.onRequest('/setup', (draft) => setupView(this.homebridgeConfigPath, draft).catch(() => null))
    this.onRequest('/dashboard', (config) => dashboard(config))
    this.ready()
  }

  async withHouseholdKeys(operation) {
    let keys
    try {
      keys = openHouseholdKeys(this.homebridgeStoragePath)
      return operation(keys)
    } catch (error) {
      if (error instanceof RangeError) throw new RequestError(error.message, { status: 400 })
      throw new RequestError('Household keys are unavailable.', { status: 503 })
    } finally {
      keys?.close()
    }
  }
}

new HarvestSettings()
