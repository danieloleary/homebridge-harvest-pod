import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { once } from 'node:events'
import test from 'node:test'
import { podState, siriState, transportFor } from '../packages/core/index.mjs'
import { askTools } from '../packages/mcp/index.mjs'
import { syntheticCacheServer } from '../tests/ha/cache.mjs'
import { fake, loggerFixture } from './support.mjs'

const freshBinding = () => ({
  householdId: randomBytes(16).toString('hex'),
  deviceId: randomBytes(16).toString('hex'),
  key: 'hp-ha+' + randomBytes(32).toString('hex'),
})

async function listener(t, state, binding, events) {
  const reader = t.mock.method(state, 'read')
  const { server, revoke } = syntheticCacheServer(state, binding,
    (level, event, fields) => events.push({ level, event, ...fields }))
  server.listen(0, '127.0.0.1')
  t.after(() => new Promise(resolve => server.close(resolve)))
  await once(server, 'listening')
  const base = 'http://127.0.0.1:' + server.address().port
  const get = (key = binding.key, path = '/ha/v2/snapshot', method = 'GET') =>
    fetch(base + path, { method, headers: { Authorization: 'Bearer ' + key }, redirect: 'error' })
  return { get, reader, revoke }
}

test('synthetic HA snapshot is scoped, minimal and reads the same native and logger state', async (t) => {
  let now = Date.now()
  const { host, pod } = await fake(t, { scenario: 'heat-call', now: () => now })
  const native = podState(transportFor({ host }), { now: () => now })
  const { path } = loggerFixture(t, { rows: [{ time: now, charge: 0, gallons: 0, power: 0, tank: null, draw: 0 }] })
  const transport = transportFor({ dbPath: path })
  t.after(() => transport.close?.())
  const logger = podState(transport, { now: () => now })
  const events = []
  const a = freshBinding()
  // Deliberately reuse the same device ID to prove household scope is independent.
  const b = { ...freshBinding(), deviceId: a.deviceId }
  const first = await listener(t, native, a, events)
  const second = await listener(t, logger, b, events)
  const firstStart = await first.get()
  assert.equal(firstStart.status, 200)
  assert.equal((await firstStart.json()).status, 'unavailable')
  await Promise.all([native.refresh(), logger.refresh()])
  const requestCount = pod.requests.length
  const nativeObservation = native.read().observation
  const loggerObservation = logger.read().observation

  const x = await first.get()
  assert.equal(x.headers.get('cache-control'), 'no-store')
  const frame = await x.json()
  assert.deepEqual(Object.keys(frame).sort(), [
    'schemaVersion', 'synthetic', 'householdId', 'deviceId', 'source', 'status', 'observedAtMs', 'values',
  ].sort())
  assert.equal(frame.schemaVersion, 2)
  assert.equal(frame.synthetic, true)
  assert.equal(frame.householdId, a.householdId)
  assert.equal(frame.deviceId, a.deviceId)
  assert.equal(frame.source, 'native')
  assert.equal(frame.observedAtMs, nativeObservation.time)
  assert.deepEqual(frame.values, {
    ThermalBattery_percent: nativeObservation.ThermalBattery.percent,
    TankTemp_fahrenheit: nativeObservation.TankTemp.fahrenheit,
    HotWaterTemp_fahrenheit: nativeObservation.HotWaterTemp.fahrenheit,
    WaterFlow_active: nativeObservation.WaterFlow.active,
    HeatCall_active: nativeObservation.HeatCall.active,
    HeatPump_running: nativeObservation.HeatPump.running,
    HeatPump_watts: nativeObservation.HeatPump.watts,
  })
  const answer = await askTools(native)('tank_state')
  assert.equal(answer.percent, frame.values.ThermalBattery_percent)
  assert.equal(Date.parse(answer.observedAt), frame.observedAtMs)
  assert.equal(siriState(native.read()).tank_charge_pct, frame.values.ThermalBattery_percent)
  const other = await (await second.get()).json()
  assert.equal(other.householdId, b.householdId)
  assert.equal(other.deviceId, a.deviceId)
  assert.equal(other.source, 'logger-db')
  assert.equal(other.observedAtMs, loggerObservation.time)
  assert.equal(other.values.ThermalBattery_percent, 0)
  assert.equal(other.values.TankTemp_fahrenheit, null)
  assert.equal(other.values.HeatPump_watts, 0)
  assert.equal(other.values.HeatPump_running, false)
  assert.equal(other.values.WaterFlow_active, false)

  const reads = [first.reader.mock.callCount(), second.reader.mock.callCount()]
  for (const response of await Promise.all([
    first.get(b.key), second.get(a.key), first.get(''), first.get('malformed'),
    first.get(randomBytes(32).toString('hex')), first.get('hp-tank+' + randomBytes(24).toString('hex')),
  ])) {
    assert.equal(response.status, 401)
    assert.deepEqual(await response.json(), { error: 'Access denied' })
  }
  for (const response of await Promise.all([
    first.get(a.key, '/ha/v2/snapshot?household=' + b.householdId),
    first.get(a.key, '/ha/v2/snapshot/' + b.householdId),
    first.get(a.key, '/ha/v2/snapshot', 'POST'),
    first.get(a.key, '/mcp'),
    first.get(a.key, '/state.json'),
  ])) {
    assert.equal(response.status, 404)
    assert.deepEqual(await response.json(), { error: 'Unknown operation' })
  }
  assert.deepEqual([first.reader.mock.callCount(), second.reader.mock.callCount()], reads)

  // Reader traffic cannot poll the Pod or advance its source observation.
  for (let i = 0; i < 3; i++) {
    assert.deepEqual(await (await first.get()).json(), frame)
  }
  assert.equal(pod.requests.length, requestCount)
  now += 900_001
  const stale = await (await first.get()).json()
  assert.equal(stale.status, 'stale')
  assert.equal(stale.observedAtMs, frame.observedAtMs)
  assert.ok(Object.values(stale.values).every(value => value === null))
  assert.equal((await (await second.get()).json()).status, 'stale')

  pod.observe({ TS: now })
  await native.refresh()
  const recovered = await (await first.get()).json()
  assert.equal(recovered.status, 'fresh')
  assert.equal(recovered.observedAtMs, now)
  now += 300_000
  pod.drop(true)
  await native.refresh()
  const withdrawn = await (await first.get()).json()
  assert.equal(withdrawn.status, 'unavailable')
  assert.equal(withdrawn.observedAtMs, recovered.observedAtMs)
  assert.ok(Object.values(withdrawn.values).every(value => value === null))

  first.revoke()
  assert.equal((await first.get()).status, 401)
  assert.equal((await second.get()).status, 200)
  assert.ok(events.some(event => event.event === 'auth_denied'))
  assert.ok(events.some(event => event.event === 'cache_read'))
  assert.ok(events.every(event => event.synthetic === true))
  const sample = JSON.stringify(events)
  for (const secret of [a.key, b.key, a.householdId, b.householdId, a.deviceId]) {
    assert.equal(sample.includes(secret), false)
  }
})
