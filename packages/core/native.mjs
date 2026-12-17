import { isIP } from 'node:net'
import { firmwareVersion, mapNative, PodError } from './model.mjs'

const MAX_BODY_BYTES = 512 * 1024
const knownReadRoutes = new Set([
  '/api/installer-data', '/api/properties', '/get-system-profile', '/get-software-status',
  '/charging-evaluator?api_path=/api/v1/settings/tou-rate',
])

export function podOrigin(host) {
  try {
    const endpoint = new URL(host.includes('://') ? host : `http://${host}`)
    const name = endpoint.hostname
    const ipv4 = /^(?:127\.|10\.|192\.168\.|169\.254\.|172\.(?:1[6-9]|2\d|3[01])\.)/
    const ipv6 = /^\[(?:::1\]|f[cd][0-9a-f]{2}:|fe[89ab][0-9a-f]:)/i
    const localName = /^[a-z0-9][a-z0-9-]*(?:\.(?:local|home\.arpa))?\.?$/i
    const isLocal = isIP(name) === 4 ? ipv4.test(name) : ipv6.test(name) || localName.test(name)
    if (isLocal && ['http:', 'https:'].includes(endpoint.protocol)
      && endpoint.pathname === '/' && !endpoint.search && !endpoint.hash
      && !endpoint.username && !endpoint.password) return endpoint.origin
  } catch {
    // The error below omits the owner-provided address.
  }
  throw new PodError('invalid_config', 'Enter a local Pod address without a path or embedded credentials.')
}

async function jsonBody(response, operation) {
  const reader = response.body?.getReader()
  const chunks = []
  let size = 0
  if (reader) {
    try {
      for (;;) {
        const { value, done } = await reader.read()
        if (done) break
        size += value.byteLength
        if (size > MAX_BODY_BYTES) throw new PodError('api_drift', `${operation} response exceeded the size limit.`)
        chunks.push(value)
      }
    } finally {
      await reader.cancel().catch(() => {})
    }
  }
  if (!size) return null
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'))
  } catch {
    throw new PodError('api_drift', `${operation} returned invalid JSON.`)
  }
}

export function nativeTransport({ host, request = fetch, onEvent = () => {} }) {
  const origin = podOrigin(host)
  let lastFirmware
  let lastSoftware

  // Keep each GET on the configured origin. A timeout ends the attempt and
  // leaves the next request to the scheduler's backoff.
  async function read(route) {
    if (!knownReadRoutes.has(route)) throw new PodError('invalid_route', 'Unsupported read operation.')
    const operation = route.split('?')[0]
    const signal = AbortSignal.timeout(8_000)
    try {
      const response = await request(new URL(route, origin), {
        method: 'GET',
        credentials: 'omit',
        headers: { Accept: 'application/json' },
        signal,
        redirect: 'error',
      })
      if (!response.ok) {
        await response.body?.cancel()
        throw new PodError('api_drift', `${operation} returned HTTP ${response.status}.`)
      }
      // The same deadline covers the body, even when the headers arrive promptly.
      return await jsonBody(response, operation)
    } catch (error) {
      if (error instanceof PodError) throw error
      if (signal.aborted || error.name === 'TimeoutError') {
        throw new PodError('network_error', 'Pod request timed out.')
      }
      const code = error.cause?.code ?? error.code
      const cause = typeof code === 'string' && /^[A-Z][A-Z_0-9]{1,35}$/.test(code) ? ` (${code})` : ''
      throw new PodError('network_error', `Pod request failed${cause}.`)
    }
  }

  // A changed optional API can cost us a field without losing the sample.
  // Network failures still reach the poller so it can slow down.
  async function optional(route) {
    try {
      return await read(route)
    } catch (error) {
      if (error.code !== 'api_drift') throw error
      onEvent('warn', 'api_drift', { code: error.code, message: error.message })
      return null
    }
  }

  return {
    source: 'native',
    async latest() {
      // Read serially to keep only one request from this poll on the Pod at
      // a time. The snapshot supplies the observation clock for the whole read.
      const snapshot = await read('/api/installer-data')
      const properties = await optional('/api/properties')
      const profile = await optional('/get-system-profile')
      const firmware = firmwareVersion(profile?.version)
      if (firmware && lastFirmware && firmware !== lastFirmware) {
        onEvent('warn', 'api_drift', { message: 'Firmware changed.', previous: lastFirmware, current: firmware })
      }
      lastFirmware = firmware ?? lastFirmware
      const software = (await optional('/get-software-status'))?.data
      lastSoftware = software ? {
        rebootPending: typeof software.reboot_pending === 'boolean' ? software.reboot_pending : null,
        running: ['harvester', 'charging-evaluator', 'ht-physics'].map((component) => ({
          component,
          running: typeof software[component] === 'string' ? software[component] === 'Running' : null,
        })),
      } : null
      return mapNative(snapshot?.data, properties?.data, firmware)
    },
    // Only an explicit schedule query needs this extra GET. Forecasts use
    // their own stated tariff assumption.
    async settings() {
      const result = await optional('/charging-evaluator?api_path=/api/v1/settings/tou-rate')
      const value = result?.value
      const ratePlan = typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9 ()_.-]{0,49}$/.test(value) ? value : null
      return { ratePlan, intervals: null, reserve: null }
    },
    software() { return lastSoftware },
  }
}
