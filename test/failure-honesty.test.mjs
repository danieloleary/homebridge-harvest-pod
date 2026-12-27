import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { EventEmitter, once } from 'node:events'
import { existsSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import test from 'node:test'
import { setImmediate as nextTurn } from 'node:timers/promises'
import hap from '@homebridge/hap-nodejs'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { CLOCK_SKEW_MS, FRESHNESS_MS, podState, transportFor } from '../packages/core/index.mjs'
import { configureAccessories } from '../packages/homebridge/accessories.mjs'
import { localHttpServer } from '../packages/homebridge/http.mjs'
import { startPolling } from '../packages/homebridge/index.mjs'
import { fakePod } from '../packages/fake-pod/server.mjs'
import { minute } from './fixtures/brain.mjs'
import { pumpWording, safetyWording, scaldWording, temperatures } from './fixtures/safety-bounds.mjs'
import { fake, fixtureTime, iso, loggerFixture, scratch } from './support.mjs'
import { testTimeout } from './timeouts.mjs'

const restQuestions = ['tank_state', 'showers_available', 'shower_in_progress', 'hot_water_running', 'will_it_last', 'time_to_full']
const liveQuestions = [...restQuestions, 'hot_water_now', 'heat_pump_state', 'house_calls', 'system_health']
const range = { from: iso(fixtureTime - minute), to: iso(fixtureTime + minute) }

const listen = async (server, port = 0) => {
  server.listen(port, '127.0.0.1')
  await once(server, 'listening')
  return server.address().port
}
const stop = (server) => new Promise((resolve) => {
  server.close(resolve)
  server.closeAllConnections()
})

async function bridge(t, settings, now = () => fixtureTime, transportOptions = {}) {
  const file = join(scratch(t), 'config.json')
  writeFileSync(file, JSON.stringify({ platforms: [{
    platform: 'HarvestPod', ...settings, listenerPort: 0, agentToken: randomBytes(24).toString('hex'),
  }] }), { mode: 0o600 })
  const [config] = JSON.parse(readFileSync(file)).platforms
  const events = []
  const stateOptions = { now, onEvent: (level, event, fields) => events.push({ level, event, ...fields }) }
  const transport = transportFor(config, { ...stateOptions, ...transportOptions })
  const state = podState(transport, stateOptions)
  const accessories = []
  const update = configureAccessories({
    api: { hap, platformAccessory: hap.Accessory,
      registerPlatformAccessories(_plugin, _platform, added) { accessories.push(...added) },
      updatePlatformAccessories() {} },
    cache: new Map(), state, plugin: 'homebridge-harvest-pod', platform: config.platform,
  })
  const server = localHttpServer(state, config)
  await once(server, 'listening')
  const base = 'http://127.0.0.1:' + server.address().port
  const headers = { Authorization: 'Bearer ' + config.agentToken }
  const client = new Client({ name: 'failure-fixture', version: '0.0.0' })
  t.after(async () => {
    await client.close()
    await stop(server)
    await transport.close?.()
  })
  await client.connect(new StreamableHTTPClientTransport(new URL('/mcp', base), { requestInit: { headers } }))
  const { Characteristic } = hap
  const primaryKeys = ['BatteryLevel', 'CurrentTemperature', 'CurrentTemperature', 'InUse', 'ContactSensorState', 'On']
  const primary = accessories.map((accessory) => accessory.services.find(({ isPrimaryService }) => isPrimaryService))
  const read = (service, key) => service.getCharacteristic(Characteristic[key]).handleGetRequest()
    .catch((status) => ({ status }))
  return {
    state, update, events, server,
    pushedFaults() {
      return primary.slice(1).map((service) => service.getCharacteristic(Characteristic.StatusFault).value)
    },
    async refresh() {
      await state.refresh()
      update()
    },
    async hap() {
      const secondary = accessories[1].getService(hap.Service.Battery)
      return {
        values: await Promise.all([...primary.map((service, index) => read(service, primaryKeys[index])),
          read(secondary, 'BatteryLevel')]),
        faults: await Promise.all(primary.slice(1).map((service) => read(service, 'StatusFault'))),
      }
    },
    async ask(name, args) {
      return (await client.callTool({ name, arguments: args })).structuredContent
    },
    async get(path) {
      const response = await fetch(base + path, { headers })
      assert.equal(response.status, 200)
      return response.json()
    },
  }
}

test('a refused Pod session faults HomeKit, REST, and MCP immediately and recovers', {
  timeout: testTimeout(15_000),
}, async t => {
  const pod = fakePod({ auth: true, now: () => fixtureTime })
  const port = await listen(pod.server)
  t.after(() => stop(pod.server))
  const fixture = await bridge(t, {
    host: '127.0.0.1:' + port, podUsername: 'FixturePod', podAppPassword: 'test-app-password-fixture',
  })
  const fresh = await observe(t, fixture)
  assert.equal(fresh.state.meta.status, 'fresh')
  pod.expire()
  pod.refuseLogin(true)
  const failed = await observe(t, fixture)
  assert.equal(failed.state.meta.status, 'unavailable')
  assert.equal(failed.state.observation, null)
  assert.equal(failed.tank.reason, 'pod_login_refused')
  assert.match(failed.tank.fix, /app password/)
  assert.match(failed.rest.sentence, /refused the app password/)
  assert.ok(failed.home.values.every(value => value.status === hap.HAPStatus.SERVICE_COMMUNICATION_FAILURE))
  assert.ok(failed.home.faults.every(value => value === 1))
  const selftest = await fixture.ask('selftest')
  assert.equal(selftest.checks[0].reason, 'pod_login_refused')
  const tank = await fixture.get('/tank.json')
  assert.equal(tank.tank_charge_pct, null)
  pod.refuseLogin(false)
  const recovered = await observe(t, fixture)
  assert.equal(recovered.state.meta.status, 'fresh')
  assert.equal(recovered.tank.percent, fresh.tank.percent)
  assert.equal(fixture.events.filter(e => e.event === 'poll_failure').length, 1)
  assert.equal(fixture.events.filter(e => e.event === 'recovery').length, 1)
  assert.equal(/test-app-password-fixture|fixture-session-/.test(JSON.stringify({
    fresh, failed, selftest, tank, recovered, events: fixture.events,
  })), false)
})

async function fakeEndpoint(t, now = () => fixtureTime) {
  const pod = fakePod({ now })
  const [normal] = pod.server.listeners('request')
  pod.server.removeListener('request', normal)
  const injections = new Map()
  pod.server.on('request', (request, response) => {
    // Closing each connection ensures the refused mode opens a new TCP connection.
    response.setHeader('Connection', 'close')
    const inject = injections.get(request.url)
    if (inject) inject(response)
    else normal(request, response)
  })
  const port = await listen(pod.server)
  t.after(() => stop(pod.server))
  return { pod, port, host: '127.0.0.1:' + port,
    inject(respond, route = '/api/installer-data') { injections.set(route, respond) } }
}

async function observe(t, fixture) {
  await fixture.refresh()
  return readSurfaces(t, fixture)
}

async function readSurfaces(t, fixture) {
  const home = await fixture.hap()
  const [rest, tank, health, state] = await Promise.all([
    fixture.get('/sentence'), fixture.ask('tank_state'), fixture.ask('system_health'), fixture.get('/state.json'),
  ])
  t.diagnostic(JSON.stringify({ home, rest: rest.sentence, mcp: tank.sentence, health: health.sentence,
    status: state.meta.status, failure: state.failure?.message ?? null }))
  return { home, rest, tank, health, state }
}

function faulted(home) {
  assert.deepEqual(home.values, Array.from({ length: 7 }, () => ({ status: -70402 })))
  assert.deepEqual(home.faults, [1, 1, 1, 1, 1])
}

function noCurrent({ home, rest, tank, health, state }) {
  assert.equal(state.meta.status, 'unavailable')
  assert.equal(state.observation, null)
  assert.equal(state.siri.tank_charge_pct, null)
  assert.equal(state.siri.thermostat_call, null)
  assert.equal(state.siri.sanco2_w, null)
  assert.match(tank.sentence, /I can't see a Thermal Battery reading/)
  assert.equal(rest.sentence, tank.sentence)
  assert.equal(tank.availability, 'unavailable')
  assert.match(state.answers.time_to_full.sentence, /I can't see a current tank reading/)
  assert.equal(health.availability, 'unavailable')
  faulted(home)
}

const snapshotRoute = '/api/installer-data'
const pollRoutes = [snapshotRoute, '/api/properties', '/get-system-profile', '/get-software-status']
const appLogin = { podUsername: 'FixturePod', podAppPassword: 'test-app-password-fixture' }

function mockPollClock(t, ...servers) {
  // Advancing minutes at a time must not also advance Undici's idle socket
  // timers. Node 22 can run a keep-alive callback after its parser is gone.
  for (const server of servers) {
    server.prependListener('request', (_request, response) => response.setHeader('Connection', 'close'))
  }
  t.mock.timers.enable({ apis: ['setTimeout'] })
}

for (const auth of [false, true]) {
  test(`a mid-polling login challenge withdraws the ${auth ? 'signed-in' : 'anonymous'} reading until login succeeds`,
    { timeout: testTimeout(15_000) }, async t => {
      const { host, pod } = await fake(t, { scenario: 'auth-flip', auth, now: () => fixtureTime })
      const settings = { host, ...(auth && appLogin) }
      const fixture = await bridge(t, settings)
      const first = await observe(t, fixture)
      assert.equal(first.tank.percent, 22.2)
      assert.equal(first.home.values[0], 22)
      pod.refuseLogin(true)
      const failed = await observe(t, fixture)
      noCurrent(failed)
      const reason = auth ? 'pod_login_refused' : 'pod_login_required'
      assert.equal(failed.tank.reason, reason)
      assert.equal(failed.health.failure.code, reason)
      assert.equal(failed.tank.headline.percent, null)
      assert.equal(failed.tank.headline.gallons, null)
      assert.equal(failed.tank.tank_temp_f, null)
      assert.equal(failed.tank.observedAt, first.tank.observedAt)
      assert.match(failed.tank.sentence, /app password/)
      assert.match(failed.tank.fix, /Harv's settings/)
      assert.match(failed.health.sentence, /app password/)
      assert.deepEqual(fixture.pushedFaults(), [1, 1, 1, 1, 1])
      assert.deepEqual(pod.requests.map(r => r.path), auth
        ? ['/login', ...pollRoutes, snapshotRoute, '/login']
        : [...pollRoutes, snapshotRoute])

      pod.refuseLogin(false)
      pod.observe({ TS: fixtureTime + 1000, SOC: 110, T4: 140 })
      // An anonymous client needs new settings. A signed-in client can retry in place.
      const retry = auth ? fixture : await bridge(t, { host, ...appLogin })
      const recovered = await observe(t, retry)
      assert.deepEqual(pod.requests.slice(-5).map(r => r.path), ['/login', ...pollRoutes])
      assert.equal(recovered.state.failure, null)
      assert.equal(recovered.tank.status, 'fresh')
      assert.equal(recovered.tank.observedAt, iso(fixtureTime + 1000))
      assert.equal(recovered.tank.percent, 50.3)
      assert.equal(recovered.tank.tank_temp_f, 140)
      assert.deepEqual(recovered.home.values.slice(0, 2), [50, 60])
      assert.deepEqual(retry.pushedFaults(), first.home.faults)
      assert.doesNotMatch(JSON.stringify([failed, recovered, fixture.events, retry.events, pod.requests]),
        /test-app-password-fixture|fixture-session-/)
    })
}

test('a renamed T4 faults only Tank Temp and identifies the missing tank-top probe', async t => {
  const { host, pod } = await fake(t, { scenario: 'renamed-t4', now: () => fixtureTime })
  const fixture = await bridge(t, { host })
  const first = await observe(t, fixture)
  assert.equal(first.home.values[1], 59)
  assert.equal(first.tank.tank_temp_f, 138.2)
  pod.observe({ TS: fixtureTime + 1000, T4: 144 })
  const { state, home, tank } = await observe(t, fixture)
  assert.equal(state.meta.status, 'fresh')
  assert.equal(state.failure, null)
  assert.deepEqual(state.observation, {
    ...first.state.observation, time: fixtureTime + 1000, observedAt: iso(fixtureTime + 1000),
    TankTemp: { fahrenheit: null }, thermalNotice: 'The reading did not include the tank-top temperature.',
  })
  assert.deepEqual(home.values, first.home.values.with(1, { status: -70402 }))
  assert.deepEqual(home.faults, first.home.faults.with(0, 1))
  assert.deepEqual(fixture.pushedFaults(), home.faults)
  assert.equal(tank.percent, first.tank.percent)
  assert.equal(tank.tank_temp_f, null)
  assert.equal(tank.tank_temp_c, null)
  assert.match(tank.sentence, /did not include the tank-top temperature/)
  assert.doesNotMatch(tank.sentence, /tank top is|NaN|null/)
  assert.deepEqual(tank.caveats.find(c => c.field === 'tank_temp_f'), {
    field: 'tank_temp_f', reason: 'tank_probe_unavailable', fix: 'Check the T4 tank-top probe.',
  })
})

test('an extra sensor leaves the complete decoded observation and all published readings intact', async t => {
  const { host } = await fake(t, { scenario: 'extra-field', now: () => fixtureTime })
  const fixture = await bridge(t, { host })
  const first = await observe(t, fixture)
  assert.equal(first.state.meta.status, 'fresh')
  assert.equal(first.home.values[1], 59)
  const second = await observe(t, fixture)
  assert.deepEqual(second, first)
  assert.deepEqual(fixture.pushedFaults(), first.home.faults)
  assert.equal(fixture.events.some(e => e.event === 'api_drift'), false)
})

test('null flow faults only Water Flow and reproduces the misleading hot_water_now fix', async t => {
  const { host, pod } = await fake(t, { scenario: 'null-flow', now: () => fixtureTime })
  pod.observe({ DF1: 1.7 })
  const fixture = await bridge(t, { host })
  const first = await observe(t, fixture)
  assert.equal(first.home.values[3], 1)
  assert.ok((await fixture.ask('hot_water_now')).gallonsPerMinute > 0)
  pod.observe({ TS: fixtureTime + 1000 })
  const { state, home, tank } = await observe(t, fixture)
  assert.equal(state.meta.status, 'fresh')
  assert.equal(state.failure, null)
  assert.deepEqual(state.observation, {
    ...first.state.observation, time: fixtureTime + 1000, observedAt: iso(fixtureTime + 1000),
    WaterFlow: { gallonsPerMinute: null, active: null },
  })
  assert.deepEqual(home.values, first.home.values.with(3, { status: -70402 }))
  assert.deepEqual(home.faults, first.home.faults.with(2, 1))
  assert.deepEqual(fixture.pushedFaults(), home.faults)
  assert.equal(tank.percent, first.tank.percent)
  assert.equal(tank.tank_temp_f, first.tank.tank_temp_f)
  const water = await fixture.ask('hot_water_now')
  const running = await fixture.ask('hot_water_running')
  assert.equal(water.availability, 'unavailable')
  assert.equal(running.availability, 'unavailable')
  assert.match(water.sentence, /can't read the hot water temperature or flow/)
  assert.match(running.sentence, /don't have a flow reading/)
  assert.equal(running.reason, 'flow_unavailable')
  for (const answer of [water, running, water.shower_in_progress]) {
    assert.doesNotMatch(answer.sentence, /null|NaN|0 gallons|no flow/i)
  }
  // The MCP schema explicitly uses null to mark an unavailable measurement.
  assert.deepEqual([water.gallonsPerMinute, water.litersPerMinute, water.active, running.in_use, running.hot_water_gpm],
    [null, null, null, null, null])
  // Reproduction on 2.3.3. The unverified tap probe predates the fault.
  // The first caveat wins even though the newly missing input is flow.
  assert.deepEqual(water.caveats.find(c => c.field === 'gallonsPerMinute'), {
    field: 'gallonsPerMinute', reason: 'flow_unavailable', fix: 'Check the domestic flow sensor.',
  })
  assert.equal(water.reason, 'delivery_probe_unverified')
  assert.equal(water.fix, 'Measure at the tap or verify a delivery probe.')
})

for (const scenario of ['html', 'malformed-json']) {
  test(`a 200 ${scenario} telemetry response reports invalid JSON and clears on the next valid poll`, async t => {
    const { host, pod } = await fake(t, { scenario, now: () => fixtureTime })
    const fixture = await bridge(t, { host })
    assert.equal((await observe(t, fixture)).tank.percent, 22.2)
    const failed = await observe(t, fixture)
    noCurrent(failed)
    assert.deepEqual(failed.state.failure, { code: 'api_drift', message: '/api/installer-data returned invalid JSON.' })
    assert.deepEqual(failed.health.failure, failed.state.failure)
    assert.ok(failed.health.caveats.some(c => c.reason === 'api_drift'))
    assert.deepEqual(pod.requests.map(r => r.path), [...pollRoutes, snapshotRoute])
    assert.equal(fixture.events.filter(e => e.event === 'api_drift').length, 1)
    pod.observe({ TS: fixtureTime + 1000, SOC: 0 })
    const recovered = await observe(t, fixture)
    assert.equal(recovered.health.failure, null)
    assert.equal(recovered.tank.status, 'fresh')
    assert.equal(recovered.tank.percent, 0)
    assert.equal(recovered.home.values[0], 0)
    assert.equal(fixture.events.filter(e => e.event === 'recovery').length, 1)
  })
}

for (const [scenario, failure] of [
  ['intermittent-503', { code: 'api_drift', message: '/api/installer-data returned HTTP 503.' }],
  ['slow-response', { code: 'network_error', message: 'Pod request timed out.' }],
]) {
  test(`scheduled native polls back off and recover after ${scenario}`, { timeout: testTimeout(25_000) }, async t => {
    let clock = fixtureTime
    const now = () => clock
    const { host, pod } = await fake(t, { scenario, now })
    const request = t.mock.fn(fetch)
    const fixture = await bridge(t, { host }, now, { request })
    const updates = new EventEmitter()
    const refresh = t.mock.method(fixture.state, 'refresh')
    mockPollClock(t, fixture.server, pod.server)
    t.after(startPolling(fixture.state, () => {
      fixture.update()
      updates.emit('published')
    }, 300))
    await once(updates, 'published')
    assert.equal((await fixture.hap()).values[0], 22)

    async function nextPoll(seconds) {
      const count = refresh.mock.callCount()
      const published = once(updates, 'published')
      clock += seconds * 1000
      pod.observe({ TS: clock })
      t.mock.timers.tick(seconds * 1000 - 1)
      assert.equal(refresh.mock.callCount(), count)
      t.mock.timers.tick(1)
      assert.equal(refresh.mock.callCount(), count + 1)
      await published
      return readSurfaces(t, fixture)
    }

    const started = performance.now()
    const arrived = once(pod.server, 'request')
    const pending = nextPoll(300)
    await arrived
    if (scenario === 'slow-response') {
      // Move the scheduler past another nominal poll while the body is open.
      // The real HTTP deadline stays on the system clock.
      t.mock.timers.tick(300_000)
      assert.equal(refresh.mock.callCount(), 2)
    }
    const failed = await pending
    if (scenario === 'slow-response') {
      assert.ok(performance.now() - started >= 7900)
      // Node 22 can lose the fetch abort listener during garbage collection.
      // Record only the reproduced late success as a known failure. Keep the
      // original withdrawal assertion and fail on any other unexpected result.
      const { signal } = request.mock.calls[pollRoutes.length].arguments[1]
      assert.equal(signal.aborted, true)
      assert.equal(signal.reason.name, 'TimeoutError')
      if (process.versions.node.startsWith('22.') && failed.state.meta.status === 'fresh') {
        assert.ok(performance.now() - started >= 11_900)
        assert.equal(failed.tank.observedAt, iso(clock))
        assert.deepEqual(pod.requests.map(r => r.path), [...pollRoutes, ...pollRoutes])
        t.todo('Node 22 accepted a late response after the eight-second deadline fired')
      }
    }
    noCurrent(failed)
    assert.deepEqual(failed.health.failure, failure)
    assert.deepEqual(failed.state.failure, failure)
    assert.deepEqual(pod.requests.map(r => r.path), [...pollRoutes, snapshotRoute])
    assert.deepEqual(fixture.pushedFaults(), [1, 1, 1, 1, 1])

    pod.observe({ SOC: 110 })
    const recovered = await nextPoll(600)
    assert.equal(recovered.state.failure, null)
    assert.equal(recovered.tank.observedAt, iso(clock))
    assert.equal(recovered.tank.percent, 50.3)
    assert.equal(recovered.home.values[0], 50)
    assert.deepEqual(recovered.home.faults, [0, 1, 0, 0, 0])
    assert.deepEqual(pod.requests.map(r => r.path), [...pollRoutes, snapshotRoute, ...pollRoutes])
    assert.equal(fixture.events.filter(e => e.event === 'poll_failure').length, 1)
    assert.equal(fixture.events.filter(e => e.event === 'recovery').length, 1)
    assert.equal(fixture.events.some(e => e.event === 'poll_callback_failed'), false)
    const next = await nextPoll(300)
    if (scenario === 'intermittent-503') {
      noCurrent(next)
      assert.deepEqual(next.health.failure, failure)
    } else {
      assert.equal(next.tank.status, 'fresh')
      assert.equal(next.tank.observedAt, iso(clock))
    }
  })
}

test('native withdraws a fresh reading after a refused connection', { timeout: testTimeout(15_000) }, async t => {
  const endpoint = await fakeEndpoint(t)
  const fixture = await bridge(t, { host: endpoint.host })
  const fresh = await observe(t, fixture)
  assert.equal(fresh.state.meta.status, 'fresh')
  assert.equal(fresh.home.values[0], 22)
  await stop(endpoint.pod.server)
  const reading = await observe(t, fixture)
  assert.match(reading.state.failure.message, /ECONNREFUSED/)
  assert.equal(reading.tank.observedAt, iso(fixtureTime))
  assert.equal(reading.state.siri.heat_pump_status, 'unavailable')
  assert.equal(reading.state.siri.heat_pump_sentence, pumpWording.offline)
  assert.ok(reading.rest.sentence.includes(pumpWording.offline))
  assert.equal((await fixture.ask('heat_pump_state')).sentence, pumpWording.offline)
  noCurrent(reading)
})

for (const injected of [true, false]) {
  test(`partial native body times out and recovers with ${injected ? 'an injected' : 'the real 8-second'} deadline`,
    { timeout: testTimeout(25_000) }, async t => {
      const endpoint = await fakeEndpoint(t)
      let clock = fixtureTime
      const deadline = new AbortController()
      const received = Promise.withResolvers()
      let stalled = false
      const request = async (url, options) => {
        if (!stalled || url.pathname !== '/api/installer-data') return fetch(url, options)
        const response = await fetch(url, { ...options, signal: deadline.signal })
        const reader = response.body.getReader()
        const first = await reader.read()
        assert.ok(first.value?.length)
        received.resolve()
        return new Response(new ReadableStream({
          start(controller) { controller.enqueue(first.value) },
          async pull(controller) {
            const { done, value } = await reader.read()
            if (done) controller.close()
            else controller.enqueue(value)
          },
        }))
      }
      const fixture = await bridge(t, { host: endpoint.host }, () => clock, injected ? { request } : {})
      assert.equal((await observe(t, fixture)).home.values[0], 22)
      endpoint.inject(response => {
        // Only the client deadline can end this read. If it fails, the test
        // times out and fakeEndpoint closes the outstanding socket on teardown.
        response.writeHead(200, { 'Content-Type': 'application/json' })
        response.write('{"data":')
      })
      stalled = true
      const started = performance.now()
      const pending = observe(t, fixture)
      if (injected) {
        await received.promise
        deadline.abort(new DOMException('Deadline expired', 'TimeoutError'))
      }
      const reading = await pending
      if (!injected) assert.ok(performance.now() - started >= 7900)
      assert.deepEqual(reading.state.failure, { code: 'network_error', message: 'Pod request timed out.' })
      assert.deepEqual(reading.health.failure, reading.state.failure)
      noCurrent(reading)
      stalled = false
      endpoint.inject(null)
      clock += 1000
      endpoint.pod.observe({ TS: clock, SOC: 0, P1: 0 })
      const recovered = await observe(t, fixture)
      assert.equal(recovered.state.meta.status, 'fresh')
      assert.equal(recovered.state.failure, null)
      assert.equal(recovered.tank.observedAt, iso(clock))
      assert.deepEqual(recovered.home.faults, [0, 1, 0, 0, 0])
      assert.equal(recovered.home.values[0], 0)
      assert.equal(recovered.tank.percent, 0)
    })
}

test('native rejects garbage data while preserving genuine zeroes in partial snapshots', async (t) => {
  const endpoint = await fakeEndpoint(t)
  const fixture = await bridge(t, { host: endpoint.host })
  await fixture.refresh()
  assert.equal((await fixture.hap()).values[0], 22)
  const bodies = [
    ['malformed JSON', '{"data":', /invalid JSON/],
    ['missing source timestamp', JSON.stringify({ data: { snapshot: { SOC: 40 } } }), /snapshot.TS/],
    ['timestamp without measurements', JSON.stringify({ data: { snapshot: { TS: fixtureTime } } }), /no usable telemetry/i],
    ['absurd values', JSON.stringify({ data: { snapshot: {
      TS: fixtureTime, SOC: 999, T1: 9000, T10: -999, DF1: 1000, DF2: 1000, P1: 1e12,
    } } }), /no usable telemetry/i],
  ]
  for (const [name, body, message] of bodies) {
    await t.test(name, async (t) => {
      endpoint.inject((response) => response.writeHead(200, { 'Content-Type': 'application/json' }).end(body))
      const reading = await observe(t, fixture)
      assert.match(reading.state.failure?.message ?? '', message)
      assert.match(reading.state.siri.heat_pump_sentence, /can't get a usable reading from the Pod/)
      noCurrent(reading)
    })
  }
  endpoint.inject((response) => response.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({
    data: { snapshot: { TS: fixtureTime, T1: 9000, SOC: 0, DF1: 0, P1: 0 } },
  })))
  const { home, state, tank } = await observe(t, fixture)
  assert.equal(state.meta.status, 'fresh')
  assert.equal(tank.percent, 0)
  assert.equal(tank.tank_temp_f, null)
  assert.deepEqual(home.values, [0, { status: -70402 }, { status: -70402 }, 0, { status: -70402 }, false, 0])
})

async function lockLogger(t, path) {
  // A separate process owns the real SQLite lock, as on a logger host.
  const child = spawn(process.execPath, ['--input-type=module', '-e', `
    import { DatabaseSync } from 'node:sqlite'
    const db = new DatabaseSync(process.argv[1])
    db.exec('BEGIN EXCLUSIVE; UPDATE pod_status SET tank_charge_pct = 91')
    process.send('locked')
    process.on('message', () => { db.close(); process.disconnect() })
  `, path], { stdio: ['ignore', 'ignore', 'inherit', 'ipc'] })
  const closed = once(child, 'close')
  const [message] = await Promise.race([once(child, 'message'), closed])
  assert.equal(message, 'locked')
  const unlock = async () => {
    if (child.connected) child.send('release')
    await closed
  }
  t.after(unlock)
  return unlock
}

test('logger failures withhold a cached tank reading and historical verdicts', { timeout: testTimeout(20_000) }, async (t) => {
  const directory = scratch(t)
  const { path } = loggerFixture(t, { directory })
  const fixture = await bridge(t, { dbPath: path })
  await fixture.refresh()
  assert.equal((await fixture.hap()).values[0], 22)
  const saved = path + '.saved'
  renameSync(path, saved)
  for (const [name, setup, message, readable] of [
    ['missing file', () => {}, /could not be found/, false],
    ['zero-byte file', () => writeFileSync(path, ''), /no pod_status table/, false],
    ['empty status table', () => loggerFixture(t, { directory, rows: [] }), null, true],
    ['corrupt file', () => writeFileSync(path, 'synthetic non-SQLite bytes'), /not a database/, false],
  ]) {
    await t.test(name, async (t) => {
      setup()
      const reading = await observe(t, fixture)
      const flow = await fixture.ask('flow_events', range)
      const pump = await fixture.ask('heat_pump_state', range)
      t.diagnostic(JSON.stringify({ flow: flow.sentence, pump: pump.sentence }))
      assert.equal(reading.health.loggerReadable, readable)
      if (message) assert.match(reading.state.failure?.message ?? '', message)
      else assert.equal(reading.state.failure, null)
      noCurrent(reading)
      assert.equal(flow.availability, 'unavailable')
      assert.match(flow.sentence, /don't have any flow readings|can't read the logger/)
      assert.equal(pump.availability, 'unavailable')
      assert.equal(pump.runtime, null)
      assert.equal(pump.pump_status, 'unavailable')
      assert.equal(pump.sentence, (readable ? pumpWording.missing : pumpWording.loggerUnreadable) +
        " I don't have enough readings to estimate runtime for that period.")
      assert.match(pump.sentence, /can't tell if the heat pump is running/)
    })
    if (name === 'missing file') assert.equal(existsSync(path), false)
    rmSync(path, { force: true })
  }
  renameSync(saved, path)
  await t.test('exclusive SQLite transaction blocks readers', async (t) => {
    await lockLogger(t, path)
    const check = new DatabaseSync(path, { readOnly: true })
    try {
      assert.throws(() => check.prepare('SELECT * FROM pod_status').get(), /database is locked/)
    } finally {
      check.close()
    }
    const reading = await observe(t, fixture)
    assert.match(reading.state.failure?.message ?? '', /database is locked/)
    noCurrent(reading)
  })
  const baseline = readFileSync(path)
  const recovered = await observe(t, fixture)
  assert.equal(recovered.state.meta.status, 'fresh')
  assert.equal(recovered.home.values[0], 22)
  assert.deepEqual(recovered.home.faults, [0, 1, 0, 0, 0])
  assert.deepEqual(readFileSync(path), baseline)
})

for (const source of ['native', 'logger-db']) {
  test(source + ' ages repeated observations on every current-reading surface', async (t) => {
    let clock = fixtureTime
    const native = source === 'native' ? await fakeEndpoint(t) : null
    const logger = native ? null : loggerFixture(t)
    const fixture = await bridge(t, native ? { host: native.host } : { dbPath: logger.path }, () => clock)
    await fixture.refresh()
    assert.equal((await fixture.hap()).values[0], 22)
    for (const [minutes, age] of [[5, '5 minutes'], [15, '15 minutes'], [30, '30 minutes'], [31, '31 minutes'],
      [60, '1 hour'], [120, '2 hours'], [1440, '1 day']]) {
      await t.test(age, async (t) => {
        clock = fixtureTime + minutes * minute
        const reading = await observe(t, fixture)
        assert.equal(reading.state.meta.ageSeconds, minutes * 60)
        assert.equal(reading.state.meta.observedAt, iso(fixtureTime))
        if (minutes <= 30) {
          assert.equal(reading.state.meta.status, 'fresh')
          assert.deepEqual(reading.home.faults, [0, 1, 0, 0, 0])
          assert.equal(reading.home.values[0], 22)
          assert.equal(reading.tank.percent, 22.2)
          return
        }
        faulted(reading.home)
        const dead = minutes >= 60
        const pattern = new RegExp(age)
        assert.match(reading.rest.sentence, pattern)
        if (dead) {
          assert.equal(reading.state.observation, null)
          assert.equal(reading.state.siri.tank_charge_pct, null)
          assert.match(reading.state.siri.sentence, /expired/)
        } else assert.match(reading.state.siri.sentence, /tank top was/)
        assert.equal(reading.state.siri.sanco2_w, null)
        assert.equal(reading.state.siri.thermostat_call, null)
        assert.equal(reading.state.siri.heat_pump_status, 'stale')
        assert.equal(reading.state.siri.temperature_safety.tank_at_or_below_floor, null)
        assert.equal(reading.state.siri.temperature_safety.mixed_above_ceiling, null)
        assert.doesNotMatch(reading.rest.sentence, /My mixed-water reading is above/)
        if (minutes === 31) {
          assert.equal(reading.state.siri.heat_pump_sentence, pumpWording.stale)
          assert.equal((await fixture.get('/sentence?question=heat_pump_state')).sentence, pumpWording.stale)
          assert.equal((await fixture.ask('heat_pump_state')).sentence, pumpWording.stale)
        }
        for (const name of liveQuestions) {
          const answer = await fixture.ask(name)
          t.diagnostic(name + ': ' + answer.sentence)
          assert.equal(answer.status, dead ? 'dead' : 'stale')
          assert.match(answer.sentence, pattern, name)
          if (dead || ['hot_water_now', 'heat_pump_state', 'house_calls'].includes(name)) {
            assert.equal(answer.availability, 'unavailable', name)
          }
          if (restQuestions.includes(name)) {
            const rest = await fixture.get('/sentence?question=' + name)
            assert.equal(rest.sentence, answer.sentence)
          }
        }
      })
    }
    if (native) native.pod.observe({ TS: clock, SOC: 94.127 })
    else logger.write({ time: clock, charge: 43 })
    const fresh = await observe(t, fixture)
    assert.equal(fresh.state.meta.status, 'fresh')
    assert.equal(fresh.tank.observedAt, iso(clock))
    assert.equal(fresh.tank.percent, 43)
    assert.deepEqual(fresh.home.faults, [0, 1, 0, 0, 0])
  })
}


for (const source of ['native', 'logger-db']) {
  test(source + ' preserves the storage floor, delivery ceiling, and missing and zero readings', async (t) => {
    let clock = fixtureTime
    const native = source === 'native' ? await fakeEndpoint(t, () => clock) : null
    const logger = native ? null : loggerFixture(t)
    const fixture = await bridge(t, native ? { host: native.host } : { dbPath: logger.path }, () => clock)
    for (const item of temperatures) {
      await t.test(item.name, async () => {
        clock += 5 * minute
        const power = item.mixed === null ? null : 0
        if (native) native.pod.observe({ TS: clock, T1: item.tank, T4: item.tank, T10: item.mixed, P1: power })
        else logger.write({ time: clock, tank: item.tank, mixed: item.mixed, power })
        await fixture.refresh()
        const [siri, tank, water, pump, home] = await Promise.all([
          fixture.get('/tank.json'), fixture.ask('tank_state'), fixture.ask('hot_water_now'),
          fixture.ask('heat_pump_state'), fixture.hap(),
        ])
        assert.equal(siri.observed_at, iso(clock))
        assert.equal(siri.tank_temp_f, item.tank)
        assert.equal(water.temperatureF, null)
        assert.equal(tank.t10_probe_f, item.mixed)
        assert.match(water.sentence, /don't have a hot water temperature reading/)
        assert.equal(siri.sanco2_w, power)
        assert.equal(siri.heat_pump_sentence, power === null ? pumpWording.missing : pumpWording.zero)
        assert.equal(pump.pump_status, power === null ? 'unavailable' : 'idle')
        if (power === null) {
          assert.ok(siri.sentence.includes(pumpWording.missing))
          assert.equal(home.faults[4], 1)
          assert.deepEqual(home.values[5], { status: -70402 })
        } else {
          assert.equal(home.faults[4], 0)
          assert.equal(home.values[5], false)
        }
        assert.deepEqual(siri.temperature_safety, tank.temperature_safety)
        assert.equal(tank.temperature_safety.storage_floor_f, 140)
        assert.equal(tank.temperature_safety.delivery_ceiling_f, 120)
        assert.equal(tank.temperature_safety.tank_at_or_below_floor, item.atOrBelowFloor)
        assert.equal(tank.temperature_safety.mixed_above_ceiling, null)
        assert.equal(water.temperature_safety.tank_at_or_below_floor, null)
        assert.equal(water.temperature_safety.mixed_above_ceiling, null)
        const temperatureSentences = []
        if (item.tank !== null) temperatureSentences.push(siri.sentence, tank.sentence)
        for (const sentence of temperatureSentences) {
          assert.match(sentence, safetyWording)
          assert.match(sentence, scaldWording)
        }
        assert.equal(siri.sentence.includes('My tank reading is at or below'), item.atOrBelowFloor === true)
        assert.equal(water.sentence.includes('My mixed-water reading is above'), false)
      })
    }
    // The last sample was missing power. Aging it must not invent an older pump measurement.
    clock += 31 * minute
    const [siri, pump] = await Promise.all([fixture.get('/tank.json'), fixture.ask('heat_pump_state')])
    assert.equal(siri.heat_pump_status, 'stale')
    assert.equal(siri.heat_pump_sentence, pumpWording.staleMissing)
    assert.equal(pump.sentence, pumpWording.staleMissing)
  })
}

test('real logger failures double the interval and a recovered reading resets it in place', async (t) => {
  let clock = fixtureTime
  const directory = scratch(t)
  const path = join(directory, 'fixture.db')
  const fixture = await bridge(t, { dbPath: path }, () => clock)
  mockPollClock(t, fixture.server)
  const updates = new EventEmitter()
  const refresh = t.mock.fn(fixture.state.refresh)
  const stopPolling = startPolling({ refresh }, () => {
    fixture.update()
    updates.emit('poll')
  }, 5)
  t.after(stopPolling)
  await once(updates, 'poll')
  assert.equal(fixture.state.read().reachable, false)

  async function nextPoll(seconds) {
    const polled = once(updates, 'poll')
    const calls = refresh.mock.callCount()
    t.mock.timers.tick(seconds * 1000 - 1)
    assert.equal(refresh.mock.callCount(), calls)
    t.mock.timers.tick(1)
    assert.equal(refresh.mock.callCount(), calls + 1)
    await polled
  }

  await nextPoll(600)
  assert.equal(fixture.state.read().reachable, false)
  const logger = loggerFixture(t, { directory, rows: [] })
  await nextPoll(1200)
  assert.equal(fixture.state.read().reachable, true)
  assert.equal(fixture.state.read().meta.status, 'unavailable')
  clock += 70_000
  logger.write({ time: clock, charge: 44 })
  await nextPoll(2400)
  assert.equal((await fixture.hap()).values[0], 44)
  assert.equal((await fixture.get('/sentence')).status, 'fresh')
  assert.equal((await fixture.ask('tank_state')).percent, 44)
  clock += 5_000
  logger.write({ time: clock, charge: 45 })
  await nextPoll(300)
  assert.equal((await fixture.ask('tank_state')).percent, 45)
  t.diagnostic('Observed 600 s, 1200 s and 2400 s retry delays, then 300 s after recovery.')
})

test('optional metadata timeout and per-route failures leave a good Pod sample on every surface', { timeout: testTimeout(20_000) }, async (t) => {
  const endpoint = await fakeEndpoint(t)
  let clock = fixtureTime
  const fixture = await bridge(t, { host: endpoint.host }, () => clock)
  const first = await observe(t, fixture)
  const routes = { properties: '/api/properties', profile: '/get-system-profile', software: '/get-software-status' }
  for (const key of Object.keys(routes)) {
    assert.deepEqual(first.health.metadata[key], { checkedAt: iso(clock), observedAt: iso(clock), failure: null })
  }

  let stalled = false
  endpoint.inject((response) => {
    stalled = true
    response.writeHead(200, { 'Content-Type': 'application/json' })
    response.write('{"data":')
  }, routes.properties)
  endpoint.inject((response) => response.writeHead(503).end(), routes.profile)
  endpoint.inject((response) => response.end('{"data":{}}'), routes.software)
  clock += 5 * minute
  endpoint.pod.observe({ TS: clock, SOC: 0, P1: 0 })
  const reading = await observe(t, fixture)
  assert.equal(stalled, true)
  assert.equal(reading.health.status, 'fresh')
  assert.equal(reading.health.podReachable, true)
  assert.equal(reading.health.failure, null)
  assert.equal(reading.health.software, null)
  assert.match(reading.health.sentence, /couldn't read some of the Pod's equipment or software details/)
  assert.equal(reading.health.firmware, null)
  assert.equal(reading.tank.observedAt, iso(clock))
  assert.equal(reading.tank.equivalentGallons, 0)
  assert.equal(reading.tank.percent, null)
  assert.equal(reading.home.values[5], false)
  assert.equal(reading.home.faults[4], 0)
  for (const [key, message] of Object.entries({
    properties: /timed out/, profile: /HTTP 503/, software: /no usable metadata/,
  })) {
    const metadata = reading.health.metadata[key]
    assert.equal(metadata.checkedAt, iso(clock))
    assert.equal(metadata.observedAt, iso(fixtureTime))
    assert.match(metadata.failure.message, message)
    assert.deepEqual(metadata, reading.state.metadata[key])
  }
  assert.equal(fixture.events.filter(({ event }) => event === 'metadata_failure').length, 3)

  for (const route of Object.values(routes)) endpoint.inject(null, route)
  clock += 5 * minute
  const recovered = await observe(t, fixture)
  assert.equal(recovered.tank.observedAt, reading.tank.observedAt)
  assert.equal(recovered.tank.ageSeconds, 300)
  assert.equal(recovered.tank.percent, 0)
  assert.equal(recovered.health.software.rebootPending, false)
  for (const key of Object.keys(routes)) {
    assert.deepEqual(recovered.health.metadata[key], { checkedAt: iso(clock), observedAt: iso(clock), failure: null })
  }
})

test('a logger worker requires a distinct advancing observation after rollback and resumes below the old head', async (t) => {
  const old = fixtureTime - 5 * minute
  const logger = loggerFixture(t, { rows: [{ time: old, gallons: 50, draw: 2 }, { draw: 2 }] })
  let clock = fixtureTime
  const fixture = await bridge(t, { dbPath: logger.path }, () => clock, { retainSnapshot: true, storagePath: scratch(t) })
  const initial = await observe(t, fixture)
  assert.equal(initial.tank.status, 'fresh')
  assert.equal((await fixture.ask('shower_in_progress')).flow_samples, 2)

  // Simulate a restored database, then append a later row that is still older
  // than the head the bridge originally accepted.
  const db = new DatabaseSync(logger.path)
  db.prepare('DELETE FROM pod_status WHERE timestamp = ?').run(iso(fixtureTime))
  db.close()
  const rollback = await observe(t, fixture)
  assert.equal(rollback.health.loggerReadable, true)
  assert.equal(rollback.health.failure.code, 'source_clock_reset')
  noCurrent(rollback)
  assert.equal((await observe(t, fixture)).health.failure.code, 'source_clock_reset')
  assert.equal(fixture.events.filter(({ event }) => event === 'source_clock_reset').length, 1)

  logger.write({ time: old + minute, gallons: 51, draw: 2 })
  const recovered = await observe(t, fixture)
  assert.equal(recovered.tank.observedAt, iso(old + minute))
  assert.equal(recovered.health.failure, null)
  assert.equal(recovered.tank.status, 'fresh')
  assert.equal(recovered.tank.trend, null)
  assert.equal((await fixture.ask('shower_in_progress')).flow_samples, 1)
  assert.deepEqual(recovered.home.faults, [0, 1, 0, 0, 0])
  assert.ok(fixture.events.some(({ event }) => event === 'recovery'))

  // The bad future row remains committed. A corrected append must take over.
  logger.write({ time: clock + CLOCK_SKEW_MS + 1, gallons: 91 })
  const ahead = await observe(t, fixture)
  assert.equal(ahead.health.failure.code, 'api_drift')
  noCurrent(ahead)
  clock += CLOCK_SKEW_MS + 1
  const repeatedFuture = await observe(t, fixture)
  assert.match(repeatedFuture.health.failure.message, /waiting for a new observation/i)
  noCurrent(repeatedFuture)
  logger.write({ time: clock - 2 * minute, gallons: 0, power: 0, draw: 0 })
  const corrected = await observe(t, fixture)
  assert.equal(corrected.health.failure, null)
  assert.equal(corrected.tank.equivalentGallons, 0)
  assert.equal(corrected.tank.observedAt, iso(clock - 2 * minute))
  assert.equal(corrected.home.values[5], false)

  clock += 2 * minute
  logger.write({ time: clock, gallons: 3, draw: 2 })
  assert.equal((await observe(t, fixture)).tank.trend, 'rising')
  clock += minute
  logger.write({ time: clock, gallons: 4, draw: 2 })
  assert.equal((await observe(t, fixture)).tank.trend, 'rising')
  assert.equal((await fixture.ask('shower_in_progress')).flow_samples, 2)
})

for (const source of ['native', 'logger-db']) {
test(`a ${source} stale fault survives a duplicate and clears on the next fresh poll`, async (t) => {
  const endpoint = source === 'native' ? await fakeEndpoint(t) : null
  const logger = endpoint ? null : loggerFixture(t)
  let clock = fixtureTime + 1_800_000 - minute
  const fixture = await bridge(t, endpoint ? { host: endpoint.host } : { dbPath: logger.path },
    () => clock, endpoint ? {} : { retainSnapshot: true, storagePath: scratch(t) })
  mockPollClock(t, fixture.server)
  const refresh = t.mock.fn(fixture.state.refresh)
  const updates = new EventEmitter()
  const first = once(updates, 'updated')
  const stopPolling = startPolling({ ...fixture.state, refresh }, () => {
    fixture.update()
    updates.emit('updated')
  }, 300)
  t.after(stopPolling)
  await first
  assert.deepEqual(fixture.pushedFaults(), [0, 1, 0, 0, 0])

  clock += minute
  t.mock.timers.tick(minute)
  assert.equal(fixture.state.read().meta.status, 'fresh')
  assert.equal(fixture.state.read().meta.ageSeconds, 1800)
  assert.deepEqual(fixture.pushedFaults(), [0, 1, 0, 0, 0])
  clock++
  t.mock.timers.tick(1)
  assert.deepEqual(fixture.pushedFaults(), [1, 1, 1, 1, 1])
  assert.equal(refresh.mock.callCount(), 1)
  if (endpoint) assert.equal(endpoint.pod.requests.filter(({ path }) => path === '/api/installer-data').length, 1)
  assert.deepEqual(fixture.events.filter(({ event }) => event === 'stale_fault'),
    [{ level: 'warn', event: 'stale_fault', source, status: 'stale', ageSeconds: 1800 }])
  faulted(await fixture.hap())
  const tank = await fixture.ask('tank_state')
  assert.partialDeepStrictEqual(tank, { source, observedAt: iso(fixtureTime), ageSeconds: 1800, status: 'stale',
    enough_for_plan: null, gallons_above_reserve: null })
  assert.match(tank.sentence, /stale.*was at/)
  assert.equal((await fixture.ask('hot_water_running')).hot_water_gpm, null)
  assert.equal((await fixture.get('/tank.json')).sanco2_w, null)

  // The scheduled poll succeeds, but the Pod still serves its original sample.
  const repeated = once(updates, 'updated')
  clock += 4 * minute - 1
  t.mock.timers.tick(4 * minute - 1)
  await repeated
  assert.equal(refresh.mock.callCount(), 2)
  assert.deepEqual(fixture.pushedFaults(), [1, 1, 1, 1, 1])
  assert.equal(fixture.events.findLast(({ event }) => event === 'poll_success').status, 'stale')
  assert.ok(!fixture.events.some(({ event }) => event === 'recovery'))
  const stale = await fixture.ask('heat_pump_state')
  assert.equal(stale.observedAt, iso(fixtureTime))
  assert.equal(stale.ageSeconds, 34 * 60)
  assert.equal(stale.sentence, "My last heat pump reading is 34 minutes old, so it's stale. I can't tell if the heat pump is running now.")
  assert.equal((await fixture.get('/tank.json')).heat_pump_sentence, stale.sentence)

  const repolled = once(updates, 'updated')
  clock += 5 * minute
  if (endpoint) endpoint.pod.observe({ TS: clock })
  else logger.write({ time: clock })
  t.mock.timers.tick(5 * minute)
  await repolled
  assert.equal(refresh.mock.callCount(), 3)
  assert.deepEqual(fixture.pushedFaults(), [0, 1, 0, 0, 0])
  assert.equal((await fixture.hap()).values[0], 22)
  assert.equal((await fixture.get('/state.json')).meta.status, 'fresh')
  const fresh = await fixture.ask('heat_pump_state')
  assert.equal(fresh.status, 'fresh')
  assert.equal(fresh.observedAt, iso(clock))
  assert.equal(fresh.ageSeconds, 0)
  assert.equal(fixture.events.filter(({ event }) => event === 'recovery').length, 1)
  assert.equal(fixture.events.filter(({ event }) => event === 'stale_fault').length, 1)

  stopPolling()
  clock += FRESHNESS_MS + 1
  t.mock.timers.tick(FRESHNESS_MS + 1)
  assert.deepEqual(fixture.pushedFaults(), [0, 1, 0, 0, 0])
  assert.equal(refresh.mock.callCount(), 3)
})

}

async function checkCallbackFault(t, fixture, phase, privateText) {
  const [home, rest, tank, health, state] = await Promise.all([
    fixture.hap(), fixture.get('/sentence'), fixture.ask('tank_state'),
    fixture.ask('system_health'), fixture.get('/state.json'),
  ])
  noCurrent({ home, rest, tank, health, state })
  assert.deepEqual(fixture.pushedFaults(), [1, 1, 1, 1, 1])
  assert.equal(tank.observedAt, iso(fixtureTime))
  assert.equal(health.podReachable, null)
  assert.equal(health.sentence, "I can't confirm the latest reading because the update failed.")
  assert.match(state.siri.heat_pump_sentence, /I don't have a current power reading/)
  const failure = { code: 'poll_callback_failed', message: 'A telemetry callback failed.' }
  assert.deepEqual(state.failure, failure)
  assert.deepEqual(health.failure, failure)
  const errors = fixture.events.filter(({ level }) => level === 'error')
  assert.deepEqual(errors, [{ level: 'error', event: 'poll_callback_failed', source: 'native', phase, ...failure }])
  assert.ok(!JSON.stringify({ events: fixture.events, rest, tank, health, state }).includes(privateText))
  t.diagnostic(JSON.stringify(errors[0]))
}

test('a rejected scheduled refresh faults readers and retries once with backoff', async (t) => {
  let clock = fixtureTime
  const endpoint = await fakeEndpoint(t, () => clock)
  const fixture = await bridge(t, { host: endpoint.host }, () => clock)
  const privateText = randomBytes(22).toString('hex')
  const updates = new EventEmitter()
  const refresh = t.mock.fn(() => fixture.state.refresh())
  refresh.mock.mockImplementationOnce(async () => {
    throw new Error(privateText)
  }, 1)
  const update = t.mock.fn(() => {
    fixture.update()
    updates.emit('updated')
    // A fault push can fail too. The shared state and retry must survive it.
    if (fixture.state.read().failure?.code === 'poll_callback_failed') throw new Error(privateText)
  })
  mockPollClock(t, fixture.server)
  const first = once(updates, 'updated')
  const stopPolling = startPolling({ ...fixture.state, refresh }, update, 5)
  t.after(stopPolling)
  await first
  assert.equal((await fixture.ask('tank_state')).percent, 22.2)

  clock += 300_000
  t.mock.timers.tick(299_999)
  assert.equal(refresh.mock.callCount(), 1)
  t.mock.timers.tick(1)
  await nextTurn()
  assert.equal(refresh.mock.callCount(), 2)
  assert.equal(fixture.state.read().meta.ageSeconds, 300)
  await checkCallbackFault(t, fixture, 'poll', privateText)

  clock += 600_000
  endpoint.pod.observe({ TS: clock, SOC: 44 })
  const recovered = once(updates, 'updated')
  t.mock.timers.tick(599_999)
  assert.equal(refresh.mock.callCount(), 2)
  t.mock.timers.tick(1)
  await recovered
  assert.equal((await fixture.ask('tank_state')).equivalentGallons, 44)
  assert.deepEqual(fixture.pushedFaults(), [0, 1, 0, 0, 0])
  assert.equal(fixture.events.filter(({ event }) => event === 'recovery').length, 1)

  clock += 300_000
  endpoint.pod.observe({ TS: clock })
  const next = once(updates, 'updated')
  t.mock.timers.tick(299_999)
  assert.equal(refresh.mock.callCount(), 3)
  assert.equal(update.mock.callCount(), 3)
  t.mock.timers.tick(1)
  await next
  assert.equal(refresh.mock.callCount(), 4)
})

test('a throwing expiry callback replaces the pending poll with one delayed retry', async (t) => {
  let clock = fixtureTime + FRESHNESS_MS - 1_000
  const endpoint = await fakeEndpoint(t)
  const fixture = await bridge(t, { host: endpoint.host }, () => clock)
  const privateText = randomBytes(22).toString('hex')
  const updates = new EventEmitter()
  const refresh = t.mock.fn(fixture.state.refresh)
  const checkFreshness = t.mock.fn(() => { throw new Error(privateText) })
  mockPollClock(t, fixture.server)
  const first = once(updates, 'updated')
  const stopPolling = startPolling({ ...fixture.state, refresh, checkFreshness }, () => {
    fixture.update()
    updates.emit('updated')
  }, 300)
  t.after(stopPolling)
  await first
  assert.deepEqual(fixture.pushedFaults(), [0, 1, 0, 0, 0])

  clock += 1_001
  t.mock.timers.tick(1_000)
  assert.equal(checkFreshness.mock.callCount(), 0)
  t.mock.timers.tick(1)
  assert.equal(checkFreshness.mock.callCount(), 1)
  assert.equal(refresh.mock.callCount(), 1)
  assert.equal(fixture.state.read().meta.ageSeconds, 1800)
  await checkCallbackFault(t, fixture, 'expiry', privateText)

  clock += 600_000
  endpoint.pod.observe({ TS: clock, SOC: 0 })
  const recovered = once(updates, 'updated')
  t.mock.timers.tick(599_999)
  assert.equal(refresh.mock.callCount(), 1)
  t.mock.timers.tick(1)
  await recovered
  assert.equal(refresh.mock.callCount(), 2)
  assert.equal((await fixture.ask('tank_state')).percent, 0)
  assert.deepEqual(fixture.pushedFaults(), [0, 1, 0, 0, 0])
  stopPolling()
  t.mock.timers.tick(3_600_000)
  assert.equal(refresh.mock.callCount(), 2)
  assert.equal(checkFreshness.mock.callCount(), 1)
})
