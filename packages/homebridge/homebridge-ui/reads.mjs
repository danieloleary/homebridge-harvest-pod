import { networkInterfaces } from 'node:os'
import { podState, safeError, siriState, transportFor } from '../../core/index.mjs'
import { localEndpoint } from '../http.mjs'

// A preview runs in the settings process, outside the bridge poller.
// One cooldown covers all names and addresses, including failed attempts.
export function previewHandler(now = Date.now, storagePath) {
  let next = 0
  return async (config) => {
    try {
      const transport = transportFor(config, { storagePath })
      if (transport.source === 'native') {
        if (now() < next) return { failure: { code: 'busy', message: 'Wait five minutes between Pod checks.' } }
        next = now() + 300_000
      }
      const { plannedGallons, reserveGallons, galPerShower } = config
      const reading = await podState(transport, { plannedGallons, reserveGallons, galPerShower }).refresh()
      return { ...reading, siri: siriState(reading) }
    } catch (error) {
      return { failure: safeError(error) }
    }
  }
}

export async function dashboard(config, request = fetch) {
  try {
    const endpoint = localEndpoint(config)
    if (!endpoint || config.listenerEnabled !== true) return null
    // Only this machine can host the child bridge. Never forward its key
    // to another machine just because the address is private.
    const { host, port } = endpoint
    if (!host.startsWith('127.') && !Object.values(networkInterfaces()).flat().some((nic) => nic.address === host)) return null
    const response = await request(`http://${host}:${port}/state.json`, {
      headers: { Authorization: `Bearer ${config.agentToken}` },
      redirect: 'error',
      signal: AbortSignal.timeout(3500),
    })
    if (!response.ok) return null
    const chunks = []
    let size = 0
    for await (const chunk of response.body) {
      size += chunk.length
      if (size > 512 * 1024) return null
      chunks.push(chunk)
    }
    return JSON.parse(Buffer.concat(chunks).toString('utf8'))
  } catch {
    return null
  }
}
