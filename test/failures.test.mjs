import assert from 'node:assert/strict'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import test from 'node:test'
import { CLOCK_SKEW_MS, podState, transportFor } from '../packages/core/index.mjs'
import { askTools } from '../packages/mcp/index.mjs'
import { familyTime, minute } from './fixtures/brain.mjs'
import { iso, loggerFixture, scratch } from './support.mjs'

const now = () => familyTime

test('logger health distinguishes absent, corrupt and misconfigured inputs without exposing the path', async (t) => {
  const directory = scratch(t)
  const dbPath = join(directory, 'missing.db')
  const state = podState(transportFor({ dbPath }), { now })
  const ask = askTools(state, { now })
  async function failure(code) {
    await state.refresh()
    const health = await ask('system_health')
    assert.partialDeepStrictEqual(health, {
      status: 'unavailable', loggerReadable: false, podReachable: null, failure: { code },
    })
    assert.ok(!health.failure.message.includes(directory))
    assert.equal((await ask('tank_state')).availability, 'unavailable')
  }
  await failure('logger_unavailable')
  assert.equal(existsSync(dbPath), false)
  writeFileSync(dbPath, 'invalid database contents')
  await failure('sqlite_error')
  mkdirSync(dbPath + '-wal')
  await failure('logger_unreadable')
})

test('bad logger timestamps keep the prior source age and malformed optional JSON loses only temperatures', async (t) => {
  const { path, write } = loggerFixture(t, { rows: [{ time: familyTime - minute, gallons: 50 }] })
  const state = podState(transportFor({ dbPath: path }), { now })
  const initial = await state.refresh()
  assert.equal(initial.answers.tank_state.equivalentGallons, 50)
  const db = new DatabaseSync(path)
  t.after(() => db.close())
  db.exec("INSERT INTO pod_status (timestamp, tank_gal) VALUES ('invalid', 999)")
  const failed = await state.refresh()
  assert.equal(failed.failure.code, 'api_drift')
  assert.equal(failed.observation, null)
  assert.partialDeepStrictEqual(failed.answers.tank_state, { availability: 'unavailable' })
  assert.partialDeepStrictEqual(failed.meta, {
    status: 'unavailable', observedAt: initial.meta.observedAt, ageSeconds: 60,
  })
  db.exec("DELETE FROM pod_status WHERE timestamp = 'invalid'")
  write({ time: familyTime, gallons: 0, draw: 0 })
  db.exec("UPDATE pod_protocol_status SET snapshot_json = '{'")
  const recovered = await state.refresh()
  assert.equal(recovered.failure, null)
  assert.partialDeepStrictEqual(recovered.answers.tank_state, {
    equivalentGallons: 0, tank_temp_f: null, hot_water_temp_f: null,
  })
  assert.equal(recovered.answers.hot_water_running.in_use, false)
})

test('a failed worker draw falls back to distinct observed samples without extending a duplicate', async t => {
  const { path, write } = loggerFixture(t, { rows: [{ time: familyTime - minute, draw: 2 }] })
  const transport = transportFor({ dbPath: path }, { storagePath: scratch(t), retainSnapshot: true })
  t.after(() => transport.close())
  const state = podState({ ...transport, draw: async () => { throw new Error('worker unavailable') } }, { now })
  const first = await state.refresh()
  assert.partialDeepStrictEqual(first.answers.shower_in_progress, {
    in_use: true, flow_samples: 1, sustained: false, approximate_gallons: null,
  })
  write({ time: familyTime, draw: 1 })
  for (let poll = 0; poll < 2; poll++) {
    const settled = await state.refresh()
    assert.equal(settled.meta.status, 'fresh')
    assert.partialDeepStrictEqual(settled.answers.shower_in_progress, {
      in_use: true, flow_samples: 2, sustained: true, draw_started_at: iso(familyTime - minute),
      minutes_so_far: 1, approximate_gallons: 2, likely_shower: false, likely_bath: false,
    })
  }
})

