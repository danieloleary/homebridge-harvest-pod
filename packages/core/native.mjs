import { isIP } from 'node:net'
import { firmwareVersion, mapNative, podAuth, PodError } from './model.mjs'

const REQUEST_TIMEOUT_MS = 8_000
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

export function nativeTransport({
  host, podAppPassword, podUsername, request = fetch, onEvent = () => {}, now = Date.now,
}) {
  const origin = podOrigin(host)
  let lastFirmware
  let lastSoftware = null
  const metadata = { properties: null, profile: null, software: null }

  let session
  const password = typeof podAppPassword === 'string' && podAppPassword ? podAppPassword : null
  const authError = code => new PodError(code, podAuth[code].message)

  // The deadline includes the body. Only fixed operations and safe diagnostics
  // cross this boundary, even if a server echoes credentials in an error.
  async function send(route, beforeRead, options, consume) {
    if (beforeRead) await beforeRead()
    const deadline = performance.now() + REQUEST_TIMEOUT_MS
    const signal = AbortSignal.timeout(REQUEST_TIMEOUT_MS)
    // Fetch can lose its abort listener while the body is still arriving.
    const timeout = Promise.withResolvers()
    const abort = () => timeout.reject(signal.reason)
    signal.addEventListener('abort', abort, { once: true })
    try {
      const response = request(new URL(route, origin), {
        credentials: 'omit', redirect: 'error', ...options, signal,
      })
      const result = await Promise.race([Promise.resolve(response).then(consume), timeout.promise])
      // A completed body can also beat a delayed timer callback.
      if (signal.aborted || performance.now() >= deadline) {
        throw new PodError('network_error', 'Pod request timed out.')
      }
      return result
    } catch (error) {
      if (error instanceof PodError) throw error
      if (signal.aborted || error.name === 'TimeoutError') {
        throw new PodError('network_error', 'Pod request timed out.')
      }
      const code = error.cause?.code ?? error.code
      const cause = typeof code === 'string' && /^[A-Z][A-Z_0-9]{1,35}$/.test(code)
        && !password?.includes(code) && !session?.includes(code) ? ` (${code})` : ''
      throw new PodError('network_error', `Pod request failed${cause}.`)
    } finally {
      signal.removeEventListener('abort', abort)
    }
  }

  // Provisional form contract. Keep the exchange here until an attended
  // firmware check confirms the fields and session format. Never follow a redirect.
  async function login(beforeRead) {
    const username = podUsername || new URL(origin).hostname.replace(/\.(?:local|home\.arpa)\.?$/i, '')
    const body = new URLSearchParams({ username, password })
    session = await send('/login', beforeRead, { method: 'POST', body, redirect: 'manual' }, async response => {
      await response.body?.cancel()
      if ([401, 403].includes(response.status)) throw authError('pod_login_refused')
      if (!response.ok && ![302, 303].includes(response.status)) {
        throw new PodError('api_drift', `Pod login returned HTTP ${response.status}.`)
      }
      const cookies = response.headers.getSetCookie().map(value => value.split(';', 1)[0])
      if (!cookies.length || cookies.some(value => !/^[\w.-]+=[!-~]+$/.test(value))) {
        throw new PodError('api_drift', 'Pod login returned no usable session.')
      }
      return cookies.join('; ')
    })
    onEvent('info', 'pod_login', { source: 'native' })
  }

  async function read(route, beforeRead) {
    if (!knownReadRoutes.has(route)) throw new PodError('invalid_route', 'Unsupported read operation.')
    const operation = route.split('?')[0]
    if (password && !session) await login(beforeRead)
    const get = () => send(route, beforeRead, {
      method: 'GET', headers: { Accept: 'application/json', ...(session && { Cookie: session }) },
    }, async response => {
      if (response.ok) return { data: await jsonBody(response, operation) }
      await response.body?.cancel()
      if (response.status === 401 && (password || response.headers.get('X-Harvest-Login') === 'required')) {
        return { denied: true }
      }
      throw new PodError('api_drift', `${operation} returned HTTP ${response.status}.`)
    })
    let result = await get()
    if (result.denied) {
      if (!password) throw authError('pod_login_required')
      session = undefined
      await login(beforeRead)
      result = await get()
      if (result.denied) {
        session = undefined
        throw authError('pod_login_refused')
      }
    }
    return result.data
  }

  // Each endpoint owns its receipt clock. A failed attempt retains the last
  // successful timestamp for diagnostics and withdraws that endpoint's fields.
  async function readMetadata(beforeRead, key, route, decode) {
    try {
      const value = decode(await read(route, beforeRead))
      if (value === null) throw new PodError('api_drift', route + ' returned no usable metadata.')
      const readAt = new Date(now()).toISOString()
      if (metadata[key]?.failure) onEvent('info', 'metadata_recovery', { endpoint: key })
      metadata[key] = { checkedAt: readAt, observedAt: readAt, failure: null }
      return value
    } catch (error) {
      if (!(error instanceof PodError) || ['busy', 'storage_unavailable'].includes(error.code) || Object.hasOwn(podAuth, error.code)) throw error
      const failure = { code: error.code, message: error.message }
      metadata[key] = {
        checkedAt: new Date(now()).toISOString(),
        observedAt: metadata[key]?.observedAt ?? null,
        failure,
      }
      onEvent('warn', 'metadata_failure', { endpoint: key, ...failure })
      return null
    }
  }

  return {
    source: 'native',
    async latest(beforeRead) {
      // Read serially to keep only one request from this poll on the Pod at
      // a time. The snapshot supplies the observation clock for the whole read.
      lastSoftware = null
      const snapshot = await read('/api/installer-data', beforeRead)
      const properties = await readMetadata(beforeRead, 'properties', '/api/properties', (result) => record(result?.data))
      const firmware = await readMetadata(beforeRead, 'profile', '/get-system-profile', (result) => firmwareVersion(result?.version))
      if (firmware && lastFirmware && firmware !== lastFirmware) {
        onEvent('warn', 'api_drift', { message: 'Firmware changed.', previous: lastFirmware, current: firmware })
      }
      lastFirmware = firmware ?? lastFirmware
      lastSoftware = await readMetadata(beforeRead, 'software', '/get-software-status', softwareStatus)
      return mapNative(snapshot?.data, properties, firmware)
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
      if (typeof value === 'string' && password && (value.includes(password) || session?.includes(value))) {
        return { ratePlan: null, intervals: null, reserve: null }
      }
      const ratePlan = typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9 ()_.-]{0,49}$/.test(value) ? value : null
      return { ratePlan, intervals: null, reserve: null }
    },
    software() { return lastSoftware },
    metadata() { return { ...metadata } },
  }
}
