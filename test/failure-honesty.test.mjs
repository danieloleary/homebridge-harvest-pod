import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { EventEmitter, once } from 'node:events'
import { existsSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import test from 'node:test'
import hap from '@homebridge/hap-nodejs'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { podState, transportFor } from '../packages/core/index.mjs'
import { configureAccessories } from '../packages/homebridge/accessories.mjs'
import { localHttpServer } from '../packages/homebridge/http.mjs'
import { startPolling } from '../packages/homebridge/index.mjs'
import { fakePod } from '../packages/fake-pod/server.mjs'
import { minute } from './fixtures/brain.mjs'
import { pumpWording, safetyWording, scaldWording, temperatures } from './fixtures/safety-bounds.mjs'
import { fixtureTime, iso, loggerFixture, scratch } from './support.mjs'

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

async function bridge(t, settings, now = () => fixtureTime) {
  const file = join(scratch(t), 'config.json')
  writeFileSync(file, JSON.stringify({ platforms: [{
    platform: 'HarvestPod', ...settings, listenerPort: 0, agentToken: randomBytes(24).toString('hex'),
  }] }), { mode: 0o600 })
  const [config] = JSON.parse(readFileSync(file)).platforms
  const state = podState(transportFor(config), { now })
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
  })
  await client.connect(new StreamableHTTPClientTransport(new URL('/mcp', base), { requestInit: { headers } }))
  const { Characteristic } = hap
  const primaryKeys = ['BatteryLevel', 'CurrentTemperature', 'CurrentTemperature', 'InUse', 'ContactSensorState', 'On']
  const primary = accessories.map((accessory) => accessory.services.find(({ isPrimaryService }) => isPrimaryService))
  const read = (service, key) => service.getCharacteristic(Characteristic[key]).handleGetRequest()
    .catch((status) => ({ status }))
  return {
    state, update,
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

async function fakeEndpoint(t, now = () => fixtureTime) {
  const pod = fakePod({ now })
  const [normal] = pod.server.listeners('request')
  pod.server.removeListener('request', normal)
  let inject
  pod.server.on('request', (request, response) => {
    // Closing each connection ensures the refused mode opens a new TCP connection.
    response.setHeader('Connection', 'close')
    if (inject && request.url === '/api/installer-data') inject(response)
    else normal(request, response)
  })
  const port = await listen(pod.server)
  t.after(() => stop(pod.server))
  return { pod, port, host: '127.0.0.1:' + port, inject(respond) { inject = respond } }
}

async function observe(t, fixture) {
  await fixture.refresh()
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

test('native refuses a connection and times out on a stalled response after a fresh poll', { timeout: 25_000 }, async (t) => {
  const endpoint = await fakeEndpoint(t)
  let clock = fixtureTime
  const fixture = await bridge(t, { host: endpoint.host }, () => clock)
  const fresh = await observe(t, fixture)
  assert.equal(fresh.state.meta.status, 'fresh')
  assert.equal(fresh.home.values[0], 32)

  await stop(endpoint.pod.server)
  await t.test('closed loopback listener refuses a connection', async (t) => {
    const reading = await observe(t, fixture)
    assert.match(reading.state.failure.message, /ECONNREFUSED/)
    assert.equal(reading.tank.observedAt, iso(fixtureTime))
    assert.equal(reading.state.siri.heat_pump_status, 'unavailable')
    assert.equal(reading.state.siri.heat_pump_sentence, pumpWording.offline)
    assert.ok(reading.rest.sentence.includes(pumpWording.offline))
    assert.equal((await fixture.ask('heat_pump_state')).sentence, pumpWording.offline)
    noCurrent(reading)
  })

  let stalled = false
  endpoint.inject((response) => {
    stalled = true
    response.writeHead(200, { 'Content-Type': 'application/json' })
    response.write('{"data":')
    // Leave the body open so the native response deadline must abort the read.
  })
  await listen(endpoint.pod.server, endpoint.port)
  await t.test('connected server stalls the response body past the native deadline', async (t) => {
    const reading = await observe(t, fixture)
    assert.equal(stalled, true)
    assert.match(reading.state.failure.message, /timed out/)
    noCurrent(reading)
  })

  endpoint.inject(null)
  clock += 1_000
  endpoint.pod.observe({ TS: clock, SOC: 0, P1: 0 })
  const recovered = await observe(t, fixture)
  assert.equal(recovered.state.meta.status, 'fresh')
  assert.equal(recovered.state.failure, null)
  assert.equal(recovered.tank.observedAt, iso(clock))
  assert.deepEqual(recovered.home.faults, [0, 0, 0, 0, 0])
  assert.equal(recovered.home.values[0], 0)
  assert.equal(recovered.tank.percent, 0)
})

test('native rejects garbage data while preserving genuine zeroes in partial snapshots', async (t) => {
  const endpoint = await fakeEndpoint(t)
  const fixture = await bridge(t, { host: endpoint.host })
  await fixture.refresh()
  assert.equal((await fixture.hap()).values[0], 32)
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
      assert.match(reading.state.siri.heat_pump_sentence, /can't read usable telemetry from the Pod/)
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

test('logger failures withhold a cached tank reading and historical verdicts', { timeout: 20_000 }, async (t) => {
  const directory = scratch(t)
  const { path } = loggerFixture(t, { directory })
  const fixture = await bridge(t, { dbPath: path })
  await fixture.refresh()
  assert.equal((await fixture.hap()).values[0], 32)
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
      assert.equal(pump.sentence, readable ? pumpWording.missing : pumpWording.loggerUnreadable)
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
  assert.equal(recovered.home.values[0], 32)
  assert.deepEqual(recovered.home.faults, [0, 0, 0, 0, 0])
  assert.deepEqual(readFileSync(path), baseline)
})

for (const source of ['native', 'logger-db']) {
  test(source + ' ages repeated observations on every current-reading surface', async (t) => {
    let clock = fixtureTime
    const native = source === 'native' ? await fakeEndpoint(t) : null
    const logger = native ? null : loggerFixture(t)
    const fixture = await bridge(t, native ? { host: native.host } : { dbPath: logger.path }, () => clock)
    await fixture.refresh()
    assert.equal((await fixture.hap()).values[0], 32)
    for (const [minutes, age] of [[16, '16 minutes'], [120, '2 hours'], [1440, '1 day']]) {
      await t.test(age, async (t) => {
        clock = fixtureTime + minutes * minute
        const reading = await observe(t, fixture)
        faulted(reading.home)
        assert.equal(reading.state.meta.ageSeconds, minutes * 60)
        assert.equal(reading.state.meta.observedAt, iso(fixtureTime))
        const pattern = new RegExp(age)
        assert.match(reading.rest.sentence, pattern)
        assert.match(reading.state.siri.sentence, /tank was/)
        assert.equal(reading.state.siri.sanco2_w, null)
        assert.equal(reading.state.siri.thermostat_call, null)
        assert.equal(reading.state.siri.heat_pump_status, 'stale')
        assert.equal(reading.state.siri.temperature_safety.tank_at_or_below_floor, null)
        assert.equal(reading.state.siri.temperature_safety.mixed_above_ceiling, null)
        assert.doesNotMatch(reading.rest.sentence, /My mixed-water reading is above/)
        if (minutes === 16) {
          assert.equal(reading.state.siri.heat_pump_sentence, pumpWording.stale)
          assert.equal((await fixture.get('/sentence?question=heat_pump_state')).sentence, pumpWording.stale)
          assert.equal((await fixture.ask('heat_pump_state')).sentence, pumpWording.stale)
        }
        for (const name of liveQuestions) {
          const answer = await fixture.ask(name)
          t.diagnostic(name + ': ' + answer.sentence)
          assert.equal(answer.status, 'stale')
          assert.match(answer.sentence, pattern, name)
          if (['hot_water_now', 'heat_pump_state', 'house_calls'].includes(name)) {
            assert.equal(answer.availability, 'unavailable', name)
          }
          if (restQuestions.includes(name)) {
            const rest = await fixture.get('/sentence?question=' + name)
            assert.equal(rest.sentence, answer.sentence)
          }
        }
      })
    }
    if (native) native.pod.observe({ TS: clock, SOC: 65 })
    else logger.write({ time: clock, charge: 43 })
    const fresh = await observe(t, fixture)
    assert.equal(fresh.state.meta.status, 'fresh')
    assert.equal(fresh.tank.observedAt, iso(clock))
    assert.equal(fresh.tank.percent, 43)
    assert.deepEqual(fresh.home.faults, [0, 0, 0, 0, 0])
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
        if (native) native.pod.observe({ TS: clock, T1: item.tank, T10: item.mixed, P1: power })
        else logger.write({ time: clock, tank: item.tank, mixed: item.mixed, power })
        await fixture.refresh()
        const [siri, tank, water, pump, home] = await Promise.all([
          fixture.get('/tank.json'), fixture.ask('tank_state'), fixture.ask('hot_water_now'),
          fixture.ask('heat_pump_state'), fixture.hap(),
        ])
        assert.equal(siri.observed_at, iso(clock))
        assert.equal(siri.tank_temp_f, item.tank)
        assert.equal(water.temperatureF, item.mixed)
        if (item.mixed === null) assert.match(water.sentence, /don't have a hot water temperature reading/)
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
        assert.equal(tank.temperature_safety.mixed_above_ceiling, item.aboveCeiling)
        assert.equal(water.temperature_safety.tank_at_or_below_floor, null)
        assert.equal(water.temperature_safety.mixed_above_ceiling, item.aboveCeiling)
        const temperatureSentences = []
        if (item.tank !== null || item.mixed !== null) temperatureSentences.push(siri.sentence, tank.sentence)
        if (item.mixed !== null) temperatureSentences.push(water.sentence)
        for (const sentence of temperatureSentences) {
          assert.match(sentence, safetyWording)
          assert.match(sentence, scaldWording)
        }
        assert.equal(siri.sentence.includes('My tank reading is at or below'), item.atOrBelowFloor === true)
        assert.equal(water.sentence.includes('My mixed-water reading is above'), item.aboveCeiling === true)
      })
    }
    // The last sample was missing power. Aging it must not invent an older pump measurement.
    clock += 16 * minute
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
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const updates = new EventEmitter()
  const refresh = t.mock.fn(fixture.state.refresh)
  const stopPolling = startPolling({ refresh }, () => {
    fixture.update()
    updates.emit('poll')
  }, 5, 'logger-db')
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

  await nextPoll(10)
  assert.equal(fixture.state.read().reachable, false)
  const logger = loggerFixture(t, { directory, rows: [] })
  await nextPoll(20)
  assert.equal(fixture.state.read().reachable, true)
  assert.equal(fixture.state.read().meta.status, 'unavailable')
  clock += 70_000
  logger.write({ time: clock, charge: 44 })
  await nextPoll(40)
  assert.equal((await fixture.hap()).values[0], 44)
  assert.equal((await fixture.get('/sentence')).status, 'fresh')
  assert.equal((await fixture.ask('tank_state')).percent, 44)
  clock += 5_000
  logger.write({ time: clock, charge: 45 })
  await nextPoll(5)
  assert.equal((await fixture.ask('tank_state')).percent, 45)
  t.diagnostic('Observed 10 s, 20 s and 40 s retry delays, then 5 s after recovery.')
})
