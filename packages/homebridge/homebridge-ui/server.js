import { HomebridgePluginUiServer } from '@homebridge/plugin-ui-utils'
import { randomBytes } from 'node:crypto'
import { designTokens, instruments } from '../../core/presentation.mjs'
import { dashboard, previewHandler, setupView } from './reads.mjs'
import { pairingView } from './pairing.mjs'

class HarvestSettings extends HomebridgePluginUiServer {
  constructor() {
    super()
    this.onRequest('/presentation', async () => ({ tokens: designTokens, instruments }))
    this.onRequest('/pairing', () => pairingView(this.homebridgeStoragePath, this.homebridgeConfigPath))
    this.onRequest('/new-key', async () => randomBytes(24).toString('hex'))
    this.onRequest('/preview', previewHandler())
    this.onRequest('/setup', (draft) => setupView(this.homebridgeConfigPath, draft).catch(() => null))
    this.onRequest('/dashboard', (config) => dashboard(config))
    this.ready()
  }
}

new HarvestSettings()
