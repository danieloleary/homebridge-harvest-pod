import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import hap from '@homebridge/hap-nodejs'
import { parse } from 'yaml'
import { thermalReading, REFERENCE_CAPACITY, usableHeat, fullUses } from '../docs/assets/thermal.mjs'
import { podState, siriState, transportFor } from '../packages/core/index.mjs'
import { mapNative, mapLogger } from '../packages/core/model.mjs'
import { decodeNativeObservation } from '../packages/core/native-history.mjs'
import { temperatureSafety } from '../packages/core/temperature-safety.mjs'
import { glance } from '../packages/homebridge/pwa.mjs'
import { configureAccessories } from '../packages/homebridge/accessories.mjs'
import { askTools } from '../packages/mcp/index.mjs'
import { fixtureTime, iso, loggerFixture } from './support.mjs'

const properties = { tank: { primary: { volume: 119 } } }

// Replay the requested shapes using invented source times and no household
// identifiers. Both-cool and genuinely hot cases are synthetic reconstructions.
for (const scenario of [
  { name: 'both-cool replay', gallons: 218.9, percent: 100, top: null, T1: 85, T10: 83, paused: true },
  { name: 'mixed-probe replay', gallons: 210.8, percent: 96.3, top: 146.7, T1: 104.4, T10: 83.9, paused: true },
  { name: 'genuinely hot replay', gallons: 218.9, percent: 100, top: 147, T1: 145, T10: 119, paused: false },
]) {
  test(`one thermal decoder controls site data and both transports: ${scenario.name}`, async t => {
    const { gallons, percent, top, T1, T10, paused } = scenario
    const siteReading = thermalReading({ gallons, capacity: REFERENCE_CAPACITY, reportedPercent: percent,
      tankTop: top, supplyProbe: T1, pipeProbe: T10 })
    assert.partialDeepStrictEqual(siteReading, { percent, equivalentGallons: gallons, topF: top, deliveryF: null,
      evidence: { T1, T10 }, estimatesPaused: paused })
    const native = mapNative({ snapshot: { TS: fixtureTime, SOC: gallons, T4: top, T1, T10, DF1: 0, P1: 0 } }, properties)
    const { path } = loggerFixture(t, { rows: [{ gallons, rawGallons: gallons, charge: percent, tank: top, supply: T1, mixed: T10, power: 0 }] })
    const before = readFileSync(path)
    const logger = await transportFor({ dbPath: path }).latest()
    assert.deepEqual(readFileSync(path), before)
    for (const observation of [native, logger]) {
      let now = fixtureTime
      const state = podState({ source: observation.source, latest: async () => observation }, { now: () => now })
      await state.refresh()
      const ask = askTools(state)
      const tank = await ask('tank_state')
      const expectedBudget = paused ? null : 158.9
      assert.partialDeepStrictEqual(tank, { percent, equivalentGallons: gallons, exactPercent: siteReading.exactPercent,
        tank_temp_f: top, hot_water_temp_f: null, t1_probe_f: T1, t10_probe_f: T10, gallons_above_reserve: expectedBudget })
      const showers = paused ? null : 15
      const baths = paused ? null : 5
      assert.equal(usableHeat(siteReading.equivalentGallons, 60, siteReading.estimatesPaused), expectedBudget)
      assert.equal(fullUses(expectedBudget, 10), showers)
      assert.equal(fullUses(expectedBudget, 30), baths)
      assert.partialDeepStrictEqual(await ask('showers_available'), { showers_available: showers, baths_available: baths })
      assert.partialDeepStrictEqual(glance(state.read()), { percent, gallons, tankF: top, mixedF: null, t1F: T1, t10F: T10, showers, baths, refillMinutes: paused ? null : 0 })
      assert.partialDeepStrictEqual(siriState(state.read()), { tank_charge_pct: percent, tank_gal: gallons, tank_temp_f: top, hot_water_temp_f: null })
      if (paused) {
        for (const [name, args] of [['tank_state', {}], ['showers_available', {}], ['will_it_last', {}], ['time_to_full', {}], ['hot_water_now', {}], ['system_health', {}], ['laundry_ok', { hotGallons: 5 }]]) {
          assert.match((await ask(name, args)).sentence, /conflicts.*estimates are paused/, name)
        }
      } else assert.equal(tank.thermalNotice, undefined)
      now += 1_801_000
      assert.equal((await ask('tank_state')).status, 'stale')
      assert.equal((await ask('showers_available')).showers_available, null)
    }
  })
}

