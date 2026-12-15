import { isIP } from 'node:net'
import { firmwareVersion, mapNative, PodError } from './model.mjs'

const MAX_BODY_BYTES = 512 * 1024
const knownReadRoutes = new Set([
  '/api/installer-data', '/api/properties', '/get-system-profile', '/get-software-status',
  '/charging-evaluator?api_path=/api/v1/settings/tou-rate',
])
const authStatus = (status) => status === 401 || status === 403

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

function cookiePairs(headers) {
  return headers.getSetCookie().map((header) => header.split(';', 1)[0])
    .filter((pair) => /^[!#$%&'*+.^_`|~\w-]+=[^\x00-\x20\x22\x2c\x3b\x5c\x7f]+$/.test(pair))
}

export function nativeTransport({ host, labelPassword, request = fetch, onEvent = () => {} }) {
  const origin = podOrigin(host)
  if (typeof labelPassword !== 'string' || labelPassword.length === 0) {
    throw new PodError('invalid_config', 'Enter the password printed on the underside label.')
  }
  let cookie
  let pendingLogin
  let lastFirmware
  let lastSoftware

  async function send(route, options = {}) {
    const { headers, ...rest } = options
    try {
      return await request(new URL(route, origin), {
        ...rest,
        headers: { 'Mode-source': '5', Accept: 'application/json', ...headers },
        signal: AbortSignal.timeout(8_000),
        redirect: 'error',
      })
    } catch (error) {
      const code = error.cause?.code
      const cause = typeof code === 'string' && /^[A-Z][A-Z_0-9]{1,35}$/.test(code) ? ` (${code})` : ''
      throw new PodError('network_error', `Pod request ${error.name === 'TimeoutError' ? 'timed out' : 'failed'}${cause}.`)
    }
  }

  async function authenticate() {
    try {
      const response = await send('/api/installer-login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: labelPassword }),
      })
      const pairs = cookiePairs(response.headers)
      if (!response.ok) {
        await response.body?.cancel()
        throw new PodError(authStatus(response.status) ? 'auth_rejected' : 'auth_contract',
          `Label login returned HTTP ${response.status}.`)
      }
      const body = await jsonBody(response, 'Label login')
      if (body?.success === false || body?.data?.success === false || body?.error) {
        throw new PodError('auth_rejected', 'The Pod rejected the label login.')
      }
      if (!pairs.length) {
        throw new PodError('auth_contract', 'The label-login response did not supply a supported session cookie.')
      }
      cookie = pairs.join('; ')
      onEvent('info', 'auth_success', { source: 'native' })
      return cookie
    } catch (error) {
      onEvent('warn', 'auth_failure', { source: 'native', code: error.code, message: error.message })
      throw error
    }
  }

  async function session() {
    if (cookie) return cookie
    pendingLogin ??= authenticate().finally(() => { pendingLogin = undefined })
    return pendingLogin
  }

  async function read(route) {
    if (!knownReadRoutes.has(route)) throw new PodError('invalid_route', 'Unsupported read operation.')
    let activeCookie = await session()
    let response = await send(route, { headers: { Cookie: activeCookie } })
    if (authStatus(response.status)) {
      await response.body?.cancel()
      if (activeCookie === cookie) cookie = undefined
      activeCookie = await session()
      response = await send(route, { headers: { Cookie: activeCookie } })
    }
    if (!response.ok) {
      await response.body?.cancel()
      if (authStatus(response.status) && activeCookie === cookie) cookie = undefined
      throw new PodError(authStatus(response.status) ? 'auth_rejected' : 'api_drift',
        `${route.split('?')[0]} returned HTTP ${response.status}.`)
    }
    return jsonBody(response, route.split('?')[0])
  }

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
    async settings() {
      const result = await optional('/charging-evaluator?api_path=/api/v1/settings/tou-rate')
      const value = result?.value
      const ratePlan = typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9 ()_.-]{0,49}$/.test(value) ? value : null
      return { ratePlan, intervals: null, reserve: null }
    },
    software() { return lastSoftware },
  }
}
