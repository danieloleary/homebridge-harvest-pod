import { readFile } from 'node:fs/promises'
import { networkInterfaces } from 'node:os'
import { podState, safeError, siriState, transportFor, transportMode } from '../../core/index.mjs'
import { localEndpoint } from '../http.mjs'
import { pollingPreview } from '../polling.mjs'

// A preview runs in the settings process, outside the bridge poller.
// One cooldown covers all names and addresses, including failed attempts.
export function previewHandler(now = Date.now, storagePath) {
  let next = 0
  return async (config) => {
    try {
      const mode = transportMode(config)
      const passwordOverride = mode === 'native' && Boolean(process.env.HARVEST_POD_APP_PASSWORD)
      const transport = transportFor(config, { now, storagePath, retainSnapshot: mode === 'logger-db' && Boolean(storagePath) })
      try {
        if (transport.source === 'native') {
          if (now() < next) return { failure: { code: 'busy', message: 'Wait five minutes between Pod checks.' } }
          next = now() + 300_000
        }
        const { plannedGallons, reserveGallons, galPerShower, galPerBath } = config
        const startedAt = now()
        const reading = await podState(transport, { now, plannedGallons, reserveGallons, galPerShower, galPerBath }).refresh()
        const polling = pollingPreview(reading.meta, config.pollIntervalSeconds, startedAt, now())
        return { ...reading, siri: siriState(reading), polling, passwordOverride }
      } finally {
        await transport.close?.()
      }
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

// The editor can hand back staged fields before Homebridge saves them.
// Compare with disk and only contact the listener selected by the saved block.
export async function setupView(path, draft, read = dashboard) {
  const { platforms } = JSON.parse(await readFile(path, 'utf8'))
  const saved = platforms?.find(item => ['HarvestPod', 'homebridge-harvest-pod.HarvestPod'].includes(item.platform))
  if (!saved) return { saved: false }
  const fields = ['host', 'podAppPassword', 'podUsername', 'dbPath', 'listenerAddress', 'listenerPort', 'agentToken', 'pairedDataPath',
    'plannedGallons', 'reserveGallons', 'galPerShower', 'galPerBath', 'pollIntervalSeconds']
  const matches = (saved.name ?? 'Harvest Pod') === (draft.name ?? 'Harvest Pod') &&
    fields.every(key => saved[key] === draft[key]) && transportMode(saved) === transportMode(draft) &&
    Boolean(saved.listenerEnabled) === Boolean(draft.listenerEnabled)
  const child = Boolean(saved._bridge?.username)
  const access = saved.listenerEnabled === true
  const reading = access ? await read(saved) : null
  const endpoint = reading && localEndpoint(saved)
  return {
    saved: matches, child, access, reading, source: transportMode(saved),
    ...(endpoint ? { appUrl: `http://${endpoint.host}:${endpoint.port}/` } : {}),
  }
}
