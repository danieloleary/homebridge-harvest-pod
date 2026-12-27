import { createHash, timingSafeEqual } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { basename } from 'node:path'
import { isIPv4 } from 'node:net'
import { forecastHorizonSentence } from '../core/forecast.mjs'
import { siriState } from '../core/index.mjs'
import { calendarDate, DEAD_MS, FRESHNESS_MS } from '../core/model.mjs'
import { designTokens, instruments } from '../core/presentation.mjs'
import { mcpHandler } from '../mcp/index.mjs'
import { openHouseholdKeys } from './household-keys.mjs'
import { queryAccess } from './query-access.mjs'
import { glance, pwaAssets, tokenStyles } from './pwa.mjs'

const assets = {
  '/': ['index.html', 'text/html; charset=utf-8'],
  '/dashboard.js': ['dashboard.js', 'text/javascript; charset=utf-8'],
  '/dashboard.css': ['dashboard.css', 'text/css; charset=utf-8'],
  '/homebridge-harvest-pod.png': ['homebridge-harvest-pod.png', 'image/png'],
  ...pwaAssets,
}
const digest = (value) => createHash('sha256').update(value).digest()
const auditedPaths = new Map([
  ['/audit.json', 'audit'], ['/mcp', 'mcp'], ['/state.json', 'dashboard'], ['/state', 'dashboard'],
  ['/tank.json', 'tank'], ['/sentence', 'sentence'], ['/pwa/glance.json', 'glance'],
])

export function localEndpoint(config, allowEphemeral = false) {
  if (!config || typeof config !== 'object' || Array.isArray(config)) return null
  const host = config.listenerAddress ?? '127.0.0.1'
  const port = config.listenerPort ?? 8932
  const allowedHost = typeof host === 'string' && isIPv4(host) &&
    /^(?:127\.|10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.)/.test(host)
  const allowPort = Number.isInteger(port) && (allowEphemeral && port === 0 || port >= 1024 && port <= 65_535)
  if (!allowedHost || !allowPort || typeof config.agentToken !== 'string' ||
      !/^[A-Za-z\d_.~-]{32,256}$/.test(config.agentToken)) return null
  return { host, port }
}

function sendJson(response, status, body, headers) {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', ...headers })
  response.end(JSON.stringify(body))
}

