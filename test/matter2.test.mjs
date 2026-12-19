import assert from 'node:assert/strict'
import test from 'node:test'
import { createMatter2Sandbox, temperatureAccessoryPlan } from '../packages/homebridge/matter2-sandbox.mjs'
import { podState, transportFor } from '../packages/core/index.mjs'
import { deviceTypes } from 'homebridge/matter'
import hapNodeJs from '@homebridge/hap-nodejs'
import { FRESHNESS_MS } from '../packages/core/model.mjs'
import { fake, fixtureTime, iso, loggerFixture } from './support.mjs'

const first = 'harv-synthetic'
const second = 'harv-synthetic-b'
const read = (sandbox, grant, installationId, audience) =>
  sandbox.request(grant, { installationId, audience, operation: 'read' })
const identity = view => view.endpoints.map(({ key, endpoint, name }) => [key, endpoint, name])
const byKey = view => Object.fromEntries(view.endpoints.map(({ key, value }) => [key, value]))
const denied = { message: 'synthetic_access_denied' }
const matterAPI = { uuid: hapNodeJs.uuid, deviceTypes }

test('synthetic Matter and native HA share one observation per household, with stable read-only endpoints', async t => {
  let clock = fixtureTime
  const { host, pod } = await fake(t, { now: () => fixtureTime, scenario: 'heat-call' })
  const logger = loggerFixture(t, { rows: [{ charge: 0, gallons: 0, power: 0, mixed: null }] })
  const nativeState = podState(transportFor({ host }), { now: () => clock })
  const loggerState = podState(transportFor({ dbPath: logger.path }), { now: () => clock })
  await Promise.all([nativeState.refresh(), loggerState.refresh()])
  const requestCount = pod.requests.length

  const sandbox = createMatter2Sandbox()
  sandbox.register(first, nativeState)
  sandbox.register(second, loggerState)
  const nativeMatter = sandbox.enroll(first, 'matter')
  const nativeHA = sandbox.enroll(first, 'ha-native')
  const loggerMatter = sandbox.enroll(second, 'matter')
  const loggerHA = sandbox.enroll(second, 'ha-native')

  const matter = read(sandbox, nativeMatter, first, 'matter')
  const ha = read(sandbox, nativeHA, first, 'ha-native')
  const { observation } = nativeState.read()
  assert.deepEqual(matter.meta, ha.meta)
  assert.deepEqual(ha.meta, { source: 'native', status: 'fresh', observedAt: iso(fixtureTime) })
  assert.equal(ha.observation.time, observation.time)
  assert.equal(ha.schemaVersion, 1)
  assert.equal(ha.synthetic, true)
  assert.equal(matter.synthetic, true)
  assert.equal(matter.installationId, first)
  assert.deepEqual(identity(matter), [
    ['tankCharge', 2, 'Thermal Battery'],
    ['tankTemperature', 3, 'Tank Temp'],
    ['hotWaterTemperature', 4, 'Hot Water Temp'],
    ['hotWaterFlowing', 5, 'Water Flow'],
    ['heatCallActive', 6, 'Heat Call'],
    ['sanco2Running', 7, 'Heat Pump'],
  ])
  assert.ok(matter.endpoints.every(endpoint => endpoint.readOnly))
  const temperaturePlan = temperatureAccessoryPlan(matterAPI, matter)
  assert.deepEqual(temperaturePlan.map(({ displayName }) => displayName), ['Tank Temp', 'Hot Water Temp'])
  for (const accessory of temperaturePlan) {
    assert.equal(accessory.deviceType, deviceTypes.TemperatureSensor)
    assert.equal(accessory.context.synthetic, true)
    assert.equal(accessory.handlers, undefined)
  }
  assert.equal(temperaturePlan[0].clusters.temperatureMeasurement.measuredValue,
    Math.round((observation.TankTemp.fahrenheit - 32) * 500 / 9))
  assert.throws(() => temperatureAccessoryPlan(undefined, matter), denied)
  assert.throws(() => temperatureAccessoryPlan(matterAPI), denied)
  assert.throws(() => temperatureAccessoryPlan(matterAPI, { ...matter, installationId: 'other' }), denied)
  assert.deepEqual(byKey(matter), {
    tankCharge: ha.observation.ThermalBattery.percent,
    tankTemperature: ha.observation.TankTemp.fahrenheit,
    hotWaterTemperature: ha.observation.HotWaterTemp.fahrenheit,
    hotWaterFlowing: ha.observation.WaterFlow.active,
    heatCallActive: ha.observation.HeatCall.active,
    sanco2Running: ha.observation.HeatPump.running,
  })
  assert.equal(byKey(matter).tankCharge, observation.ThermalBattery.percent)
  assert.equal(ha.observation.HeatPump.watts, observation.HeatPump.watts)
  assert.deepEqual(Object.keys(ha.observation).sort(),
    ['HeatCall', 'HeatPump', 'HotWaterTemp', 'TankTemp', 'ThermalBattery', 'WaterFlow', 'source', 'time'].sort())

  const other = read(sandbox, loggerMatter, second, 'matter')
  const otherHA = read(sandbox, loggerHA, second, 'ha-native')
  assert.equal(other.installationId, second)
  assert.deepEqual(other.meta, otherHA.meta)
  assert.equal(other.meta.source, 'logger-db')
  assert.deepEqual(identity(other), identity(matter))
  const otherPlan = temperatureAccessoryPlan(matterAPI, other)
  assert.notEqual(otherPlan[0].UUID, temperaturePlan[0].UUID)
  assert.equal(otherPlan[1].clusters.temperatureMeasurement.measuredValue, null)
  assert.equal(byKey(other).tankCharge, 0)
  assert.equal(byKey(other).sanco2Running, false)
  assert.equal(byKey(other).hotWaterTemperature, null)
  assert.equal(otherHA.observation.HeatPump.watts, 0)
  assert.notEqual(byKey(matter).tankCharge, byKey(other).tankCharge)
  // Altering one response cannot change a later response or another surface.
  ha.observation.ThermalBattery.percent = 99
  matter.endpoints[0].value = 99
  assert.equal(byKey(read(sandbox, nativeMatter, first, 'matter')).tankCharge, observation.ThermalBattery.percent)
  assert.equal(pod.requests.length, requestCount)

  clock = fixtureTime + FRESHNESS_MS
  assert.equal(read(sandbox, loggerMatter, second, 'matter').meta.status, 'fresh')
  clock++
  await loggerState.refresh() // Duplicate successful poll cannot extend source age.
  const stale = read(sandbox, loggerMatter, second, 'matter')
  const staleHA = read(sandbox, loggerHA, second, 'ha-native')
  assert.deepEqual(stale.meta, staleHA.meta)
  assert.equal(stale.meta.status, 'stale')
  assert.equal(stale.meta.observedAt, iso(fixtureTime))
  assert.ok(stale.endpoints.every(endpoint => endpoint.value === null))
  assert.equal(staleHA.observation, null)
  assert.deepEqual(identity(stale), identity(other))
  const stalePlan = temperatureAccessoryPlan(matterAPI, stale)
  assert.deepEqual(stalePlan.map(({ UUID }) => UUID), otherPlan.map(({ UUID }) => UUID))
  assert.ok(stalePlan.every(item => item.clusters.temperatureMeasurement.measuredValue === null))

  logger.write({ time: clock, charge: 50, gallons: 109.48, power: 879 })
  await loggerState.refresh()
  const recovered = read(sandbox, loggerMatter, second, 'matter')
  assert.equal(recovered.meta.status, 'fresh')
  assert.equal(recovered.meta.observedAt, iso(clock))
  assert.equal(byKey(recovered).sanco2Running, true)
  assert.deepEqual(identity(recovered), identity(other))
  assert.equal(read(sandbox, nativeHA, first, 'ha-native').meta.status, 'stale')
  assert.equal(pod.requests.length, requestCount)
  loggerState.faultPolling('fixture')
  assert.equal(read(sandbox, loggerHA, second, 'ha-native').observation, null)
  assert.ok(read(sandbox, loggerMatter, second, 'matter').endpoints.every(endpoint => endpoint.value === null))

  // A newly constructed adapter takes the same persisted enrollment ID and
  // endpoint assignments. Process-local grants cannot survive a restart.
  const restarted = createMatter2Sandbox()
  restarted.register(second, loggerState)
  const newGrant = restarted.enroll(second, 'matter')
  const restartedView = read(restarted, newGrant, second, 'matter')
  assert.deepEqual(identity(restartedView), identity(other))
  assert.deepEqual(temperatureAccessoryPlan(matterAPI, restartedView).map(({ UUID }) => UUID),
    otherPlan.map(({ UUID }) => UUID))
  assert.throws(() => read(restarted, loggerMatter, second, 'matter'), denied)
})

