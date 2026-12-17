import { createHash, timingSafeEqual } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { isIPv4 } from 'node:net'
import { siriState } from '../core/index.mjs'
import { designTokens, instruments } from '../core/presentation.mjs'
import { mcpHandler } from '../mcp/index.mjs'

const assets = {
  '/': ['index.html', 'text/html; charset=utf-8'],
  '/dashboard.js': ['dashboard.js', 'text/javascript; charset=utf-8'],
  '/dashboard.css': ['dashboard.css', 'text/css; charset=utf-8'],
  '/homebridge-harvest-pod.png': ['homebridge-harvest-pod.png', 'image/png'],
}
const digest = (value) => createHash('sha256').update(value).digest()

export function localEndpoint(config, allowEphemeral = false) {
  const host = config.listenerAddress || '127.0.0.1'
  const port = config.listenerPort ?? 8932
  const allowedHost = isIPv4(host) && /^(?:127\.|10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.)/.test(host)
  const allowPort = Number.isInteger(port) && (allowEphemeral && port === 0 || port >= 1024 && port <= 65_535)
  if (!allowedHost || !allowPort || typeof config.agentToken !== 'string' ||
      !/^[A-Za-z\d_.~-]{32,256}$/.test(config.agentToken)) return null
  return { host, port }
}

function sendJson(response, status, body, headers) {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', ...headers })
  response.end(JSON.stringify(body))
}

export function localHttpServer(state, config, onEvent = () => {}) {
  const { host, port } = localEndpoint(config, true) ?? {}
  if (!host) return null
  const key = digest(`Bearer ${config.agentToken}`)
  const handleMcp = mcpHandler(state, { evidencePath: config.pairedDataPath, plannedGallons: config.plannedGallons })
  const read = () => state.read({ plannedGallons: config.plannedGallons })

  const server = createServer(async (request, response) => {
    response.setHeader('Cache-Control', 'no-store')
    response.setHeader('X-Content-Type-Options', 'nosniff')
    response.setHeader('Referrer-Policy', 'no-referrer')
    // Check the listener address even for public assets to reject requests
    // from a rebound hostname. Non-browser clients may omit Origin.
    const allowedHost = request.headers.host === `${host}:${server.address().port}`
    const allowedOrigin = !request.headers.origin || request.headers.origin === `http://${host}:${server.address().port}`
    if (!allowedHost || !allowedOrigin) {
      sendJson(response, 403, { error: 'Local address required.' })
      return
    }
    const path = request.url
    if (request.method === 'GET' && Object.hasOwn(assets, path)) {
      const [filename, contentType] = assets[path]
      try {
        const file = await readFile(new URL(`homebridge-ui/public/${filename}`, import.meta.url))
        const body = filename === 'index.html'
          ? `<!doctype html><html lang="en"><meta charset="utf-8">${file}</html>` : file
        response.writeHead(200, { 'Content-Type': contentType,
          'Content-Security-Policy': "default-src 'self'; connect-src 'self'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'" })
        response.end(body)
      } catch {
        sendJson(response, 500, { error: 'Dashboard asset unavailable.' })
      }
      return
    }
    if (path === '/presentation' && request.method === 'GET') {
      sendJson(response, 200, { tokens: designTokens, instruments })
      return
    }
    // The dashboard needs its layout before the owner enters a key. Keep all
    // household readings and tools below this check. Hashing both headers
    // gives the timing-safe comparison equal-length inputs.
    if (!timingSafeEqual(key, digest(request.headers.authorization ?? ''))) {
      sendJson(response, 401, { error: 'Owner access key required.' }, { 'WWW-Authenticate': 'Bearer realm="Harvest Pod"' })
      return
    }
    try {
      if (path === '/mcp') {
        await handleMcp(request, response)
      } else if (request.method === 'GET' && (path === '/state.json' || path === '/state')) {
        const reading = read()
        sendJson(response, 200, { ...reading, siri: siriState(reading) })
      } else if (request.method === 'GET' && path === '/tank.json') {
        sendJson(response, 200, siriState(read()))
      } else if (request.method === 'GET' && (path === '/sentence' || path.startsWith('/sentence?'))) {
        const query = new URLSearchParams(path.slice('/sentence'.length))
        const question = query.get('question') ?? 'tank_state'
        const { answers, meta } = read()
        if (!Object.hasOwn(answers, question)) {
          sendJson(response, 400, { error: 'Unknown question.' })
          return
        }
        sendJson(response, 200, { ...meta, question, sentence: answers[question].sentence })
      } else {
        sendJson(response, 404, { error: 'Unknown operation.' })
      }
    } catch {
      if (!response.headersSent) sendJson(response, 500, { error: 'Request could not be completed.' })
      else response.end()
    }
  })
  server.on('error', (error) => {
    onEvent('warn', 'local_server_error', { code: error.code, message: 'The local MCP and app listener could not start.' })
  })
  server.listen({ host, port }, () => onEvent('info', 'local_server_started', { port: server.address().port }))
  return server
}
