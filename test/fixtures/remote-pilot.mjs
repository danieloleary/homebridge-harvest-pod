// Synthetic, single-connector lab. No CLI, configuration, or production entry point.
import { createHash, randomBytes } from 'node:crypto'
import { once } from 'node:events'
import { createServer } from 'node:http'
import { Server } from '@modelcontextprotocol/sdk/server/index.js'
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js'
import { CallToolRequestSchema, ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js'
import { toolDefinitions } from '../../packages/mcp/index.mjs'
import { readRequest } from '../../packages/mcp/request.mjs'

const nonce = () => randomBytes(32).toString('base64url')
const digest = value => createHash('sha256').update(value).digest('base64url')
const scopes = new Map([['tank.read', 'tank_state'], ['flow.history', 'flow_events']])
const client = 'synthetic-client'
const redirect = 'https://client.invalid/callback'
const lifetime = 300

function send(res, status, value) {
  res.writeHead(status, { 'Content-Type': 'application/json' })
  res.end(JSON.stringify(value))
}

function unique(params) {
  if (new Set(params.keys()).size !== params.size) throw Error()
  return Object.fromEntries(params)
}

export async function lab(t, now, approve) {
  const codes = new Map()
  const grants = new Map()
  const connector = nonce()
  let waiting, pending
  let ready = Promise.withResolvers()

  // Only one outstanding pull and one job. A disconnected bridge has no backlog.
  function dispatch(name, args) {
    if (!waiting || pending) throw Error()
    const id = nonce()
    const job = Promise.withResolvers()
    pending = { id, resolve: job.resolve }
    send(waiting, 200, { id, name, args })
    waiting = undefined
    ready = Promise.withResolvers()
    const timer = setTimeout(() => job.reject(Error()), 3000)
    return job.promise.finally(() => {
      clearTimeout(timer)
      pending = undefined
    })
  }

  async function mcp(req, res) {
    const key = digest(req.headers.authorization ?? '')
    const grant = grants.get(key)
    const valid = () => grant && grants.has(key) && grant.audience === resource && now() < grant.until
    if (!valid()) {
      res.setHeader('WWW-Authenticate', 'Bearer resource_metadata="' + metadata + '"')
      return send(res, 401, { error: 'invalid_token' })
    }
    const body = await readRequest(req, res)
    if (!body) return
    const server = new Server({ name: 'synthetic-harv', version: '0' }, { capabilities: { tools: {} } })
    const transport = new StreamableHTTPServerTransport({ enableJsonResponse: true, sessionIdGenerator: undefined })
    res.once('close', () => void server.close())
    server.setRequestHandler(ListToolsRequestSchema, () => ({
      tools: toolDefinitions.filter(tool => valid() && tool.name === grant.tool),
    }))
    server.setRequestHandler(CallToolRequestSchema, async ({ params }) => {
      const denied = { isError: true, content: [{ type: 'text', text: "I can't share that reading." }] }
      if (!valid() || params.name !== grant.tool) return denied
      try {
        const data = await dispatch(params.name, params.arguments ?? {})
        if (!valid() || !data) return denied
        return { structuredContent: data, _meta: { synthetic: true },
          content: [{ type: 'text', text: 'Synthetic Pod — ' + JSON.stringify(data) }] }
      } catch {
        return denied
      }
    })
    await server.connect(transport)
    await transport.handleRequest(req, res, body)
  }

  async function route(req, res) {
    res.setHeader('Cache-Control', 'no-store')
    if (req.headers.host !== new URL(issuer).host || req.headers.origin) return send(res, 403)
    const url = new URL(req.url, issuer)
    if (req.method === 'GET' && url.href === metadata) {
      return send(res, 200, { resource, authorization_servers: [issuer], scopes_supported: [...scopes.keys()] })
    }
    if (req.method === 'GET' && req.url === '/.well-known/oauth-authorization-server') {
      return send(res, 200, { issuer, authorization_endpoint: issuer + '/authorize',
        token_endpoint: issuer + '/token', response_types_supported: ['code'],
        grant_types_supported: ['authorization_code'], token_endpoint_auth_methods_supported: ['none'],
        code_challenge_methods_supported: ['S256'], scopes_supported: [...scopes.keys()] })
    }
    if (req.method === 'GET' && url.pathname === '/authorize') {
      const p = unique(url.searchParams)
      if (p.client_id !== client || p.redirect_uri !== redirect || p.resource !== resource ||
          p.response_type !== 'code' || !p.state || !scopes.has(p.scope) ||
          p.code_challenge_method !== 'S256' || !/^[\w-]{43}$/.test(p.code_challenge ?? '')) throw Error()
      if (!approve(p.scope)) return send(res, 403, { error: 'access_denied' })
      const code = nonce()
      codes.set(digest(code), { challenge: p.code_challenge, scope: p.scope, until: now() + 60000 })
      res.writeHead(302, { Location: redirect + '?' + new URLSearchParams({ code, state: p.state }) }).end()
      return
    }
    if (req.method === 'POST' && req.url === '/token') {
      if (req.headers['content-type'] !== 'application/x-www-form-urlencoded') throw Error()
      let form = ''
      for await (const chunk of req) {
        form += chunk
        if (form.length > 4096) throw Error()
      }
      const p = unique(new URLSearchParams(form))
      const key = digest(p.code ?? '')
      const code = codes.get(key)
      codes.delete(key)
      if (!code || now() >= code.until || p.grant_type !== 'authorization_code' ||
          p.client_id !== client || p.redirect_uri !== redirect || p.resource !== resource ||
          p.scope !== undefined || !/^[\w.~_-]{43,128}$/.test(p.code_verifier ?? '') ||
          digest(p.code_verifier) !== code.challenge) return send(res, 400, { error: 'invalid_grant' })
      const token = nonce()
      const id = nonce()
      grants.set(digest('Bearer ' + token), { id, audience: resource, tool: scopes.get(code.scope),
        until: now() + lifetime * 1000 })
      return send(res, 200, { token_type: 'Bearer', access_token: token, expires_in: lifetime,
        scope: code.scope, grant_id: id })
    }
    if (req.url === '/mcp') return mcp(req, res)
    if (req.headers.authorization !== 'Bearer ' + connector) return send(res, 401)
    if (req.method === 'GET' && req.url === '/pull' && !waiting) {
      waiting = res
      ready.resolve()
      res.once('close', () => { if (waiting === res) waiting = undefined })
      return
    }
    if (req.method === 'POST' && pending && req.url === '/reply/' + pending.id) {
      let body = ''
      for await (const chunk of req) {
        body += chunk
        if (body.length > 65536) throw Error()
      }
      if (pending && req.url === '/reply/' + pending.id) pending.resolve(JSON.parse(body))
      return send(res, 204)
    }
    send(res, 404)
  }

  const http = createServer((req, res) => route(req, res).catch(() => {
    if (!res.headersSent) send(res, 400, { error: 'invalid_request' })
    else res.destroy()
  }))
  http.listen(0, '127.0.0.1')
  await once(http, 'listening')
  t.after(() => { http.close(); http.closeAllConnections() })
  const issuer = 'http://127.0.0.1:' + http.address().port
  const resource = issuer + '/mcp'
  const metadata = issuer + '/.well-known/oauth-protected-resource/mcp'
  return {
    resource,
    revoke(id) {
      for (const [key, grant] of grants) if (grant.id === id) grants.delete(key)
    },
    // The bridge opens both sockets. Its credential never goes to the MCP client.
    async serveOne(ask) {
      const headers = { Authorization: 'Bearer ' + connector }
      const options = { headers, redirect: 'error', signal: AbortSignal.timeout(5000) }
      const pull = await fetch(issuer + '/pull', options)
      const { id, name, args } = await pull.json()
      if (!['tank_state', 'flow_events'].includes(name)) throw Error()
      const data = await ask(name, args).catch(() => null)
      const reply = await fetch(issuer + '/reply/' + id, { ...options, method: 'POST', body: JSON.stringify(data) })
      if (!reply.ok) throw Error()
    },
    get ready() { return ready.promise },
  }
}
