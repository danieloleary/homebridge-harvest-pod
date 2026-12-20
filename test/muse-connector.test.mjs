import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import Ajv from 'ajv'
import addFormats from 'ajv-formats'
import manifest from '../docs/muse-connector/manifest.json' with { type: 'json' }
import schemas from '../docs/muse-connector/schemas/tools.json' with { type: 'json' }
import requestSchema from '../docs/muse-connector/schemas/request.json' with { type: 'json' }
import responseSchema from '../docs/muse-connector/schemas/response.json' with { type: 'json' }
import { createHelper } from '../docs/muse-connector/helper.mjs'
import { createDemo, demoTime } from '../docs/muse-connector/demo.mjs'
import { toolDefinitions } from '../packages/mcp/tools.mjs'
import { toolArguments } from './support.mjs'

const range = { from: new Date(demoTime - 15 * 60_000).toISOString(), to: new Date(demoTime).toISOString() }
const rejected = code => ({ name: 'ConnectorError', code })
const ok = payload => ({ status: 200, contentType: 'application/json', body: JSON.stringify(payload) })

test('Muse manifest, canonical Harv icon and generated schemas agree exactly with the 21-tool wire catalog', () => {
  assert.equal(manifest.name, 'Harv')
  assert.equal(manifest.mode, 'synthetic')
  assert.equal(manifest.readOnly, true)
  const url = new URL(manifest.endpoint)
  assert.equal(url.href, 'https://harv-demo.example.invalid/v1/tools/call')
  assert.deepEqual(manifest.allowedOrigins, [url.origin])
  assert.equal(manifest.method, 'POST')
  assert.equal(manifest.limits.followRedirects, false)
  assert.equal(manifest.authentication.source, 'vault-surrogate')
  assert.equal(manifest.authentication.binding, 'per-installation')
  const icon = readFileSync(new URL(manifest.icon, new URL('../docs/muse-connector/manifest.json', import.meta.url)))
  assert.deepEqual(icon, readFileSync(new URL('../docs/images/harv/icon-192.png', import.meta.url)))
  assert.equal(icon.readUInt32BE(16), 192)
  assert.equal(icon.readUInt32BE(20), 192)
  assert.equal(schemas.length, 21)
  assert.deepEqual(schemas, toolDefinitions)
  assert.deepEqual(manifest.tools, toolDefinitions.map(tool => tool.name))
  assert.ok(schemas.every(tool => tool.annotations.readOnlyHint && !tool.annotations.destructiveHint &&
    tool.inputSchema.additionalProperties === false && tool._meta['harvest/utterances'].length))
  assert.ok(!manifest.tools.includes('boost_hot_water') && !manifest.tools.includes('set_reserve'))
  const ajv = new Ajv({ strict: false })
  addFormats(ajv)
  const validate = ajv.compile(requestSchema)
  for (const tool of schemas) {
    assert.ok(validate({ name: tool.name, arguments: toolArguments(tool.inputSchema, range) }), tool.name)
  }
  assert.ok(!validate({ name: 'set_reserve', arguments: {} }))
  assert.ok(!validate({ name: 'tank_state', arguments: {}, household: 'Demo B' }))
  assert.ok(!validate({ name: 'tank_state', arguments: { host: 'example.invalid' } }))
  assert.ok(ajv.compile(responseSchema)({ mode: 'synthetic', result: {} }))
})

test('all 21 tools run through the Muse helper on both separate synthetic installations with canonical results', async () => {
  const demo = await createDemo()
  for (const [alias, percent] of [['Demo A', 32], ['Demo B', 74]]) {
    const { helper } = demo.install(alias)
    assert.deepEqual(helper.listTools(), toolDefinitions)
    for (const tool of helper.listTools()) {
      const { mode, result } = await helper.callTool(tool.name, toolArguments(tool.inputSchema, range))
      assert.equal(mode, 'synthetic', tool.name)
      assert.equal(typeof result.sentence, 'string', tool.name)
      assert.ok(Object.hasOwn(result, 'observedAt') && Object.hasOwn(result, 'ageSeconds') &&
        Object.hasOwn(result, 'units'), tool.name)
      if (tool.name === 'tank_state') assert.equal(result.percent, percent)
      if (tool.name === 'energy_report') assert.equal(result.reason, 'vendor_report_contract_uncaptured')
      if (tool.name === 'last_night_recovery') assert.equal(result.reason, 'no_paired_morning')
      if (tool.name === 'cost_truth') assert.equal(result.reason, 'no_priced_heating_intervals')
      if (tool.name === 'schedule_read') {
        assert.equal(result.intervals, null)
        assert.equal(result.reserve, null)
      }
      if (tool.name === 'comfort_ledger') assert.equal(result.vacation_hold, null)
    }
  }
})