test('synthetic isolation authorizes installation, audience and read operation before accessing state', () => {
  const sandbox = createMatter2Sandbox()
  let reads = 0
  const state = { read() {
    reads++
    return { meta: { source: 'native', status: 'unavailable', observedAt: null }, observation: null }
  } }
  const secondState = { read: state.read }
  assert.throws(() => sandbox.register(null, state), denied)
  assert.throws(() => sandbox.register('other', state), denied)
  assert.throws(() => sandbox.register(first, {}), denied)
  sandbox.register(first, state)
  assert.throws(() => sandbox.register(first, secondState), denied)
  assert.throws(() => sandbox.register(second, state), denied)
  sandbox.register(second, secondState)
  assert.throws(() => sandbox.enroll('harv-synthetic-c', 'matter'), denied)
  assert.throws(() => sandbox.enroll(first, 'owner'), denied)

  const a = sandbox.enroll(first, 'matter')
  const a2 = sandbox.enroll(first, 'matter') // Explicit second administrator, same household.
  const b = sandbox.enroll(second, 'matter')
  const ha = sandbox.enroll(first, 'ha-native')
  for (const [grant, installation, audience] of [
    [a, second, 'matter'], [b, first, 'matter'], [ha, first, 'matter'],
    [a, first, 'ha-native'], [structuredClone(a), first, 'matter'], [null, first, 'matter'],
    [a, 'harv-synthetic-c', 'matter'],
  ]) assert.throws(() => read(sandbox, grant, installation, audience), denied)
  for (const operation of ['write', 'invoke', 'subscribe', 'history', 'configure', 'readAll', undefined]) {
    assert.throws(() => sandbox.request(a, { installationId: first, audience: 'matter', operation }), denied)
  }
  assert.throws(() => sandbox.request(a), denied)
  assert.throws(() => sandbox.request(a, null), denied)
  assert.equal(reads, 0)

  assert.equal(read(sandbox, a, first, 'matter').installationId, first)
  assert.equal(read(sandbox, a2, first, 'matter').installationId, first)
  assert.equal(read(sandbox, b, second, 'matter').installationId, second)
  assert.equal(read(sandbox, ha, first, 'ha-native').installationId, first)
  sandbox.revoke(a)
  assert.throws(() => read(sandbox, a, first, 'matter'), denied)
  assert.equal(read(sandbox, a2, first, 'matter').installationId, first)
  assert.equal(read(sandbox, b, second, 'matter').installationId, second)
  assert.equal(reads, 6)
})
