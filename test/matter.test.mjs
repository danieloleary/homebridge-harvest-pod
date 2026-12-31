import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { HomebridgeAPI } from '../node_modules/homebridge/dist/api.js'
import { FlowSensorDevice } from '@matter/main/devices/flow-sensor'
import { FRESHNESS_MS, podState } from '../packages/core/index.mjs'
import { mapNative } from '../packages/core/model.mjs'
import register from '../packages/homebridge/index.mjs'
import { startMatter } from '../packages/homebridge/matter.mjs'
import { fixtureTime, loggerFixture, scratch } from './support.mjs'

async function mockMatter(t) {
  const storage = scratch(t)
  const api = new HomebridgeAPI()
  await api.loadMatterAPI()
  const { matter } = api
  t.mock.method(api.user, 'storagePath', () => storage)
  const registered = []
  const clusters = new Map()
  t.mock.method(matter, 'registerPlatformAccessories', async (_, __, accessories) => {
    registered.push(...accessories)
    for (const { UUID, clusters: initial } of accessories) clusters.set(UUID, initial)
  })
  t.mock.method(matter, 'updateAccessoryState', async (id, cluster, values) => {
    const device = clusters.get(id)
    Object.assign(device[cluster] ??= {}, values)
  })
  t.mock.method(matter, 'getAccessoryState', async (id, cluster) => clusters.get(id)[cluster])
  return { api, storage, registered }
}

test('Matter publishes measured charge through an estimate pause and clears missing or stale charge', async t => {
  const { api, storage, registered } = await mockMatter(t)
  const { matter } = api
  const types = matter.deviceTypes
  let now = fixtureTime
  let soc = 210.8
  const state = podState({
    source: 'native',
    latest: async () => mapNative({ snapshot: { TS: fixtureTime, SOC: soc, T4: 146, T1: 104, T10: 83 } },
      { tank: { primary: { volume: 119 } } }),
  }, { now: () => now })
  await state.refresh()
  assert.equal(state.read().observation.estimatesPaused, true)
  let published
  const refresh = await startMatter({
    api, state, plugin: 'homebridge-harvest-pod', platform: 'HarvestPodMatter', recordReadback: true,
    onEvent: (level, event, fields) => {
      if (level === 'error') published.reject(new Error(event))
      if (event === 'matter_readback') published.resolve(fields)
    },
  })
  const installation = readFileSync(join(storage, 'harv-matter-installation'), 'utf8')
  assert.deepEqual(registered.map(({ displayName, deviceType, UUID }) => [displayName, deviceType, UUID]), [
    ['Thermal Battery', types.HumiditySensor, 'tankCharge'],
    ['Tank Temp', types.TemperatureSensor, 'tankTemperature'],
    ['Water Flow', FlowSensorDevice, 'hotWaterFlowing'],
    ['Heat Call', types.ContactSensor, 'heatCallActive'],
    ['Heat Pump', types.ElectricalSensor, 'sanco2Running'],
  ].map(([name, type, key]) => [name, type, matter.uuid.generate('harv.matter:' + installation + ':' + key)]))
  const battery = registered[0].clusters
  assert.deepEqual(battery.relativeHumidityMeasurement, { minMeasuredValue: 0, maxMeasuredValue: 10000, measuredValue: 9630 })
  async function check(percent) {
    published = Promise.withResolvers()
    refresh()
    const result = await published.promise
    assert.equal(battery.bridgedDeviceBasicInformation.reachable, percent !== null)
    assert.equal(battery.relativeHumidityMeasurement.measuredValue, percent === null ? null : percent * 100)
    assert.equal(result.tankChargePct, percent)
    const { values } = JSON.parse(readFileSync(join(storage, 'harv-matter-readback.json'), 'utf8'))
    assert.deepEqual(Object.keys(values), ['Tank Temp', 'Water Flow', 'Heat Call', 'Heat Pump'])
  }
  await check(96.3)
  soc = null
  await state.refresh()
  assert.equal(state.read().meta.status, 'fresh')
  await check(null)
  soc = 0
  await state.refresh()
  await check(0)
  now += FRESHNESS_MS
  await check(0)
  now++
  await check(null)
})

test('the opt-in Matter-only platform publishes a fresh paused reading without HAP', { timeout: 15000 }, async t => {
  const { api, registered } = await mockMatter(t)
  t.mock.method(api, 'isHapEnabled', () => false)
  const platforms = new Map()
  api.on('registerPlatform', (name, Platform) => platforms.set(name, Platform))
  register(api)
  const { path } = loggerFixture(t, { rows: [{ time: Date.now(), charge: 100, mixed: 83 }] })
  const published = Promise.withResolvers()
  const log = {
    debug(line) {
      const entry = JSON.parse(line)
      if (entry.event === 'matter_readback' && entry.status === 'fresh') published.resolve(entry)
    },
    error(line) { published.reject(new Error(line)) },
    warn(line) { if (JSON.parse(line).event === 'poll_failure') published.reject(new Error(line)) },
  }
  const platform = 'HarvestPodMatter'
  const Platform = platforms.get(platform)
  const bridge = new Platform(log, { platform, dbPath: path, matter: { enabled: true } }, api)
  t.after(async () => { api.emit('shutdown'); await bridge.storageShutdown })
  bridge.start()
  assert.equal((await published.promise).tankChargePct, 100)
  assert.equal(registered[0].clusters.relativeHumidityMeasurement.measuredValue, 10000)
  assert.equal(registered[0].clusters.bridgedDeviceBasicInformation.reachable, true)
  assert.equal(api.matter.registerPlatformAccessories.mock.calls[0].arguments[1], platform)
})