test('installation selection is explicit, scope is closed, and withdrawal, expiry and disconnect stay isolated', async () => {
  const demo = await createDemo()
  const first = demo.install('Demo A', ['tank_state'])
  const second = demo.install('Demo B')
  assert.deepEqual(first.helper.listTools().map(tool => tool.name), ['tank_state'])
  assert.throws(() => demo.install('Demo A', ['boost_hot_water']))
  assert.throws(() => demo.install('unknown'))
  await assert.rejects(first.helper.callTool('flow_events', range), rejected('scope_denied'))
  await assert.rejects(first.helper.callTool('tank_state', { alias: 'Demo B' }), rejected('invalid_arguments'))
  await assert.rejects(second.helper.callTool('boost_hot_water'), rejected('invalid_tool'))
  await assert.rejects(second.helper.callTool('set_reserve'), rejected('invalid_tool'))
  assert.equal((await first.helper.callTool('tank_state')).result.percent, 32)
  assert.equal((await second.helper.callTool('tank_state')).result.percent, 74)

  demo.setOnline('Demo A', false)
  await assert.rejects(first.helper.callTool('tank_state'), rejected('unavailable'))
  assert.equal((await second.helper.callTool('tank_state')).result.percent, 74)
  demo.setOnline('Demo A', true)
  first.revoke()
  await assert.rejects(first.helper.callTool('tank_state'), rejected('connection_needs_attention'))
  assert.equal((await second.helper.callTool('tank_state')).result.percent, 74)
  demo.advance(24 * 60)
  await assert.rejects(second.helper.callTool('tank_state'), rejected('connection_needs_attention'))
  const replacement = demo.install('Demo A', ['tank_state'])
  await demo.recover('Demo A')
  assert.equal((await replacement.helper.callTool('tank_state')).result.percent, 32)
  await assert.rejects(first.helper.callTool('tank_state'), rejected('connection_needs_attention'))
})

test('source observation ages through repeat calls, zero flow stays known, stale readiness and dead charge are withdrawn', async () => {
  const demo = await createDemo()
  const { helper } = demo.install('Demo A')
  const initial = (await helper.callTool('tank_state', { plannedGallons: 1 })).result
  assert.equal(initial.status, 'fresh')
  assert.equal(initial.enough_for_plan, true)
  const running = (await helper.callTool('hot_water_running')).result
  assert.equal(running.hot_water_gpm, 0)
  assert.equal(running.in_use, false)

  demo.advance(15)
  assert.equal((await helper.callTool('tank_state')).result.status, 'fresh')
  demo.advance(1)
  const stale = (await helper.callTool('tank_state', { plannedGallons: 1 })).result
  assert.equal(stale.status, 'stale')
  assert.equal(stale.observedAt, initial.observedAt)
  assert.equal(stale.ageSeconds, 960)
  assert.equal(stale.enough_for_plan, null)
  assert.match(stale.sentence, /stale.*16 minutes/)
  assert.equal((await helper.callTool('hot_water_running')).result.hot_water_gpm, null)
  demo.advance(44)
  const dead = (await helper.callTool('tank_state')).result
  assert.equal(dead.status, 'dead')
  assert.equal(dead.percent ?? null, null)
  await demo.recover('Demo A')
  const recovered = (await helper.callTool('tank_state')).result
  assert.equal(recovered.status, 'fresh')
  assert.equal(recovered.ageSeconds, 0)
  assert.notEqual(recovered.observedAt, initial.observedAt)
})

