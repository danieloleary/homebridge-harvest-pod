import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { FRESHNESS_MS, podState, siriState, transportFor } from '../packages/core/index.mjs'
import { mapNative } from '../packages/core/model.mjs'
import { syntheticLabel } from '../packages/fake-pod/server.mjs'
import { fake, fixtureTime, iso, loggerFixture, scratch } from './support.mjs'

test('native owner login uses one session and renews it once after expiry', async (t) => {
  const { host, pod } = await fake(t, { authenticated: true, now: () => fixtureTime })
  const transport = transportFor({ host, labelPassword: syntheticLabel })
  const state = podState(transport, { now: () => fixtureTime })
  await Promise.all([state.refresh(), state.refresh()])
  assert.equal(pod.loginCount, 1)
  assert.equal(state.read().meta.status, 'fresh')
  assert.deepEqual(pod.requests.map(({ method, path }) => [method, path]), [
    ['POST', '/api/installer-login'], ['GET', '/api/installer-data'], ['GET', '/api/properties'],
    ['GET', '/get-system-profile'], ['GET', '/get-software-status'],
  ])
  assert.ok(pod.requests.every(({ mode }) => mode === '5'))
  pod.expire()
  await state.refresh()
  assert.equal(pod.loginCount, 2)
  assert.equal(state.read().observation.ThermalBattery.percent, 32)
  assert.deepEqual(await state.settings(), { ratePlan: 'Example TOU', reserve: null, intervals: null })
  assert.equal(state.read().software.rebootPending, false)
})

test('an open telemetry route cannot stand in for authenticated onboarding', async (t) => {
  const { host, pod } = await fake(t, { authenticated: true, sessionless: true })
  const transport = transportFor({ host, labelPassword: syntheticLabel })
  await assert.rejects(transport.latest(), { code: 'auth_contract' })
  assert.equal(pod.requests.length, 1)
})

test('logger and authenticated native snapshots produce the same instruments', async (t) => {
  const { host } = await fake(t, { authenticated: true, now: () => fixtureTime })
  const { path } = loggerFixture(t)
  const baseline = readFileSync(path)
  const logger = transportFor({ dbPath: path })
  const legacy = await logger.latest()
  const native = await transportFor({ host, labelPassword: syntheticLabel }).latest()
  for (const key of ['ThermalBattery', 'TankTemp', 'HotWaterTemp', 'WaterFlow', 'HeatCall', 'HeatPump']) {
    if (key === 'ThermalBattery') {
      assert.equal(native[key].percent, legacy[key].percent)
      assert.equal(native[key].equivalentGallons, legacy[key].equivalentGallons)
      assert.ok(native[key].capacityEquivalentGallons > 0)
      assert.equal(legacy[key].capacityEquivalentGallons, null)
    } else assert.deepEqual(native[key], legacy[key])
  }
  assert.deepEqual(readFileSync(path), baseline)
  assert.equal((await logger.history(iso(fixtureTime), iso(fixtureTime + 1))).length, 1)
  assert.equal((await logger.history(iso(fixtureTime - 1), iso(fixtureTime))).length, 0)
})

test('a legacy logger without protocol rows keeps zero readings and missing temperatures distinct', async (t) => {
  const { path } = loggerFixture(t, { protocol: false, rows: [{ power: 0, charge: 0, gallons: 0 }] })
  const result = await transportFor({ dbPath: path }).latest()
  assert.equal(result.ThermalBattery.percent, 0)
  assert.equal(result.HotWaterTemp.fahrenheit, null)
  assert.equal(result.HeatPump.running, false)
  assert.equal(result.WaterFlow.active, false)
  const absent = join(scratch(t), 'absent.db')
  await assert.rejects(transportFor({ dbPath: absent }).latest(), { code: 'ERR_SQLITE_ERROR' })
  assert.equal(existsSync(absent), false)
})

test('freshness comes from observation time and survives duplicate polls and read failures', async (t) => {
  let clock = fixtureTime
  const { host, pod } = await fake(t, { authenticated: true, now: () => clock })
  const state = podState(transportFor({ host, labelPassword: syntheticLabel }), { now: () => clock })
  await state.refresh()
  clock += FRESHNESS_MS
  await state.refresh()
  assert.equal(state.read().meta.status, 'fresh')
  clock++
  assert.equal(state.read().meta.status, 'stale')
  pod.drop(true)
  await state.refresh()
  assert.equal(state.read().reachable, false)
  assert.equal(state.read().meta.observedAt, iso(fixtureTime))
  assert.match(siriState(state.read()).sentence, /last Thermal Battery reading/)
  pod.drop(false)
  pod.observe({ TS: clock - 1, SOC: 0, P1: 0 })
  await state.refresh()
  assert.equal(state.read().meta.status, 'fresh')
  assert.equal(siriState(state.read()).tank_charge_pct, 0)
})

test('missing sensor, invalid timestamp and unknown property data never become false measurements', () => {
  const partial = mapNative({ snapshot: { TS: fixtureTime, DF1: 0, SOC: 0, P1: 0 } }, null)
  assert.equal(partial.HotWaterTemp.fahrenheit, null)
  assert.equal(partial.WaterFlow.active, false)
  assert.equal(partial.ThermalBattery.equivalentGallons, 0)
  assert.equal(partial.ThermalBattery.percent, null)
  assert.equal(partial.HeatCall.active, null)
  assert.throws(() => mapNative({ snapshot: { TS: null } }), { code: 'api_drift' })
  assert.throws(() => transportFor({ host: 'example.invalid', labelPassword: syntheticLabel }), { code: 'invalid_config' })
})
