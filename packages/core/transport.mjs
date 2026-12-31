import { isAbsolute } from 'node:path'
import { loggerTransport } from './logger-db.mjs'
import { PodError } from './model.mjs'
import { nativeTransport, podOrigin } from './native.mjs'
import { sharedNative } from './pod-spacing.mjs'
import { workerTransport } from './worker-transport.mjs'

export function transportFor(config, dependencies = {}) {
  if (!config || typeof config !== 'object' || Array.isArray(config)) {
    throw new PodError('invalid_config', 'Harvest Pod settings must be a configuration object.')
  }
  const mode = config.transport ?? (config.dbPath ? 'logger-db' : 'native')
  const { retainSnapshot, storagePath, onEvent } = dependencies
  if (mode === 'native') {
    const client = nativeTransport({
      host: config.host, podUsername: config.podUsername,
      podAppPassword: process.env.HARVEST_POD_APP_PASSWORD || config.podAppPassword, ...dependencies,
    })
    // Settings and the child bridge must share the Pod cooldown, even when
    // storage is unavailable. Isolated decoder fixtures can omit storage.
    const transport = retainSnapshot || Object.hasOwn(dependencies, 'storagePath')
      ? sharedNative(client, podOrigin(config.host), storagePath, dependencies.now ?? Date.now)
      : client
    if (!retainSnapshot) return transport
    return { ...transport, ...workerTransport(transport.source, config.host, storagePath, onEvent) }
  }
  if (mode === 'logger-db' && typeof config.dbPath === 'string' && isAbsolute(config.dbPath) && !config.dbPath.includes('\0')) {
    const { deliveryTemperatureSource } = config
    return retainSnapshot ? workerTransport('logger-db', config.dbPath, storagePath, onEvent, config.host, deliveryTemperatureSource)
      : loggerTransport(config.dbPath, { ...dependencies, deliveryTemperatureSource })
  }
  throw new PodError('invalid_config', 'Select Direct to Pod or enter the full logger database path for Segmented network.')
}