export function localHttpServer(state, config, onEvent = () => {}, {
  storagePath, clock = () => performance.now(),
} = {}) {
  const { host, port } = localEndpoint(config, true) ?? {}
  if (!host) return null
  const key = digest(`Bearer ${config.agentToken}`)
  const access = queryAccess(clock)
  let household
  if (storagePath) {
    try {
      household = openHouseholdKeys(storagePath)
    } catch {
      onEvent('warn', 'household_keys_unavailable', { message: 'The household key store could not open.' })
    }
  }
  const files = new Map()
  const handleMcp = mcpHandler(state, { evidencePath: config.pairedDataPath, plannedGallons: config.plannedGallons })
  const read = () => state.read({ plannedGallons: config.plannedGallons })

  const server = createServer({ requestTimeout: 15000, headersTimeout: 10000 }, async (request, response) => {
    response.setHeader('Cache-Control', 'no-store')
    response.setHeader('X-Content-Type-Options', 'nosniff')
    response.setHeader('Referrer-Policy', 'no-referrer')
    // Check the listener address even for public assets to reject requests
    // from a rebound hostname. Non-browser clients may omit Origin.
    const authority = `${host}:${request.socket.localPort}`
    // Node can discard duplicate Host and Authorization fields in headers.
    const fields = request.headersDistinct
    const allowedHost = fields.host?.length === 1 && request.headers.host === authority
    const allowedOrigin = !fields.origin || (fields.origin.length === 1 && fields.origin[0] === `http://${authority}`)
    if (!allowedHost || !allowedOrigin) {
      sendJson(response, 403, { error: 'Local address required.' })
      return
    }
    const path = request.url
    if (fields.authorization?.length > 1 || fields['content-type']?.length > 1 || path.length > 256 || (request.method !== 'POST' &&
        (request.headers['transfer-encoding'] || Number(request.headers['content-length']) > 0))) {
      sendJson(response, 400, { error: 'Invalid request.' }, { Connection: 'close' })
      return
    }
    if (request.method === 'GET' && Object.hasOwn(assets, path)) {
      const [filename, contentType] = assets[path]
      try {
        // Only allowlisted package assets. Share reads across slow clients.
        if (!files.has(path)) files.set(path, readFile(new URL(`homebridge-ui/public/${filename}`, import.meta.url)))
        const file = await files.get(path)
        const body = filename === 'index.html'
          ? `<!doctype html><html lang="en"><meta charset="utf-8">${file}</html>` : file
        response.writeHead(200, { 'Content-Type': contentType,
          'Content-Security-Policy': "default-src 'self'; connect-src 'self'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'" })
        response.end(body)
      } catch {
        files.delete(path)
        sendJson(response, 500, { error: 'Dashboard asset unavailable.' })
      }
      return
    }
    if (path === '/pwa/tokens.css' && request.method === 'GET') {
      response.writeHead(200, { 'Content-Type': 'text/css; charset=utf-8' })
      response.end(tokenStyles)
      return
    }
    if (path === '/presentation' && request.method === 'GET') {
      sendJson(response, 200, { tokens: designTokens, instruments, freshnessMs: FRESHNESS_MS, expiryMs: DEAD_MS })
      return
    }
    try {
      // Household keys open only the two exact, read-only tank routes.
      const header = request.headers.authorization ?? ''
      const owner = timingSafeEqual(key, digest(header))
      const tank = request.method === 'GET' && path === '/tank.json'
      const pwa = request.method === 'GET' && path === '/pwa/glance.json'
      const keyId = !owner && (tank || pwa) ? household?.identify(header) ?? null : null
      const scope = owner && !pwa ? 'owner' : keyId ? 'household' : 'denied'
      const retry = access.retryAfter(scope, keyId)
      if (retry) {
        sendJson(response, 429, { error: 'Too many requests. Try again shortly.' },
          { 'Retry-After': retry, Connection: 'close' })
        return
      }

      // Record only known operations. Request paths, parameters, and headers
      // can carry private material, even when a request is denied.
      const operation = path.startsWith('/sentence?') ? 'sentence' : auditedPaths.get(path)
      const previous = operation === 'audit' && owner ? access.entries().slice() : undefined
      const recordTool = operation ? access.record(scope, keyId, operation, response) : undefined
      if (scope === 'denied') {
        sendJson(response, 401, { error: (tank || pwa) ? 'Tank access key required.' : 'Owner access key required.' },
          { 'WWW-Authenticate': 'Bearer realm="Harvest Pod"' })
        return
      }

      if (path === '/mcp') {
        await handleMcp(request, response, recordTool)
      } else if (request.method === 'GET' && (path === '/state.json' || path === '/state')) {
        const reading = read()
        // Homebridge removes _bridge before handing configuration to a
        // plugin. A persisted pairing alone cannot prove a child is running.
        const childBridge = basename(process.argv[1] ?? '') === 'childBridgeFork.js'
        sendJson(response, 200, { ...reading, childBridge, siri: siriState(reading) })
      } else if (pwa) {
        sendJson(response, 200, glance(read()))
      } else if (tank) {
        sendJson(response, 200, siriState(read()))
      } else if (request.method === 'GET' && path === '/audit.json') {
        sendJson(response, 200, { entries: previous })
      } else if (request.method === 'GET' && (path === '/sentence' || path.startsWith('/sentence?'))) {
        const query = new URLSearchParams(path.slice('/sentence'.length))
        const question = query.get('question') ?? 'tank_state'
        const date = query.get('date')
        if (query.size !== Number(query.has('question')) + Number(date !== null) ||
            (date !== null && (question !== 'will_it_last' || !calendarDate(date)))) {
          sendJson(response, 400, { error: 'Expected one question, with an optional Pacific date (YYYY-MM-DD) for will_it_last.' })
          return
        }
        const { answers, meta } = read()
        if (!Object.hasOwn(answers, question)) {
          sendJson(response, 400, { error: 'Unknown question.' })
          return
        }
        const horizon = date && forecastHorizonSentence(date, Date.now())
        sendJson(response, 200, { ...meta, question, sentence: horizon || answers[question].sentence })
      } else {
        sendJson(response, 404, { error: 'Unknown operation.' })
      }
    } catch {
      if (!response.headersSent) sendJson(response, 500, { error: 'Request could not be completed.' })
      else response.end()
    }
  })
  server.maxConnections = 32
  server.maxRequestsPerSocket = 64
  server.setTimeout(30000)
  if (household) server.once('close', () => household.close())
  server.on('error', (error) => {
    onEvent('warn', 'local_server_error', { code: error.code, message: 'The local MCP and app listener could not start.' })
  })
  server.listen({ host, port }, () => onEvent('info', 'local_server_started', { port: server.address().port }))
  return server
}
