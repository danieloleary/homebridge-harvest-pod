import { createServer } from 'node:http'
import { createServer as createTlsServer } from 'node:https'
import { once } from 'node:events'
import { Server } from '@modelcontextprotocol/sdk/server/index.js'
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js'
import { CallToolRequestSchema, ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js'
import { serverVersion } from './envelope.mjs'
import { readRequest } from './request.mjs'
import {
  codeLifetime, tokenLifetime, jobLifetime, nonce, digest, pilotClock, remoteTool, scopes, signedJob,
  validateCall, readBody,
} from './remote-contract.mjs'

const client = 'synthetic-client'
const redirect = 'https://client.invalid/callback'
const denied = { isError: true, content: [{ type: 'text', text: "I can't share that reading." }] }
const notice = {
  version: 'remote-pilot-15',
  'tank.read': 'Share my Thermal Battery reading. Repeated requests can suggest household routines.',
  'flow.history': 'Share when I used hot water. Draw times and estimates can expose routines of occupants and guests.',
  copies: 'A client can save these readings. Stopping sharing cannot recall its copies.',
  authority: 'Confirm authority to share and notice to occupants and guests. Never infer identity or presence.',
  recipient: 'Synthetic recipient only. No household data or client copies are retained in this lab.',
}

function send(res, status, value) {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
  res.end(JSON.stringify(value))
}

function exactParams(params, fields) {
  if (params.size !== fields.length || fields.some(field => params.getAll(field).length !== 1)) throw Error('pilot_parameters')
  return Object.fromEntries(params)
}

function boundedServer(server) {
  server.maxConnections = 32
  server.requestTimeout = 12_000
  server.headersTimeout = 5000
  return server.listen(0, '127.0.0.1')
}

// One synthetic owner/bridge binding in memory. The trusted local harness
// supplies the verified owner decisions and enrolled device certificate.
// No public bind, configuration, CLI, persistence or account signup exists.
export async function remoteRelay({ bridge, fingerprint, tls, signingKey, owner, now = Date.now }) {
  const clock = pilotClock(now)
  const grants = new Map()
  const codes = new Map()
  const tokens = new Map()
  let waiting, pending, issuer, resource, metadata, deviceOrigin
  let ready = Promise.withResolvers()
  const ownerId = nonce()
  let enabled = true
  let active = 0
  let window = { since: -Infinity, count: 0 }

  function cancel() {
    pending?.job.reject(Error('pilot_cancelled'))
    pending = undefined
  }

  function revoke(id) {
    const grant = grants.get(id)
    if (!grant) return false
    grants.delete(id)
    codes.delete(grant.codeDigest)
    tokens.delete(grant.tokenDigest)
    if (pending?.grant === grant) cancel()
    try { return owner.deny(id) === true } catch { return false }
  }

  function purge() {
    const time = clock()
    for (const [id, grant] of grants) if (grant.until <= time) revoke(id)
  }

  function activeGrant(grant) {
    return enabled && grant && grants.get(grant.id) === grant && grant.tokenDigest &&
      grant.issuer === issuer && grant.audience === resource && grant.bridge === bridge && grant.owner === ownerId && clock() < grant.until
  }

  function takeQuota(grant) {
    const time = clock()
    if (time - window.since >= 60_000) window = { since: time, count: 0 }
    if (time - grant.since >= 60_000) Object.assign(grant, { since: time, count: 0 })
    if (grant.count >= 20 || window.count >= 40) throw Error('pilot_rate_limit')
    grant.count++
    window.count++
  }

  function dispatch(grant, name, args, response) {
    if (!waiting || pending || response.destroyed) throw Error('pilot_offline_or_busy')
    takeQuota(grant)
    const id = nonce()
    const job = Promise.withResolvers()
    const entry = { id, job, grant, deadline: clock() + jobLifetime }
    pending = entry
    const pull = waiting
    waiting = undefined
    ready = Promise.withResolvers()
    send(pull, 200, signedJob({ id, bridge, grant: grant.id, scope: grant.scope, name, args, deadline: entry.deadline }, signingKey))
    const timer = setTimeout(() => job.reject(Error('pilot_deadline')), jobLifetime)
    const disconnected = () => job.reject(Error('pilot_disconnected'))
    response.once('close', disconnected)
    return job.promise.finally(() => {
      clearTimeout(timer)
      response.off('close', disconnected)
      if (pending === entry) pending = undefined
    })
  }

  async function mcp(req, res) {
    const authorization = req.headersDistinct.authorization
    const grant = authorization?.length === 1 && tokens.get(digest(authorization[0]))
    const valid = () => activeGrant(grant)
    if (!valid()) {
      res.setHeader('WWW-Authenticate', 'Bearer resource_metadata="' + metadata + '"')
      return send(res, 401, { error: 'invalid_token' })
    }
    if (active >= 4) return send(res, 503)
    active++
    let running = false
    let closed = false
    res.once('close', () => { closed = true; if (!running) active-- })
    const body = await readRequest(req, res)
    if (!body || res.destroyed) return
    const server = new Server({ name: 'synthetic-harv', version: serverVersion }, { capabilities: { tools: {} } })
    const transport = new StreamableHTTPServerTransport({ enableJsonResponse: true, sessionIdGenerator: undefined })
    res.once('close', () => { void server.close().catch(() => {}) })
    server.setRequestHandler(ListToolsRequestSchema, () => ({ tools: valid() ? [remoteTool(grant.scope)] : [] }))
    server.setRequestHandler(CallToolRequestSchema, async ({ params }) => {
      running = true
      try {
        if (!valid()) return denied
        const args = params.arguments ?? {}
        validateCall(grant.scope, params.name, args)
        const data = await dispatch(grant, params.name, args, res)
        if (!valid() || !data) return denied
        return { structuredContent: data, _meta: { synthetic: true },
          content: [{ type: 'text', text: 'Synthetic Pod. ' + JSON.stringify(data) }] }
      } catch {
        return denied
      } finally {
        running = false
        if (closed) active--
      }
    })
    await server.connect(transport)
    await transport.handleRequest(req, res, body)
  }

  async function route(req, res) {
    res.setHeader('Cache-Control', 'no-store')
    if (req.headers.host !== new URL(issuer).host || req.headers.origin) return send(res, 403)
    purge()
    const url = new URL(req.url, issuer)
    if (url.origin !== issuer) return send(res, 403)
    if (req.method === 'GET' && url.href === metadata) {
      return send(res, 200, { resource, authorization_servers: [issuer], scopes_supported: Object.keys(scopes) })
    }
    if (req.method === 'GET' && req.url === '/.well-known/oauth-authorization-server') {
      return send(res, 200, { issuer, authorization_endpoint: issuer + '/authorize',
        token_endpoint: issuer + '/token', response_types_supported: ['code'],
        grant_types_supported: ['authorization_code'], token_endpoint_auth_methods_supported: ['none'],
        code_challenge_methods_supported: ['S256'], scopes_supported: Object.keys(scopes) })
    }
    if (req.method === 'GET' && url.pathname === '/authorize') {
      const p = exactParams(url.searchParams, ['client_id', 'redirect_uri', 'resource', 'state', 'scope',
        'response_type', 'code_challenge', 'code_challenge_method'])
      if (!enabled || grants.size >= 64 || p.client_id !== client || p.redirect_uri !== redirect || p.resource !== resource ||
          p.response_type !== 'code' || !p.state || !remoteTool(p.scope) ||
          p.code_challenge_method !== 'S256' || !/^[A-Za-z0-9_-]{43}$/.test(p.code_challenge)) throw Error('pilot_parameters')
      const id = nonce()
      const grant = { id, issuer, audience: resource, owner: ownerId, client, bridge, scope: p.scope, until: clock() + codeLifetime }
      const consent = { ...grant, destination: redirect, fields: remoteTool(p.scope).outputSchema.properties,
        accessSeconds: tokenLifetime / 1000, maximumAccessExpiresAt: grant.until + tokenLifetime,
        notice: notice[p.scope], deletionLimits: notice.copies, noticeVersion: notice.version,
        householdAuthority: notice.authority, recipientPolicy: notice.recipient }
      if (owner.approve(consent) !== true) return send(res, 403, { error: 'access_denied' })
      const code = nonce()
      grant.codeDigest = digest(code)
      grants.set(id, grant)
      codes.set(grant.codeDigest, { grant, challenge: p.code_challenge })
      res.writeHead(302, { Location: redirect + '?' + new URLSearchParams({ code, state: p.state }) }).end()
      return
    }
    if (req.method === 'POST' && req.url === '/token') {
      if (req.headers['content-type'] !== 'application/x-www-form-urlencoded') throw Error('pilot_parameters')
      const p = exactParams(new URLSearchParams(await readBody(req, 4096)),
        ['grant_type', 'client_id', 'redirect_uri', 'resource', 'code', 'code_verifier'])
      const key = digest(p.code)
      const code = codes.get(key)
      if (!code) return send(res, 400, { error: 'invalid_grant' })
      codes.delete(key)
      const { grant, challenge } = code
      delete grant.codeDigest
      if (!enabled || clock() >= grant.until || p.grant_type !== 'authorization_code' || p.client_id !== grant.client ||
          p.redirect_uri !== redirect || p.resource !== grant.audience || !/^[A-Za-z0-9.~_-]{43,128}$/.test(p.code_verifier) ||
          digest(p.code_verifier) !== challenge) {
        revoke(grant.id)
        return send(res, 400, { error: 'invalid_grant' })
      }
      grant.until = clock() + tokenLifetime
      let acknowledged = false
      try { acknowledged = owner.activate({ ...grant }) === true } catch {}
      if (!acknowledged || grants.get(grant.id) !== grant) {
        revoke(grant.id)
        return send(res, 403, { error: 'access_denied' })
      }
      const token = nonce()
      grant.tokenDigest = digest('Bearer ' + token)
      grant.since = -Infinity
      grant.count = 0
      tokens.set(grant.tokenDigest, grant)
      return send(res, 200, { token_type: 'Bearer', access_token: token, expires_in: tokenLifetime / 1000,
        scope: grant.scope, grant_id: grant.id })
    }
    if (req.url === '/mcp') return mcp(req, res)
    send(res, 404)
  }

  async function deviceRoute(req, res) {
    if (!enabled || !req.socket.authorized || req.socket.getPeerCertificate().fingerprint256 !== fingerprint ||
        req.headers.host !== new URL(deviceOrigin).host || req.headers.authorization || req.headers.origin) return send(res, 401)
    purge()
    if (req.method === 'GET' && req.url === '/pull' && !waiting && !pending) {
      waiting = res
      ready.resolve()
      const timeout = setTimeout(() => send(res, 204), 10_000)
      res.once('close', () => {
        clearTimeout(timeout)
        if (waiting === res) { waiting = undefined; ready = Promise.withResolvers() }
      })
      return
    }
    const entry = pending
    if (req.method === 'POST' && entry && req.url === '/reply/' + entry.id) {
      const body = JSON.parse(await readBody(req))
      if (pending !== entry || clock() >= entry.deadline || !activeGrant(entry.grant)) return send(res, 409)
      pending = undefined
      entry.job.resolve(body)
      return send(res, 204)
    }
    send(res, 404)
  }

  const wrap = handler => (req, res) => handler(req, res).catch(() => {
    if (!res.headersSent) send(res, 400, { error: 'invalid_request' })
    else res.destroy()
  })
  const http = boundedServer(createServer(wrap(route)))
  const device = boundedServer(createTlsServer({ key: tls.key, cert: tls.cert, ca: tls.ca, requestCert: true, rejectUnauthorized: true }, wrap(deviceRoute)))
  await Promise.all([once(http, 'listening'), once(device, 'listening')])
  issuer = 'http://127.0.0.1:' + http.address().port
  resource = issuer + '/mcp'
  metadata = issuer + '/.well-known/oauth-protected-resource/mcp'
  deviceOrigin = 'https://127.0.0.1:' + device.address().port
  const expiry = setInterval(() => { try { purge() } catch { cancel() } }, 1000)
  expiry.unref()

  function stopAll() {
    return [...grants.keys()].map(revoke).every(Boolean)
  }

  function disconnect() {
    enabled = false
    const acknowledged = stopAll()
    cancel()
    if (waiting) send(waiting, 401)
    return acknowledged
  }

  return {
    resource, deviceOrigin, revoke, stopAll, disconnect,
    listGrants() {
      purge()
      return [...grants.values()].map(({ id, scope, until, client }) => ({ id, scope, until, client }))
    },
    get ready() { return ready.promise },
    close() {
      clearInterval(expiry)
      disconnect()
      for (const server of [http, device]) { server.close(); server.closeAllConnections() }
    },
  }
}
