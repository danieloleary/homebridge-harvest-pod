import { isIP } from 'node:net'
import { firmwareVersion, freshness, hasTelemetry, nativeDecoder, PodError } from './model.mjs'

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

function record(value) {
  return value && typeof value === 'object' && !Array.isArray(value) ? value : null
}

function softwareStatus(result) {
  const data = record(result?.data)
  if (!data) return null
  const rebootPending = typeof data.reboot_pending === 'boolean' ? data.reboot_pending : null
  const running = ['harvester', 'charging-evaluator', 'ht-physics'].map((component) => ({
    component,
    running: typeof data[component] === 'string' ? data[component] === 'Running' : null,
  }))
  return rebootPending !== null || running.some((item) => item.running !== null) ? { rebootPending, running } : null
}

export function nativeTransport({ host, request = fetch, onEvent = () => {}, now = Date.now }) {
  const origin = podOrigin(host)
  const decode = nativeDecoder()
  const failures = new Map()
  let confirmed
  let candidate
  let unsettled = false
  let lastTime = 0

  // Only advancing, usable source samples vote. A missing profile breaks
  // the streak but leaves an open incident and its baseline intact.
  function watch(sample) {
    if (!hasTelemetry(sample) || freshness(sample, now()).status !== 'fresh') return
    if (sample.time <= lastTime) return
    lastTime = sample.time
    for (const [endpoint, recovering] of failures) {
      if (metadata[endpoint]?.failure) continue
      if (!recovering) failures.set(endpoint, true)
      else {
        failures.delete(endpoint)
        onEvent('info', 'metadata_recovery', { endpoint })
      }
    }
    const version = sample.firmware
    if (!version) {
      candidate = undefined
      return
    }
    confirmed ??= version
    if (!unsettled && version !== confirmed) {
      unsettled = true
      onEvent('warn', 'api_drift', { message: 'Firmware differs from the last confirmed version.', previous: confirmed, current: version })
    }
    if (!unsettled) return
    if (candidate === version) {
      onEvent('info', 'firmware_stable', { message: version === confirmed ? 'Firmware returned to baseline.' : 'Firmware change confirmed.',
        previous: confirmed, current: version })
      confirmed = version
      candidate = undefined
      unsettled = false
    } else candidate = version
  }
  let lastSoftware = null
  const metadata = { properties: null, profile: null, software: null }

  // Keep each GET on the configured origin. A timeout ends the attempt and
  // leaves the next request to the scheduler's backoff.
  async function read(route, beforeRead) {
    if (!knownReadRoutes.has(route)) throw new PodError('invalid_route', 'Unsupported read operation.')
    if (beforeRead) await beforeRead()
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

  // Each endpoint owns its receipt clock. A failed attempt retains the last
  // successful timestamp for diagnostics and withdraws that endpoint's fields.
  async function readMetadata(beforeRead, key, route, decode) {
    try {
      const value = decode(await read(route, beforeRead))
      if (value === null) throw new PodError('api_drift', route + ' returned no usable metadata.')
      const readAt = new Date(now()).toISOString()
      metadata[key] = { checkedAt: readAt, observedAt: readAt, failure: null }
      return value
    } catch (error) {
      if (!(error instanceof PodError) || ['busy', 'storage_unavailable'].includes(error.code)) throw error
      const failure = { code: error.code, message: error.message }
      metadata[key] = {
        checkedAt: new Date(now()).toISOString(),
        observedAt: metadata[key]?.observedAt ?? null,
        failure,
      }
      if (!failures.has(key)) onEvent('warn', 'metadata_failure', { endpoint: key, ...failure })
      failures.set(key, false)
      return null
    }
  }

  return {
    source: 'native',
    async latest(beforeRead) {
      // Read serially to keep only one request from this poll on the Pod at
      // a time. The snapshot supplies the observation clock for the whole read.
      const snapshot = await read('/api/installer-data', beforeRead)
      const properties = await readMetadata(beforeRead, 'properties', '/api/properties', (result) => record(result?.data))
      const firmware = await readMetadata(beforeRead, 'profile', '/get-system-profile', (result) => firmwareVersion(result?.version))
      lastSoftware = await readMetadata(beforeRead, 'software', '/get-software-status', softwareStatus)
      const sample = decode(snapshot?.data, properties, firmware)
      watch(sample)
      return sample
    },
    // Only an explicit schedule query needs this extra GET. Forecasts use
    // their own stated tariff assumption.
    async settings(beforeRead) {
      let result
      try {
        result = await read('/charging-evaluator?api_path=/api/v1/settings/tou-rate', beforeRead)
      } catch (error) {
        if (error.code !== 'api_drift') throw error
        onEvent('warn', 'api_drift', { code: error.code, message: error.message })
      }
      const value = result?.value
      const ratePlan = typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9 ()_.-]{0,49}$/.test(value) ? value : null
      return { ratePlan, intervals: null, reserve: null }
    },
    software() { return lastSoftware },
    metadata() { return { ...metadata } },
  }
}