test('helper passes only the fixed HTTPS request and vault surrogate to a trusted dispatcher', async () => {
  const demo = await createDemo()
  const payload = await demo.install('Demo A').helper.callTool('tank_state')
  const sent = []
  const helper = createHelper({
    approvedTools: manifest.tools,
    request: async descriptor => { sent.push(descriptor); return ok(payload) },
  })
  const listed = helper.listTools()
  listed[0].name = 'mutated'
  assert.deepEqual(helper.listTools(), toolDefinitions)
  assert.deepEqual(await helper.callTool('tank_state'), payload)
  assert.equal(sent.length, 1)
  const { signal, ...descriptor } = sent[0]
  assert.ok(signal instanceof AbortSignal)
  assert.deepEqual(descriptor, {
    url: 'https://harv-demo.example.invalid/v1/tools/call',
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    vaultSurrogate: manifest.authentication.surrogate,
    followRedirects: false,
    maxResponseBytes: 65536,
    body: '{"name":"tank_state","arguments":{}}',
  })
  for (const [name, args, code] of [
    ['tank_state', { url: 'https://other.example.invalid' }, 'invalid_arguments'],
    ['tank_state', { vaultSurrogate: 'other_slot' }, 'invalid_arguments'],
    ['tank_state', JSON.parse('{"__proto__":{}}'), 'invalid_arguments'],
    ['tank_state', { plannedGallons: 0 }, 'invalid_arguments'],
    ['tank_state', [], 'invalid_arguments'],
    ['tank_state', null, 'invalid_arguments'],
    ['guests_tonight', { showers: 1.5 }, 'invalid_arguments'],
    ['heat_pump_state', { from: range.from }, 'invalid_arguments'],
    ['flow_events', { from: range.to, to: range.from }, 'invalid_arguments'],
    ['flow_events', { from: '2026-01-05T00:00:00Z', to: '2026-02-06T00:00:00Z' }, 'invalid_arguments'],
    ['flow_events', { from: '2026-02-30T00:00:00Z', to: '2026-03-02T00:00:00Z' }, 'invalid_arguments'],
    ['last_night_recovery', { date: '2026-02-30' }, 'invalid_arguments'],
    ['shell', {}, 'invalid_tool'],
  ]) await assert.rejects(helper.callTool(name, args), rejected(code), name)
  assert.equal(sent.length, 1)
  assert.throws(() => createHelper({ request: null }), rejected('connection_needs_attention'))
  const noScope = createHelper({ request: async () => assert.fail('unexpected request') })
  assert.deepEqual(noScope.listTools(), [])
  await assert.rejects(noScope.callTool('tank_state'), rejected('scope_denied'))
})

test('helper refuses redirects, malformed, oversized, wrong-scenario or schema-invalid replies and redacts transport errors', async () => {
  const demo = await createDemo()
  const payload = await demo.install('Demo A').helper.callTool('tank_state')
  for (const [response, code] of [
    [{ status: 302, body: 'synthetic-redirect-marker' }, 'unavailable'],
    [{ status: 401, body: 'synthetic-auth-marker' }, 'connection_needs_attention'],
    [{ status: 403 }, 'scope_denied'],
    [{ status: 429 }, 'busy'],
    [{ status: 503 }, 'busy'],
    [{ status: 200, contentType: 'text/html', body: '<html/>' }, 'invalid_response'],
    [{ status: 200, contentType: 'application/json', body: '{' }, 'invalid_response'],
    [{ status: 200, contentType: 'application/json', body: ' '.repeat(65537) }, 'invalid_response'],
    [ok({ ...payload, mode: 'live' }), 'invalid_response'],
    [ok({ ...payload, result: { ...payload.result, observedAt: 'bad-time' } }), 'invalid_response'],
    [ok({ ...payload, result: {} }), 'invalid_response'],
    [ok({ ...payload, extra: 'synthetic-marker' }), 'invalid_response'],
  ]) {
    const helper = createHelper({ request: async () => response, approvedTools: manifest.tools })
    await assert.rejects(helper.callTool('tank_state'), error => {
      assert.equal(error.code, code)
      assert.ok(!error.message.includes('marker'))
      return true
    })
  }
  const helper = createHelper({ request: async () => { throw Error('synthetic-private-marker') }, approvedTools: manifest.tools })
  await assert.rejects(helper.callTool('tank_state'), { code: 'unavailable', message: 'This Harv connection is unavailable.' })
})

test('helper aborts a slow dispatcher at the fixed deadline and never releases a late response', async () => {
  const helper = createHelper({
    approvedTools: manifest.tools,
    request: descriptor => new Promise(resolve => {
      descriptor.signal.addEventListener('abort', () => resolve({ status: 200 }), { once: true })
    }),
  })
  await assert.rejects(helper.callTool('tank_state'), rejected('unavailable'))
})

test('synthetic audit lines include startup, auth denial, stale transition and recovery without request or credential data', async () => {
  const events = []
  const demo = await createDemo({ onEvent: event => events.push(event) })
  const { helper, revoke } = demo.install('Demo A')
  await helper.callTool('tank_state', { plannedGallons: 42 })
  demo.advance(16)
  await demo.recover('Demo A')
  revoke()
  await assert.rejects(helper.callTool('tank_state'), rejected('connection_needs_attention'))
  for (const name of ['startup', 'poll_success', 'auth_allowed', 'auth_denied', 'stale_fault', 'recovery', 'grant_revoked']) {
    assert.ok(events.some(event => event.event === name), name)
  }
  assert.ok(events.every(event => event.mode === 'synthetic' && typeof event.level === 'string'))
  assert.doesNotMatch(JSON.stringify(events), /plannedGallons|Authorization|harv_connector_bearer|Demo A|Demo B|https:\/\/|sentence|password/i)
})
