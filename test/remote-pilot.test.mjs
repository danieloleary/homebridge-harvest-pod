import assert from 'node:assert/strict'
import { createHash, generateKeyPairSync, randomBytes } from 'node:crypto'
import { once } from 'node:events'
import { createServer, request } from 'node:https'
import { HomebridgeAPI } from '../node_modules/homebridge/dist/api.js'
import test from 'node:test'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { podState, transportFor } from '../packages/core/index.mjs'
import { nativeHistory } from '../packages/core/native-history.mjs'
import { askTools } from '../packages/mcp/index.mjs'
import { fake, fixtureTime, iso, scratch } from './support.mjs'
import { lab, pilotCertificates } from './fixtures/remote-pilot.mjs'
import { HarvestPodPlatform } from '../packages/homebridge/index.mjs'
import { remoteConnector } from '../packages/homebridge/remote-connector.mjs'
import { signedJob, pilotClock, readBody } from '../packages/mcp/remote-contract.mjs'
import { testTimeout } from './timeouts.mjs'

const random = () => randomBytes(32).toString('base64url')

async function discover(resource) {
  const response = await fetch(resource)
  assert.equal(response.status, 401)
  const origin = new URL(resource).origin
  const metadata = response.headers.get('www-authenticate').match(/resource_metadata="([^"]+)"/)[1]
  assert.equal(metadata, origin + '/.well-known/oauth-protected-resource/mcp')
  const info = await (await fetch(metadata)).json()
  assert.equal(info.resource, resource)
  assert.deepEqual(info.authorization_servers, [origin])
  const auth = await (await fetch(origin + '/.well-known/oauth-authorization-server')).json()
  assert.equal(auth.issuer, origin)
  assert.deepEqual(auth.code_challenge_methods_supported, ['S256'])
  const binding = { resource, client_id: 'synthetic-client', redirect_uri: 'https://client.invalid/callback' }
  async function authorize(scope = 'tank.read', override = {}, status = 302, duplicate) {
    const code_verifier = random()
    const state = random()
    const query = new URLSearchParams({ ...binding, state, scope, response_type: 'code',
      code_challenge: createHash('sha256').update(code_verifier).digest('base64url'),
      code_challenge_method: 'S256', ...override })
    if (duplicate) query.append(duplicate, query.get(duplicate))
    const result = await fetch(auth.authorization_endpoint + '?' + query, { redirect: 'manual' })
    assert.equal(result.status, status)
    if (status !== 302) return
    const location = new URL(result.headers.get('location'))
    assert.equal(location.origin + location.pathname, binding.redirect_uri)
    assert.ok(location.searchParams.get('state') === state)
    return { ...binding, grant_type: 'authorization_code', code: location.searchParams.get('code'), code_verifier }
  }
  async function exchange(params, status = 200, duplicate) {
    const body = new URLSearchParams(params)
    if (duplicate) body.append(duplicate, body.get(duplicate))
    const result = await fetch(auth.token_endpoint, { method: 'POST', body,
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' } })
    assert.equal(result.status, status)
    return result.json()
  }
  return { authorize, exchange }
}

test('synthetic OAuth rejects downgrade, substitution, escalation, expired codes and replay', async t => {
  let clock = fixtureTime
  const { resource } = await lab(t, () => clock, scope => scope === 'tank.read')
  const { authorize, exchange } = await discover(resource)
  await authorize('flow.history', {}, 403)
  await authorize('tank.read flow.history', {}, 400)
  await authorize('tank.read', {}, 400, 'state')
  await exchange(await authorize(), 400, 'resource')
  for (const change of [{ resource: resource + '/' }, { redirect_uri: resource }, { code_challenge_method: 'plain' }]) {
    await authorize('tank.read', change, 400)
  }
  for (const change of [{ code_verifier: random() }, { client_id: 'other' }, { redirect_uri: resource },
    { resource: resource + '/' }, { scope: 'flow.history' }]) {
    await exchange({ ...await authorize(), ...change }, 400)
  }
  const expired = await authorize()
  clock += 60000
  await exchange(expired, 400)
  const params = await authorize()
  const grant = await exchange(params)
  assert.equal(grant.expires_in, 300)
  await exchange(params, 400)
  const other = await lab(t, () => clock, () => true)
  const headers = { Authorization: 'Bearer ' + grant.access_token }
  assert.equal((await fetch(other.resource, { headers })).status, 401)
  clock += 300000
  assert.equal((await fetch(resource, { headers })).status, 401)
})

test('the relay rejects malformed or oversized token exchanges without consuming the valid code', async t => {
  const pilot = await lab(t, () => fixtureTime, () => true)
  const { authorize, exchange } = await discover(pilot.resource)
  const code = await authorize()
  const endpoint = new URL('/token', pilot.resource)
  const body = new URLSearchParams(code).toString()
  const crossOrigin = await fetch(endpoint, {
    method: 'POST', headers: { Origin: 'https://client.invalid' }, body: new URLSearchParams(code),
  })
  assert.equal(crossOrigin.status, 403)
  assert.equal(await crossOrigin.text(), '')
  for (const [type, data] of [
    ['application/json', body],
    ['application/x-www-form-urlencoded', body.padEnd(4097)],
  ]) {
    const result = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': type }, body: data })
    assert.equal(result.status, 400)
    assert.deepEqual(await result.json(), { error: 'invalid_request' })
  }
  assert.equal((await exchange(code)).scope, 'tank.read')
  assert.deepEqual(await exchange(code, 400), { error: 'invalid_grant' })
})

test('an exception during connector activation revokes the grant and consumes the code', async t => {
  const pilot = await lab(t, () => fixtureTime, () => true)
  const { authorize, exchange } = await discover(pilot.resource)
  const code = await authorize()
  t.mock.method(pilot.connector, 'approve', () => { throw new Error('synthetic activation failure') })
  assert.deepEqual(await exchange(code, 403), { error: 'access_denied' })
  assert.deepEqual(pilot.relay.listGrants(), [])
  assert.deepEqual(await exchange(code, 400), { error: 'invalid_grant' })
})

test('a withdrawn connector cannot activate a previously approved authorization code', async t => {
  const pilot = await lab(t, () => fixtureTime, () => true)
  const { authorize, exchange } = await discover(pilot.resource)
  const code = await authorize()
  pilot.connector.stop()
  assert.deepEqual(await exchange(code, 403), { error: 'access_denied' })
  assert.deepEqual(pilot.relay.listGrants(), [])
  assert.deepEqual(await exchange(code, 400), { error: 'invalid_grant' })
  assert.equal((await fetch(new URL('/unavailable', pilot.resource))).status, 404)
})

test('synthetic Pod through outbound pull and MCP with independent owner grants', { timeout: testTimeout(30000) }, async t => {
  let clock = fixtureTime
  const now = () => clock
  t.after(() => pod.server.closeAllConnections())
  const { pod, host } = await fake(t, { now, scenario: 'shower-event' })
  const polls = []
  pod.server.on('request', req => {
    assert.equal(req.method, 'GET')
    assert.ok(!req.headers.authorization && !req.headers.cookie)
    if (req.url === '/api/installer-data') polls.push(now())
  })
  t.after(() => history.close())
  const storagePath = scratch(t)
  const history = nativeHistory(storagePath, host)
  const state = podState({ ...transportFor({ host }, { now, storagePath }), ...history }, { now })
  const ask = askTools(state, { now })
  await state.refresh()
  clock += 300000
  pod.observe({ TS: clock, DF1: 0 })
  await state.refresh()
  const consent = new Set(['tank.read'])
  const relay = await lab(t, now, scope => consent.has(scope), state)
  const { authorize, exchange } = await discover(relay.resource)
  async function connect(scope, tool) {
    const grant = await exchange(await authorize(scope))
    const headers = { Authorization: 'Bearer ' + grant.access_token }
    const client = new Client({ name: 'synthetic', version: '0' })
    await client.connect(new StreamableHTTPClientTransport(new URL(relay.resource), { requestInit: { headers } }))
    t.after(() => client.close())
    assert.deepEqual((await client.listTools()).tools.map(item => item.name), [tool])
    return { client, headers, id: grant.grant_id }
  }
  async function call(session, name, args = {}) {
    const serving = relay.serveOne()
    await Promise.race([relay.ready, serving])
    const result = await session.client.callTool({ name, arguments: args })
    assert.equal(await serving, !result.isError)
    if (!result.isError) {
      assert.equal(result.structuredContent.serverVersion, session.client.getServerVersion().version)
      assert.equal(result._meta.synthetic, true)
    }
    return result
  }
  const tank = await connect('tank.read', 'tank_state')
  const range = { from: iso(fixtureTime), to: iso(clock + 1) }
  assert.equal((await tank.client.callTool({ name: 'tank_state', arguments: { secret: 'synthetic' } })).isError, true)
  for (const name of ['flow_events', 'leak_watch', 'set_temperature']) {
    assert.equal((await tank.client.callTool({ name, arguments: range })).isError, true)
  }
  assert.equal((await tank.client.callTool({ name: 'tank_state' })).isError, true) // bridge offline
  const fresh = (await call(tank, 'tank_state')).structuredContent
  assert.equal(fresh.status, 'fresh')
  assert.equal(fresh.source, 'native')
  assert.equal(fresh.observedAt, iso(clock))
  assert.equal(fresh.sentence, (await ask('tank_state')).sentence)
  assert.ok(!('events' in fresh))
  consent.add('flow.history')
  const flow = await connect('flow.history', 'flow_events')
  for (const args of [{}, { ...range, extra: 1 }, { ...range, to: iso(clock + 32 * 86400000) }]) {
    assert.equal((await flow.client.callTool({ name: 'flow_events', arguments: args })).isError, true)
  }
  const report = (await call(flow, 'flow_events', range)).structuredContent
  assert.equal(report.events.length, 1)
  const readFlow = state.history
  state.history = async (...params) => {
    const result = await readFlow(...params)
    consent.delete('flow.history')
    assert.equal(relay.revoke(flow.id), true)
    return result
  }
  const revoked = await call(flow, 'flow_events', range)
  state.history = readFlow
  await authorize('flow.history', {}, 403)
  assert.equal(revoked.isError, true)
  assert.equal(revoked.structuredContent, undefined)
  assert.equal((await fetch(relay.resource, { headers: flow.headers })).status, 401)
  assert.equal((await call(tank, 'tank_state')).structuredContent.status, 'fresh')
  clock += 1860000
  await state.refresh() // duplicate source observation
  const renewed = await connect('tank.read', 'tank_state')
  const stale = (await call(renewed, 'tank_state')).structuredContent
  assert.equal(stale.status, 'stale')
  assert.equal(stale.observedAt, fresh.observedAt)
  assert.equal(stale.ageSeconds, 1860)
  assert.match(stale.sentence, /stale.*31 minutes ago/)
  assert.deepEqual(polls, [fixtureTime, fixtureTime + 300000, clock])
})

test('owner controls revoke an unexchanged code, preserve independent grants, and unlink', async t => {
  let clock = fixtureTime
  let prompt
  const pilot = await lab(t, () => clock, (scope, grant) => { prompt = grant; return true })
  const { authorize, exchange } = await discover(pilot.resource)
  const pending = await authorize('flow.history')
  assert.match(prompt.notice, /routines of occupants and guests/)
  assert.match(prompt.deletionLimits, /cannot recall/)
  assert.match(prompt.householdAuthority, /occupants and guests/)
  assert.match(prompt.recipientPolicy, /Synthetic recipient/)
  assert.equal(prompt.accessSeconds, 300)
  assert.equal(prompt.destination, 'https://client.invalid/callback')
  assert.ok(prompt.fields.events)
  assert.equal(pilot.relay.listGrants().length, 1)
  assert.equal(pilot.revoke(prompt.id), true)
  await exchange(pending, 400)
  assert.equal(pilot.revoke(prompt.id), false)
  const tank = await exchange(await authorize())
  assert.match(prompt.notice, /Thermal Battery/)
  assert.ok(!Object.hasOwn(prompt.fields, 'events'))
  const flow = await exchange(await authorize('flow.history'))
  assert.equal(pilot.relay.listGrants().length, 2)
  assert.equal(pilot.relay.stopAll(), true)
  assert.deepEqual(pilot.relay.listGrants(), [])
  for (const grant of [tank, flow]) {
    assert.equal((await fetch(pilot.resource, { headers: { Authorization: 'Bearer ' + grant.access_token } })).status, 401)
  }
  const fresh = await exchange(await authorize())
  clock += 300_000
  assert.deepEqual(pilot.relay.listGrants(), [])
  assert.equal((await fetch(pilot.resource, { headers: { Authorization: 'Bearer ' + fresh.access_token } })).status, 401)
  // A lost local acknowledgement cannot prevent relay-side withdrawal of other grants.
  pilot.useConnector({ approve: () => true, deny: () => { throw Error('synthetic_offline') }, stop() {} })
  const first = await exchange(await authorize())
  const second = await exchange(await authorize('flow.history'))
  assert.equal(pilot.relay.stopAll(), false)
  assert.deepEqual(pilot.relay.listGrants(), [])
  for (const grant of [first, second]) {
    assert.equal((await fetch(pilot.resource, { headers: { Authorization: 'Bearer ' + grant.access_token } })).status, 401)
  }
  assert.equal(pilot.relay.disconnect(), true)
  await authorize('tank.read', {}, 400)
})

async function tlsRequest(url, tls, path = '/pull') {
  return new Promise((resolve, reject) => {
    const req = request(url + path, tls, res => { res.resume(); res.once('end', () => resolve(res.statusCode)) })
    req.on('error', reject)
    req.end()
  })
}

test('device route verifies mTLS identity and the platform uses its shared state', { timeout: testTimeout(20_000) }, async t => {
  const { host, pod } = await fake(t)
  const storage = scratch(t)
  const pilot = await lab(t, Date.now, () => true)
  const { options, certificates } = pilot
  assert.equal(await tlsRequest(options.origin, certificates.other), 401)
  await assert.rejects(tlsRequest(options.origin, { ca: certificates.device.ca }))
  assert.equal(await tlsRequest(options.origin, certificates.device, '/unknown'), 404)
  assert.throws(() => remoteConnector({}, { ...options, origin: 'https://example.invalid' }), /pilot_setup_denied/)
  const api = new HomebridgeAPI()
  t.mock.method(api.user, 'storagePath', () => storage)
  const polled = Promise.withResolvers()
  const logs = []
  const log = Object.fromEntries(['debug', 'info', 'warn', 'error'].map(level => [level, line => {
    logs.push(line)
    if (JSON.parse(line).event === 'poll_success') polled.resolve()
  }]))
  const platform = new HarvestPodPlatform(log, { host }, api)
  t.after(async () => { api.emit('shutdown'); await platform.storageShutdown })
  platform.start(options, remoteConnector)
  pilot.useConnector(platform.remotePilot)
  await polled.promise
  const { authorize, exchange } = await discover(pilot.resource)
  const grant = await exchange(await authorize())
  const headers = { Authorization: 'Bearer ' + grant.access_token }
  const agent = new Client({ name: 'synthetic-platform', version: '0' })
  await agent.connect(new StreamableHTTPClientTransport(new URL(pilot.resource), { requestInit: { headers } }))
  t.after(() => agent.close())
  await pilot.ready
  const before = pod.requests.length
  const result = await agent.callTool({ name: 'tank_state', arguments: {} })
  assert.equal(result.structuredContent.status, 'fresh')
  assert.equal(result.structuredContent.source, 'native')
  assert.equal(result._meta.synthetic, true)
  assert.deepEqual(pod.requests.slice(before), [])
  assert.ok(pod.requests.every(({ method }) => method === 'GET'))
  assert.ok(logs.every(line => !line.includes(grant.access_token) && !line.includes(options.bridge)))
  assert.equal(platform.server, undefined)
  assert.equal(pilot.relay.disconnect(), true)
})

test('connector rejects tampering, cross-bridge and cross-grant jobs, replay, and local withdrawal', async t => {
  const certificates = pilotCertificates(t)
  const keys = generateKeyPairSync('ed25519')
  let time = fixtureTime
  const bridge = random()
  const grant = { id: random(), bridge, scope: 'tank.read', until: time + 300_000 }
  const deniedLogs = []
  let reads = 0
  let next, replies = 0
  const server = createServer({ ...certificates.server, requestCert: true, rejectUnauthorized: true }, async (req, res) => {
    assert.equal(req.headers.authorization, undefined)
    if (req.url === '/pull') {
      if (next === null) return res.writeHead(204).end()
      if (next === 'redirect') return res.writeHead(302, { Location: 'https://example.invalid' }).end()
      res.end(JSON.stringify(next))
    } else {
      assert.equal(req.method, 'POST')
      await readBody(req)
      replies++
      res.writeHead(204).end()
    }
  }).listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => { server.close(); server.closeAllConnections() })
  // The connector invokes the normal catalog reader on this synthetic state.
  const state = podState({ source: 'native' }, { now: () => time })
  const read = state.read
  state.read = (...args) => { reads++; return read(...args) }
  const connector = remoteConnector(state, { origin: 'https://127.0.0.1:' + server.address().port, bridge,
    tls: certificates.device, relayKey: keys.publicKey, now: () => time, onEvent: (...args) => deniedLogs.push(args) })
  t.after(() => connector.stop())
  assert.equal(connector.approve({ ...grant, bridge: random() }), false)
  assert.equal(connector.approve({ ...grant, scope: 'write' }), false)
  assert.equal(connector.approve({ ...grant, until: time }), false)
  assert.equal(connector.approve(grant), true)
  assert.equal(connector.approve(grant), false)
  const job = { id: random(), bridge, grant: grant.id, scope: grant.scope, name: 'tank_state', args: {}, deadline: time + 3000 }
  const signed = signedJob(job, keys.privateKey)
  for (const candidate of [
    { ...signed, args: { plannedGallons: 42 } }, { ...signed, extra: true },
    signedJob({ ...job, bridge: random() }, keys.privateKey), signedJob({ ...job, grant: random() }, keys.privateKey),
    signedJob({ ...job, scope: 'flow.history', name: 'flow_events', args: { from: iso(time - 1000), to: iso(time) } }, keys.privateKey),
    signedJob({ ...job, name: 'set_temperature' }, keys.privateKey),
    signedJob({ ...job, deadline: time }, keys.privateKey), signedJob({ ...job, deadline: time + 3001 }, keys.privateKey),
    'redirect',
  ]) {
    next = candidate
    assert.equal(await connector.serveOne(), false)
  }
  assert.equal(reads, 0)
  assert.equal(replies, 0)
  next = signed
  assert.equal(await connector.serveOne(), true)
  assert.equal(await connector.serveOne(), false)
  assert.equal(reads, 1)
  assert.equal(replies, 1)
  assert.equal(connector.deny(grant.id), true)
  assert.equal(connector.approve(grant), false)
  next = signedJob({ ...job, id: random() }, keys.privateKey)
  assert.equal(await connector.serveOne(), false)
  assert.equal(reads, 1)
  next = null
  assert.equal(await connector.serveOne(), true)
  time--
  next = signed
  assert.equal(await connector.serveOne(), false)
  assert.equal(deniedLogs.length, 12)
  assert.ok(deniedLogs.every(log => JSON.stringify(log) === JSON.stringify(['warn', 'remote_pilot_denied', { reason: 'relay_or_job_denied' }])))
  connector.stop()
  assert.equal(await connector.serveOne(), false)
  const clock = pilotClock(() => NaN)
  assert.throws(clock, /pilot_clock_invalid/)
})

