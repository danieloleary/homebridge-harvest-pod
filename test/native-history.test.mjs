import assert from 'node:assert/strict'
import { readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import test from 'node:test'
import { FRESHNESS_MS, podState, transportFor } from '../packages/core/index.mjs'
import { mapNative } from '../packages/core/model.mjs'
import { HISTORY_BATCH_SIZE, HISTORY_MAX_ROWS, nativeHistory } from '../packages/core/native-history.mjs'
import { askTools } from '../packages/mcp/index.mjs'
import { familyTime, minute, openTankProperties, sampledEvening } from './fixtures/brain.mjs'
import { iso, scratch } from './support.mjs'

const host = 'pod.local'
const step = 5 * minute
const day = 86_400_000
const snapshot = (TS, SOC = 110, DF1 = 0) => ({
  snapshot: { TS, SOC, DF1, P1: 800, DF2: 0, CALL: 0 }, thermostat_call_mapping: { 0: 'OFF' },
})
const sample = (...args) => mapNative(snapshot(...args), openTankProperties.data)
function file(storage) {
  const directory = join(storage, 'homebridge-harvest-pod')
  return join(directory, readdirSync(directory).find(name => name.startsWith('native-')))
}

test('Native history rejects impossible dates and enforces a half-open 31-day window across offsets', t => {
  t.after(() => store.close())
  const store = nativeHistory(scratch(t), host)
  const start = Date.UTC(2026, 1, 1)
  const end = start + 31 * day
  const from = '2026-01-31T16:00:00-08:00'
  store.record(sample(start), start)
  store.record(sample(end - 1), end - 1)

  for (const [left, right] of [
    [null, iso(end)], [from, null], [from, iso(start)], [iso(end), from],
    ['2026-02-29T00:00:00Z', iso(end)], [from, '2026-02-30T00:00:00Z'],
    [from, '2026-02-01T24:00:00Z'], [from, '2026-02-02T00:00:00'],
  ]) {
    assert.throws(() => store.history(left, right), { code: 'invalid_range' })
  }
  assert.throws(() => store.history(from, iso(end + 1)), { code: 'history_limit' })
  assert.deepEqual(store.history(from, iso(end)), [sample(start), sample(end - 1)])
  store.record(sample(end), end)
  assert.deepEqual(store.history(from, iso(end)), [sample(end - 1)])
  assert.deepEqual(store.history(iso(end), iso(end + 1)), [sample(end)])
})

test('pending readings enforce global row and age caps even for narrow queries', t => {
  const storage = scratch(t)
  const store = nativeHistory(storage, host)
  for (let index = 0; index < HISTORY_MAX_ROWS; index++) {
    const time = familyTime + index * minute
    store.record(sample(time), time)
  }
  const next = familyTime + HISTORY_MAX_ROWS * minute
  store.record(sample(next), next)
  store.record(sample(next, 0), next)
  assert.deepEqual(store.history(iso(familyTime), iso(familyTime + 2 * minute)), [sample(familyTime + minute)])
  assert.deepEqual(store.history(iso(next), iso(next + step)), [sample(next, 0)])
  const later = next + 31 * day
  store.record(sample(later), next + step)
  assert.deepEqual(store.history(iso(next), iso(next + step)), [])
  assert.throws(() => store.record({ ...sample(later), extra: 'x'.repeat(4096) }, later), { code: 'history_unavailable' })
  store.close()
})

test('Native MCP uses saved evenings and the pending charge after restart, then ages from source', async t => {
  t.after(() => transport.close())
  const storagePath = scratch(t)
  const store = nativeHistory(storagePath, host)
  for (const days of [3, 2, 1]) {
    for (const { time, gallons, draw } of sampledEvening(days, 25)) {
      store.record(sample(time, gallons, draw), time)
    }
  }
  for (const index of [2, 1]) {
    const time = familyTime - index * step
    store.record(sample(time, 110 - index), time)
  }
  store.close()

  let clock = familyTime
  const now = () => clock
  const request = async url => {
    if (url.pathname === '/api/installer-data') return Response.json({ data: snapshot(familyTime) })
    if (url.pathname === '/api/properties') return Response.json(openTankProperties)
    return new Response(null, { status: 204 })
  }
  const transport = transportFor({ host }, { storagePath, retainSnapshot: true, request, now })
  const state = podState(transport, { now })
  await state.refresh()
  const ask = askTools(state, { now })
  assert.partialDeepStrictEqual(await ask('will_it_last'), {
    source: 'native', complete_evenings: 3, estimated_draw_gal: 25, lasts_to_next_charge: true,
  })
  assert.equal((await ask('time_to_full')).charge_gal_per_hour, 12)
  const range = { from: iso(familyTime - 2 * step), to: iso(familyTime + 1) }
  assert.equal((await ask('flow_events', range)).samples, 3)
  assert.equal((await ask('heat_pump_state', range)).runtime.runtimeSeconds, 600)
  clock += FRESHNESS_MS + 1
  assert.partialDeepStrictEqual(await ask('will_it_last'), {
    reason: 'stale', observedAt: iso(familyTime), lasts_to_next_charge: null,
  })
})

test('bad JSON, inconsistent measurements, oversized rows and a broken file fail closed', t => {
  const storage = scratch(t)
  const seed = nativeHistory(storage, host)
  const row = sample(familyTime)
  seed.record(row, familyTime)
  seed.close()
  const path = file(storage)
  for (const encoded of ['{', JSON.stringify(sample(familyTime + step)),
    JSON.stringify({ ...row, HeatPump: { running: false, watts: 800 } }), ' '.repeat(4096) + JSON.stringify(row)]) {
    const db = new DatabaseSync(path)
    db.prepare('UPDATE observations SET sample = ?').run(encoded)
    db.close()
    const store = nativeHistory(storage, host)
    assert.throws(() => store.history(iso(familyTime), iso(familyTime + step)), { code: 'history_unavailable' })
    store.close()
  }
  writeFileSync(path, 'broken fixture')
  const broken = nativeHistory(storage, host)
  assert.throws(() => broken.history(iso(familyTime), iso(familyTime + step)), { code: 'history_unavailable' })
  broken.close()
})

test('corrupt history withholds estimates while the Native tank stays fresh', async t => {
  t.after(() => transport.close())
  const storagePath = scratch(t)
  const store = nativeHistory(storagePath, host)
  store.record(sample(familyTime - step), familyTime - step)
  store.close()
  const db = new DatabaseSync(file(storagePath))
  db.exec("UPDATE observations SET sample = 'canary-invalid'")
  db.close()
  const now = () => familyTime
  const transport = transportFor({ host }, { storagePath, retainSnapshot: true, now })
  const logs = []
  const state = podState({ ...transport, latest: async () => sample(familyTime) },
    { now, onEvent: (...args) => logs.push(args) })
  await state.refresh()
  const ask = askTools(state, { now })
  assert.equal((await ask('tank_state')).status, 'fresh')
  const range = { from: iso(familyTime - step), to: iso(familyTime + 1) }
  for (const [name, args] of Object.entries({ will_it_last: {}, time_to_full: {}, flow_events: range, leak_watch: range })) {
    const result = await ask(name, args)
    assert.equal(result.reason, 'history_unavailable')
    assert.doesNotMatch(result.sentence, /logger|canary-invalid/)
  }
  assert.ok(logs.some(([level, event]) => level === 'warn' && event === 'history_read_failed'))
  assert.doesNotMatch(JSON.stringify(logs), /canary-invalid|pod\.local/)
})

test('a Native correction revises refill history without advancing the source clock', async t => {
  const storage = scratch(t)
  const store = nativeHistory(storage, host)
  const now = () => familyTime
  let gallons = 110
  const state = podState({ source: 'native', ...store, latest: async () => sample(familyTime, gallons) }, { now })
  store.record(sample(familyTime - 2 * step, 108), familyTime - 2 * step)
  store.record(sample(familyTime - step, 109), familyTime - step)
  await state.refresh()
  const ask = askTools(state, { now })
  assert.equal((await ask('time_to_full')).charge_gal_per_hour, 12)
  gallons = 111
  await state.refresh()
  assert.partialDeepStrictEqual(await ask('time_to_full'), {
    observedAt: iso(familyTime), charge_gal_per_hour: 18, charging_episodes: 1,
  })
  store.close()
})

test('an incompatible database page size cannot bypass the byte budget', t => {
  const storage = scratch(t)
  const store = nativeHistory(storage, host)
  store.record(sample(familyTime), familyTime)
  store.close()
  const db = new DatabaseSync(file(storage))
  db.exec('PRAGMA page_size = 8192; VACUUM')
  db.close()
  const reopened = nativeHistory(storage, host)
  assert.throws(() => reopened.history(iso(familyTime), iso(familyTime + step)), { code: 'history_unavailable' })
  reopened.close()
})


test('during a write cooldown Native history keeps only the newest pending batch and persists it on retry', t => {
  const storage = scratch(t)
  const seed = nativeHistory(storage, host)
  seed.record(sample(familyTime), familyTime)
  seed.close()
  const db = new DatabaseSync(file(storage))
  t.after(() => db.close())
  db.exec("CREATE TRIGGER reject_fixture BEFORE INSERT ON observations BEGIN SELECT RAISE(ABORT, 'fixture write denied'); END")
  const store = nativeHistory(storage, host)
  t.after(() => store.close())
  const rows = Array.from({ length: HISTORY_BATCH_SIZE + 2 }, (_, i) => sample(familyTime + (i + 1) * minute))
  for (const row of rows.slice(0, HISTORY_BATCH_SIZE - 1)) store.record(row, row.time)
  const failed = rows[HISTORY_BATCH_SIZE - 1]
  assert.throws(() => store.record(failed, failed.time), { code: 'ERR_SQLITE_ERROR' })
  db.exec('DROP TRIGGER reject_fixture')
  const next = rows.at(-2)
  assert.equal(store.record(next, failed.time + 3_600_000 - 1), 0)
  const range = [iso(rows[0].time), iso(rows.at(-1).time + 1)]
  assert.deepEqual(store.history(...range), rows.slice(1, -1))
  assert.equal(store.record(rows.at(-1), failed.time + 3_600_000), 1)
  assert.deepEqual(store.history(...range), rows.slice(2))
  const reopened = nativeHistory(storage, host)
  t.after(() => reopened.close())
  assert.deepEqual(reopened.history(...range), rows.slice(2))
})

test('a failed Native batch rolls back all writes and retries after the write cooldown', t => {
  const storage = scratch(t)
  const seed = nativeHistory(storage, host)
  seed.record(sample(familyTime), familyTime)
  seed.close()
  const db = new DatabaseSync(file(storage))
  t.after(() => db.close())
  const rejectedTime = familyTime + 2 * step
  db.exec(`CREATE TRIGGER reject_fixture BEFORE INSERT ON observations
    WHEN NEW.time = ${rejectedTime} BEGIN SELECT RAISE(ABORT, 'fixture write denied'); END`)
  const store = nativeHistory(storage, host)
  t.after(() => store.close())
  const first = sample(familyTime + step)
  const rejected = sample(rejectedTime)
  const failureTime = first.time + 3_600_000
  assert.equal(store.record(first, first.time), 0)
  assert.throws(() => store.record(rejected, failureTime), { code: 'ERR_SQLITE_ERROR' })
  const diskTimes = () => db.prepare('SELECT time FROM observations ORDER BY time').all().map(row => row.time)
  assert.deepEqual(diskTimes(), [familyTime])
  assert.deepEqual(store.history(iso(first.time), iso(rejected.time + 1)), [first, rejected])
  db.exec('DROP TRIGGER reject_fixture')
  const third = sample(rejectedTime + step)
  assert.equal(store.record(third, failureTime + 3_599_999), 0)
  assert.deepEqual(diskTimes(), [familyTime])
  const fourth = sample(third.time + step)
  assert.equal(store.record(fourth, failureTime + 3_600_000), 1)
  assert.deepEqual(diskTimes(), [familyTime, first.time, rejected.time, third.time, fourth.time])
})