test('capped SOC and conflict boundaries are independent of pipe order and rounding', () => {
  const sample = (gallons, reportedPercent, probes = {}) => thermalReading({ gallons, reportedPercent, capacity: 218.96, ...probes })
  assert.partialDeepStrictEqual(sample(260, 100), { equivalentGallons: 218.9, percent: 100, estimatesPaused: false })
  assert.match(sample(260, 100).notice, /capacity limit/)
  assert.partialDeepStrictEqual(sample(438, 100), { equivalentGallons: null, percent: null })
  assert.partialDeepStrictEqual(sample(-1, 110), { equivalentGallons: null, percent: null })
  assert.partialDeepStrictEqual(sample(0, 99), { equivalentGallons: 0, percent: 0, estimatesPaused: true })
  assert.match(sample(0, 99).notice, /charge and stored heat disagree/)
  assert.equal(sample(218.9, 99).estimatesPaused, false)
  assert.equal(sample(218.9, 98.99).estimatesPaused, true)
  assert.equal(sample(218.9, 100, { tankTop: 145, supplyProbe: 100, pipeProbe: 100 }).estimatesPaused, false)
  assert.equal(sample(218.9, 100, { tankTop: 145, supplyProbe: 99.9 }).estimatesPaused, true)
  assert.equal(sample(218.9, 100, { tankTop: 109.9 }).estimatesPaused, true)
  assert.equal(sample(200, 91.4, { tankTop: 145, pipeProbe: 80 }).estimatesPaused, false)
  assert.equal(sample(218.9, 100, { tankTop: 145, pipeProbe: 250.1 }).evidence.T10, null)
  assert.equal(mapLogger({ timestamp: iso(fixtureTime), tank_charge_pct: 100 }).ThermalBattery.percent, null)
  const missingCapacity = mapNative({ snapshot: { TS: fixtureTime, SOC: 150 } })
  assert.partialDeepStrictEqual(missingCapacity.ThermalBattery, { equivalentGallons: null, percent: null })
  assert.equal(missingCapacity.thermalEvidence.socGallons, 150)
  assert.match(missingCapacity.thermalNotice, /Nominal capacity is unavailable/)
  assert.equal(mapNative({ snapshot: { TS: fixtureTime, SOC: 100 } }, { tank: { primary: { volume: 83 } } }).ThermalBattery.capacityEquivalentGallons, 152.7)
})

test('legacy Native archive values are validated and corrected on read', () => {
  const modern = mapNative({ snapshot: { TS: fixtureTime, SOC: 260, T1: 145, T10: 119, DF1: 0, P1: 0 } }, properties)
  const { thermalEvidence, thermalNotice, estimatesPaused, ...legacy } = modern
  legacy.ThermalBattery = { percent: 100, exactPercent: 100, equivalentGallons: 260, capacityEquivalentGallons: 218.96, capacitySource: 'pod_properties' }
  legacy.TankTemp = { fahrenheit: 145 }
  legacy.HotWaterTemp = { fahrenheit: 119 }
  const corrected = decodeNativeObservation(fixtureTime, legacy)
  assert.deepEqual(corrected, modern)
  assert.equal(corrected.TankTemp.fahrenheit, null)
  assert.equal(corrected.HotWaterTemp.fahrenheit, null)
  assert.throws(() => decodeNativeObservation(fixtureTime, { ...legacy, ThermalBattery: { ...legacy.ThermalBattery, percent: 90 } }), /Invalid Native observation/)
  assert.deepEqual(decodeNativeObservation(fixtureTime, corrected), corrected)
})

test('verified temperature comparisons still use their own thresholds', () => {
  assert.equal(temperatureSafety({ status: 'fresh' }, 140, 120, 'F').mixed_above_ceiling, false)
  assert.equal(temperatureSafety({ status: 'fresh' }, 140.01, 120.01, 'F').mixed_above_ceiling, true)
  assert.equal(temperatureSafety({ status: 'stale' }, 140, 125, 'F').mixed_above_ceiling, null)
})

test('both HomeKit batteries report measured charge while cool pipes pause estimates', async () => {
  const observation = mapNative({ snapshot: { TS: fixtureTime, SOC: 210.8, T4: 146.7, T1: 104.4, T10: 83.9 } }, properties)
  assert.equal(observation.estimatesPaused, true)
  const state = podState({ source: 'native', latest: async () => observation }, { now: () => fixtureTime })
  await state.refresh()
  const accessories = []
  const api = { hap, platformAccessory: hap.Accessory, registerPlatformAccessories: (_, __, created) => accessories.push(...created) }
  configureAccessories({ api, cache: new Map(), state, plugin: 'synthetic', platform: 'Harv' })
  const get = (name, type, characteristic) => accessories.find(item => item.displayName === name)
    .getService(hap.Service[type]).getCharacteristic(hap.Characteristic[characteristic]).handleGetRequest()
  for (const name of ['Thermal Battery', 'Tank Temp']) {
    assert.equal(await get(name, 'Battery', 'BatteryLevel'), 96)
    assert.equal(await get(name, 'Battery', 'StatusLowBattery'), 0)
  }
  assert.ok(Math.abs(await get('Tank Temp', 'TemperatureSensor', 'CurrentTemperature') - 63.7) < 1e-9)
  assert.equal(observation.HotWaterTemp.fahrenheit, null)
})

test('CI targets main and only verification has a weekly schedule', () => {
  for (const name of ['verify.yml', 'codeql.yml', 'dependency-review.yml']) {
    const workflow = parse(readFileSync(new URL('../.github/workflows/' + name, import.meta.url), 'utf8'))
    if (name === 'verify.yml') {
      assert.deepEqual(workflow.on.schedule, [{ cron: '17 6 * * 1' }])
      delete workflow.on.schedule
    }
    assert.deepEqual(workflow.on, name === 'dependency-review.yml'
      ? { pull_request: { branches: ['main'] } }
      : { push: { branches: ['main'] }, pull_request: { branches: ['main'] } })
  }
})