test('unreadable history keeps current flow but cannot establish a shower, trend or forecast', async (t) => {
  const { path } = loggerFixture(t, { rows: [{ time: familyTime, draw: 2 }] })
  const transport = transportFor({ dbPath: path })
  // Simulate storage disappearing after the latest snapshot was read.
  const state = podState({
    ...transport,
    async history() { throw new Error('history unavailable') },
    flowBefore() { throw new Error('history unavailable') },
  }, { now })
  await state.refresh()
  const ask = askTools(state, { now })
  assert.partialDeepStrictEqual(await ask('tank_state'), { status: 'fresh', equivalentGallons: 48.6, trend: null })
  assert.partialDeepStrictEqual(await ask('shower_in_progress'), {
    in_use: true, flow_samples: 1, sustained: false, approximate_gallons: null,
  })
  // A failed read is different from a successful read with too few samples.
  const forecast = await ask('will_it_last')
  assert.equal(forecast.reason, 'history_unavailable')
  assert.equal(forecast.estimated_draw_gal, null)
  assert.equal(forecast.lasts_to_next_charge, null)
  const refill = await ask('time_to_full')
  assert.equal(refill.reason, 'history_unavailable')
  assert.equal(refill.minutes_to_full, null)
  const schedule = await ask('schedule_read')
  assert.equal(schedule.last_charge_start, null)
  assert.equal(schedule.caveats.find(c => c.field === 'last_charge_start')?.reason, 'history_unavailable')
})

test('history limits reject excessive spans and dense samples instead of returning truncated draws', async (t) => {
  const { path } = loggerFixture(t, { protocol: false, rows: [] })
  const ask = askTools(podState(transportFor({ dbPath: path }), { now }), { now })
  const from = iso(familyTime)
  const day = 24 * 60 * minute
  const range = { from, to: iso(familyTime + 31 * day) }
  assert.equal((await ask('flow_events', range)).samples, 0)
  await assert.rejects(ask('flow_events', { from, to: iso(familyTime + 31 * day + 1) }), { code: 'history_limit' })
  const db = new DatabaseSync(path)
  t.after(() => db.close())
  db.exec(`WITH RECURSIVE ticks(i) AS (VALUES(0) UNION ALL SELECT i + 1 FROM ticks WHERE i < 50000)
    INSERT INTO pod_status(timestamp, hot_water_gpm)
    SELECT strftime('%Y-%m-%dT%H:%M:%fZ', '${from}', '+' || i || ' seconds'), 1 FROM ticks`)
  await assert.rejects(ask('flow_events', range), { code: 'history_limit' })
})

test('native clock drift cannot replace a valid reading and recovery clears the warning', async () => {
  let snapshot = { TS: familyTime + CLOCK_SKEW_MS, SOC: 40 }
  const request = async url => url.pathname === '/api/installer-data'
    ? Response.json({ data: { snapshot } })
    : url.pathname === '/api/properties' ? Response.json({ data: { tank: { primary: { volume: 119 } } } })
      : new Response(null, { status: 204 })
  const state = podState(transportFor({ host: 'pod.local' }, { request }), { now })
  const initial = await state.refresh()
  assert.equal(initial.meta.ageSeconds, 0)
  assert.equal(initial.answers.tank_state.equivalentGallons, 40)
  for (const invalid of [{ SOC: 99 }, { TS: familyTime + CLOCK_SKEW_MS + 1, SOC: 99 }]) {
    snapshot = invalid
    const failed = await state.refresh()
    assert.equal(failed.failure.code, 'api_drift')
    assert.equal(failed.meta.observedAt, initial.meta.observedAt)
    assert.equal(failed.meta.status, 'unavailable')
    assert.equal(failed.observation, null)
    assert.equal(failed.answers.tank_state.equivalentGallons, undefined)
  }
  snapshot = { TS: familyTime + CLOCK_SKEW_MS, SOC: 42 }
  const result = await state.refresh()
  assert.equal(result.failure, null)
  assert.equal(result.answers.tank_state.equivalentGallons, 42)
})

test('native transport reports safe errors for oversized, interrupted and failed reads', async () => {
  const cases = [
    [() => new Response('x'.repeat(512 * 1024 + 1)), 'api_drift', '/api/installer-data response exceeded the size limit.'],
    [() => new Response(new ReadableStream({
      start(controller) {
        controller.error(Object.assign(new Error('private stream detail'), { code: 'ECONNRESET' }))
      },
    })), 'network_error', 'Pod request failed (ECONNRESET).'],
    [() => { throw new Error('private address', { cause: { code: 'private detail' } }) },
      'network_error', 'Pod request failed.'],
  ]
  for (const [request, code, message] of cases) {
    const state = podState(transportFor({ host: 'pod.local' }, { request }), { now })
    await state.refresh()
    const health = await askTools(state, { now })('system_health')
    assert.equal(health.podReachable, false)
    assert.deepEqual(health.failure, { code, message })
    assert.equal(health.status, 'unavailable')
  }
})