test('relay enforces bridge and grant quotas, holds no backlog, and withholds late history', { timeout: testTimeout(20_000) }, async t => {
  const state = podState({ source: 'native' }, { now: () => fixtureTime })
  const entered = Promise.withResolvers()
  const blocked = Promise.withResolvers()
  state.history = () => { entered.resolve(); return blocked.promise }
  const pilot = await lab(t, () => fixtureTime, () => true, state)
  const { authorize, exchange } = await discover(pilot.resource)
  async function connect(scope) {
    const token = await exchange(await authorize(scope))
    const client = new Client({ name: 'synthetic', version: '0' })
    await client.connect(new StreamableHTTPClientTransport(new URL(pilot.resource), {
      requestInit: { headers: { Authorization: 'Bearer ' + token.access_token } },
    }))
    t.after(() => client.close())
    return client
  }
  const flow = await connect('flow.history')
  const serving = pilot.serveOne()
  await pilot.ready
  const late = flow.callTool({ name: 'flow_events', arguments: { from: iso(fixtureTime - 1000), to: iso(fixtureTime) } })
  await entered.promise
  const tank = await connect('tank.read')
  assert.equal((await tank.callTool({ name: 'tank_state' })).isError, true) // one job at a time
  assert.equal((await late).isError, true)
  blocked.resolve([])
  assert.equal(await serving, false)
  const other = await connect('tank.read')
  for (const [client, count] of [[tank, 20], [other, 19]]) {
    for (let i = 0; i < count; i++) {
      const pulling = pilot.serveOne()
      await pilot.ready
      assert.ok(!(await client.callTool({ name: 'tank_state' })).isError)
      assert.equal(await pulling, true)
    }
  }
  const pulling = pilot.serveOne()
  await pilot.ready
  assert.equal((await tank.callTool({ name: 'tank_state' })).isError, true)
  assert.equal((await other.callTool({ name: 'tank_state' })).isError, true)
  pilot.connector.stop()
  assert.equal(await pulling, false)
})
