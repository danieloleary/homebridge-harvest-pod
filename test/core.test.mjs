import assert from 'node:assert/strict'
import { copyFileSync, existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import test from 'node:test'
import { FRESHNESS_MS, podState, siriState, transportFor } from '../packages/core/index.mjs'
import { mapNative } from '../packages/core/model.mjs'
import { fake, fixtureTime, iso, loggerFixture, scratch } from './support.mjs'

test('concurrent native refreshes share one set of local reads', async (t) => {
  const { host, pod } = await fake(t, { now: () => fixtureTime })
  const transport = transportFor({ host })
  const state = podState(transport, { now: () => fixtureTime })
  await Promise.all([state.refresh(), state.refresh()])
  assert.equal(state.read().meta.status, 'fresh')
  assert.deepEqual(pod.requests.map(({ method, path }) => [method, path]), [
    ['GET', '/api/installer-data'], ['GET', '/api/properties'],
    ['GET', '/get-system-profile'], ['GET', '/get-software-status'],
  ])
  assert.equal(state.read().observation.ThermalBattery.percent, 32)
  const { tank_state, time_to_full } = state.read().answers
  assert.equal(tank_state.capacitySource, 'pod_properties')
  assert.equal(time_to_full.gallons_to_full, Number((tank_state.capacityEquivalentGallons - 48.6).toFixed(2)))
  assert.deepEqual(await state.settings(), { ratePlan: 'Example TOU', reserve: null, intervals: null })
  assert.equal(state.read().software.rebootPending, false)
})

test('a denied snapshot with legacy settings stops after one plain GET', async () => {
  const requests = []
  const request = async (url, options) => {
    requests.push(options)
    return new Response(null, { status: 403 })
  }
  const legacy = { host: 'pod.local', labelPassword: crypto.randomUUID(), pollIntervalSeconds: 60 }
  await assert.rejects(transportFor(legacy, { request }).latest(), /HTTP 403/)
  assert.equal(requests[0]?.body, undefined)
  assert.equal(requests.length, 1)
  assert.equal(requests[0].method, 'GET')
  assert.equal(requests[0].credentials, 'omit')
  assert.deepEqual(requests[0].headers, { Accept: 'application/json' })
})

test('logger and native snapshots produce the same instruments', async (t) => {
  const { host } = await fake(t, { now: () => fixtureTime })
  const { path } = loggerFixture(t)
  const baseline = readFileSync(path)
  const logger = transportFor({ dbPath: path })
  const legacy = await logger.latest()
  const native = await transportFor({ host }).latest()
  for (const key of ['ThermalBattery', 'TankTemp', 'HotWaterTemp', 'WaterFlow', 'HeatCall', 'HeatPump']) {
    if (key === 'ThermalBattery') {
      assert.equal(native[key].percent, legacy[key].percent)
      assert.equal(native[key].equivalentGallons, legacy[key].equivalentGallons)
      assert.ok(native[key].capacityEquivalentGallons > 0)
      assert.equal(native[key].capacitySource, 'pod_properties')
      assert.equal(native[key].exactPercent, 100 * 48.6 / native[key].capacityEquivalentGallons)
      assert.equal(legacy[key].capacityEquivalentGallons, 218.96)
      assert.equal(legacy[key].capacitySource, 'default')
    } else assert.deepEqual(native[key], legacy[key])
  }
  assert.deepEqual(readFileSync(path), baseline)
  assert.equal((await logger.history(iso(fixtureTime), iso(fixtureTime + 1))).length, 1)
  assert.equal((await logger.history(iso(fixtureTime - 1), iso(fixtureTime))).length, 0)
})

test('all three logger reads see committed WAL rows and leave external files byte-for-byte intact', async (t) => {
  const liveDirectory = scratch(t)
  const { path, write } = loggerFixture(t, { directory: liveDirectory })
  const writer = new DatabaseSync(path)
  try {
    assert.equal(writer.prepare('PRAGMA journal_mode = WAL').get().journal_mode, 'wal')
    writer.exec('PRAGMA wal_autocheckpoint = 0;')
    const checkpointed = readFileSync(path)
    const withoutIndex = scratch(t)
    const detached = join(withoutIndex, 'fixture.db')
    const first = fixtureTime + 60_000
    const second = first + 60_000
    write({ time: first, draw: 1.25 }, writer)
    write({ time: second, charge: 74, mixed: 121 }, writer)

    // Only the WAL contains the new rows. The second source starts without
    // a shared-memory index, so a direct SQLite read would leave a sidecar.
    assert.deepEqual(readFileSync(path), checkpointed)
    copyFileSync(path, detached)
    copyFileSync(path + '-wal', detached + '-wal')
    assert.ok(existsSync(path + '-shm'))
    assert.equal(existsSync(detached + '-shm'), false)

    const contents = (directory) => readdirSync(directory).sort().map((name) =>
      [name, readFileSync(join(directory, name))],
    )
    for (const [source, directory] of [[path, liveDirectory], [detached, withoutIndex]]) {
      const baseline = contents(directory)
      const storagePath = scratch(t)
      const logger = transportFor({ dbPath: source }, { storagePath })
      const latest = await logger.latest()
      assert.equal(latest.time, second)
      assert.equal(latest.ThermalBattery.percent, 74)
      assert.equal(latest.HotWaterTemp.fahrenheit, 121)
      assert.deepEqual(contents(directory), baseline)

      const history = await logger.history(iso(first), iso(second + 1))
      assert.deepEqual(history.map(({ time }) => time), [first, second])
      assert.equal(history[0].WaterFlow.gallonsPerMinute, 1.25)
      assert.deepEqual(contents(directory), baseline)

      const flow = [...logger.flowBefore(iso(second))]
      assert.deepEqual(flow, [{ time: first, gpm: 1.25 }, { time: fixtureTime, gpm: 0 }])
      assert.deepEqual(contents(directory), baseline)
      assert.deepEqual(readdirSync(join(storagePath, 'homebridge-harvest-pod')), [])
    }
  } finally {
    writer.close()
  }
})

test('a legacy logger without protocol rows keeps zero readings and missing temperatures distinct', async (t) => {
  const { path } = loggerFixture(t, { protocol: false, rows: [{ power: 0, charge: 0, gallons: 0 }] })
  const result = await transportFor({ dbPath: path }).latest()
  assert.equal(result.ThermalBattery.percent, 0)
  assert.equal(result.HotWaterTemp.fahrenheit, null)
  assert.equal(result.HeatPump.running, false)
  assert.equal(result.WaterFlow.active, false)
  const absent = join(scratch(t), 'absent.db')
  await assert.rejects(transportFor({ dbPath: absent }).latest(), { code: 'logger_unavailable' })
  assert.equal(existsSync(absent), false)
})

test('freshness comes from observation time and survives duplicate polls and read failures', async (t) => {
  let clock = fixtureTime
  const { host, pod } = await fake(t, { now: () => clock })
  const state = podState(transportFor({ host }), { now: () => clock })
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
  assert.match(siriState(state.read()).sentence, /can't see a Thermal Battery reading/)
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
  assert.throws(() => transportFor({ host: 'example.invalid' }), { code: 'invalid_config' })
})

test('denied optional reads leave the open snapshot usable', async () => {
  const request = async (url) => url.pathname === '/api/installer-data'
    ? Response.json({ data: { snapshot: { TS: fixtureTime, DF1: 0 } } })
    : new Response(null, { status: 401 })
  const native = transportFor({ host: 'pod.local' }, { request })
  const sample = await native.latest()
  assert.equal(sample.WaterFlow.active, false)
  assert.equal(sample.ThermalBattery.percent, null)
  assert.equal(native.software(), null)
  assert.equal((await native.settings()).ratePlan, null)
})

test('native failures preserve safe diagnostics without exposing the host', async () => {
  const latest = (request) => transportFor({ host: 'pod.local' }, { request }).latest()
  await assert.rejects(latest(async () => new Response('invalid')), /returned invalid JSON/)
  await assert.rejects(latest(async () => {
    throw new DOMException('pod.local', 'TimeoutError')
  }), { code: 'network_error', message: 'Pod request timed out.' })
  await assert.rejects(latest(async () => {
    throw new Error('pod.local', { cause: { code: 'ECONNREFUSED' } })
  }), { code: 'network_error', message: 'Pod request failed (ECONNREFUSED).' })
})

test('transport setup rejects malformed settings with a safe error', () => {
  for (const config of [null, 'native', [], { transport: 'unexpected' }, { dbPath: '/invalid\0.db' }]) {
    assert.throws(() => transportFor(config), { code: 'invalid_config' })
  }
})
