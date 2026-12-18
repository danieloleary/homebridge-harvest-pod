import assert from 'node:assert/strict'
import { createHash, randomBytes } from 'node:crypto'
import test from 'node:test'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { podState, transportFor } from '../packages/core/index.mjs'
import { nativeHistory } from '../packages/core/native-history.mjs'
import { askTools } from '../packages/mcp/index.mjs'
import { fake, fixtureTime, iso, scratch } from './support.mjs'
import { lab } from './fixtures/remote-pilot.mjs'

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
  async function authorize(scope = 'tank.read', override = {}, status = 302) {
    const code_verifier = random()
    const state = random()
    const query = new URLSearchParams({ ...binding, state, scope, response_type: 'code',
      code_challenge: createHash('sha256').update(code_verifier).digest('base64url'),
      code_challenge_method: 'S256', ...override })
    const result = await fetch(auth.authorization_endpoint + '?' + query, { redirect: 'manual' })
    assert.equal(result.status, status)
    if (status !== 302) return
    const location = new URL(result.headers.get('location'))
    assert.equal(location.origin + location.pathname, binding.redirect_uri)
    assert.ok(location.searchParams.get('state') === state)
    return { ...binding, grant_type: 'authorization_code', code: location.searchParams.get('code'), code_verifier }
  }
  async function exchange(params, status = 200) {
    const result = await fetch(auth.token_endpoint, { method: 'POST', body: new URLSearchParams(params),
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

test('synthetic Pod through outbound pull and MCP with independent owner grants', { timeout: 30000 }, async t => {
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
  const relay = await lab(t, now, scope => consent.has(scope))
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
  async function call(session, name, args = {}, handler = ask) {
    const serving = relay.serveOne(handler)
    await Promise.race([relay.ready, serving])
    const result = await session.client.callTool({ name, arguments: args })
    await serving
    if (!result.isError) assert.equal(result._meta.synthetic, true)
    return result
  }
  const tank = await connect('tank.read', 'tank_state')
  const range = { from: iso(fixtureTime), to: iso(clock + 1) }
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
  const report = (await call(flow, 'flow_events', range)).structuredContent
  assert.equal(report.events.length, 1)
  const revoked = await call(flow, 'flow_events', range, async (...params) => {
    const result = await ask(...params)
    consent.delete('flow.history')
    relay.revoke(flow.id)
    return result
  })
  await authorize('flow.history', {}, 403)
  assert.equal(revoked.isError, true)
  assert.equal(revoked.structuredContent, undefined)
  assert.equal((await fetch(relay.resource, { headers: flow.headers })).status, 401)
  assert.equal((await call(tank, 'tank_state')).structuredContent.status, 'fresh')
  clock += 960000
  await state.refresh() // duplicate source observation
  const renewed = await connect('tank.read', 'tank_state')
  const stale = (await call(renewed, 'tank_state')).structuredContent
  assert.equal(stale.status, 'stale')
  assert.equal(stale.observedAt, fresh.observedAt)
  assert.equal(stale.ageSeconds, 960)
  assert.match(stale.sentence, /stale.*16 minutes ago/)
  assert.deepEqual(polls, [fixtureTime, fixtureTime + 300000, clock])
})
