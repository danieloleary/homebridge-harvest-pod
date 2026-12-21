import assert from 'node:assert/strict'
import test from 'node:test'
import { DatabaseSync } from 'node:sqlite'
import { podState, siriState, transportFor } from '../packages/core/index.mjs'
import { mapLogger, mapNative } from '../packages/core/model.mjs'
import { nativeHistory } from '../packages/core/native-history.mjs'
import { glance } from '../packages/homebridge/pwa.mjs'
import { fixtureTime as start, iso, loggerFixture, scratch } from './support.mjs'

// Invented readings with hand-written expected outcomes, independent of
// the simulator and its inverse conversions. No household captures.
const tank = { primary: { volume: 119 }, hot_water_reserve_gal: 60 }
const probe = label => ({ label, unit: 'F' })
const sensors = { T1: probe('Tank supply'), T2: probe('Cold inlet'), T3: probe('Hydronic return'),
  T8: probe('Tank top'), T9: probe('Mixed hot water'), T10: probe('private canary') }
const snapshot = { TS: start, T1: 130, T2: 50, T3: 100, T8: 151, T9: 114, T10: 170,
  SOC: 110, DF1: 2, DF2: 0, P1: 0 }
const native = (fields, layout = sensors) => mapNative({ snapshot: { ...snapshot, ...fields } }, { tank, sensors: layout }, '9.9.9')
const logger = (tank_gal, tank_charge_pct) => mapLogger({ timestamp: iso(start), tank_gal, tank_charge_pct, sanco2_w: 0 })
async function read(sample) {
  return podState({ source: sample.source, latest: async () => sample }, { now: () => start }).refresh()
}

test('top is a position, independent of hottest probe, supply mixing and firmware', async t => {
  const sample = native()
  assert.equal(sample.WaterFlow.gallonsPerMinute, 2.5)
  const { path } = loggerFixture(t)
  const db = new DatabaseSync(path)
  db.prepare('UPDATE pod_protocol_status SET snapshot_json = ?').run(JSON.stringify({ ...snapshot, sensors }))
  db.close()
  for (const item of [sample, await transportFor({ dbPath: path }).latest()]) {
    const state = await read(item)
    assert.equal(item.TankTemp.fahrenheit, 151)
    assert.equal(item.HotWaterTemp.fahrenheit, 114)
    assert.equal(siriState(state).tank_point, 'top')
    assert.equal(glance(state).tankF, 151)
    assert.doesNotMatch(JSON.stringify(state), /private canary/)
  }
  for (const layout of [null, [], {}, { ...sensors, T7: probe('Tank top') },
    { ...sensors, T8: { label: 'Tank top', unit: 'C' } },
    { ...sensors, T8: { ...probe('Tank top'), installed: false } }]) {
    assert.equal(native({}, layout).TankTemp.fahrenheit, null)
  }
  const conflicting = mapNative({ snapshot: { ...snapshot, T7: 151 }, sensors },
    { tank, sensors: { T7: probe('Tank top'), T9: probe('Mixed hot water') } })
  assert.equal(conflicting.TankTemp.fahrenheit, null)
  assert.equal(conflicting.HotWaterTemp.fahrenheit, 114)
  assert.equal(native({ T9: null }).HotWaterTemp.fahrenheit, null)
  assert.equal(native({ T8: 0 }).TankTemp.fahrenheit, 0)
  assert.equal(mapNative({ snapshot }, { tank }, '9.9.9').TankTemp.fahrenheit, null)
  for (const version of ['2.5.21', '2.5.22', null]) {
    const state = await read(mapNative({ snapshot }, { tank }, version))
    assert.equal(siriState(state).tank_point, 'supply')
    assert.equal(glance(state).tankF, 130)
  }
})

test('disagreement blocks dependent answers and survives a mixed history span', async t => {
  t.after(() => store.close())
  const store = nativeHistory(scratch(t), 'fixture.local')
  const legacy = mapNative({ snapshot: { ...snapshot, SOC: 260, T1: 80 } }, { tank })
  delete legacy.ThermalBattery.chargeIssue
  store.record(legacy, start)
  const cold = native({ TS: start + 1, T8: 90, SOC: 215 })
  const bad = native({ TS: start + 2, SOC: 438 })
  for (const row of [cold, bad]) {
    const { answers } = await read(row)
    assert.equal(answers.tank_state.percent, null)
    assert.equal(answers.time_to_full.minutes_to_full, null)
    assert.equal(answers.showers_available.showers_available, null)
    assert.equal(answers.will_it_last.lasts_to_next_charge, null)
    assert.equal(answers.tank_state.hot_water_temp_f, 114)
    store.record(row, start)
  }
  assert.deepEqual(store.history(iso(start), iso(start + 3)).map(x => x.ThermalBattery.chargeIssue),
    ['above_nominal', 'temperature_disagreement', 'rejected'])
})

test('logger conflicts, percent alone and native decision boundaries', async () => {
  for (const [gal, pct] of [[50, 33], [220, 75], [null, 98], [null, 99.5]]) {
    const state = await read(logger(gal, pct))
    assert.equal(state.answers.tank_state.percent, Math.round(pct))
    assert.equal(state.answers.time_to_full.charge_percent, pct)
    assert.equal(state.answers.time_to_full.minutes_to_full, null)
    assert.equal(state.answers.tank_state.equivalentGallons, gal)
    assert.equal(siriState(state).tank_charge_pct, glance(state).percent)
  }
  assert.equal(logger(500, null).ThermalBattery.equivalentGallons, null)
  assert.equal(logger(50, -1).ThermalBattery.chargeIssue, 'invalid_percent')
  for (const pct of [0, 24.99, 25, 97.99, 98, 99.5, 100]) {
    const sample = mapNative({ snapshot: { ...snapshot, SOC: pct } },
      { tank: { primary: { volume: 60 }, secondary: { volume: 20 }, soc_multiplier: 1.25 } })
    const state = await read(sample)
    assert.equal(glance(state).percent, Math.round(pct))
    assert.equal(state.answers.time_to_full.reason === 'already_full', pct >= 98)
    assert.equal(sample.ThermalBattery.exactPercent < 25, pct < 25)
  }
})

function bench() {
  let time = start
  let responses
  const events = []
  const client = transportFor({ host: 'fixture.local' }, {
    now: () => time, onEvent: (_, event) => events.push(event),
    request: async url => Response.json(responses[url.pathname]),
  })
  return { events, async poll(version, fields = {}, properties = { tank }, step = 1000) {
    time += step
    responses = {
      '/api/installer-data': { data: { snapshot: { ...snapshot, TS: time, ...fields } } },
      '/api/properties': { data: properties }, '/get-system-profile': { version },
      '/get-software-status': { data: { reboot_pending: false } },
    }
    return client.latest()
  } }
}

test('property loss never revives rejected gallons or silently changes the reserve', async () => {
  const { poll } = bench()
  const v = '2.5.22'
  for (const step of [1000, 0, 1000]) {
    const row = await poll(v, { SOC: 438 }, null, step)
    assert.equal(row.ThermalBattery.equivalentGallons, null)
  }
  assert.equal((await poll(v, { SOC: 438 })).ThermalBattery.equivalentGallons, null)
  for (const step of [0, 1000]) {
    assert.equal((await poll(v, { SOC: 438 }, null, step)).ThermalBattery.equivalentGallons, null)
    assert.equal((await poll(v, { SOC: 110 }, null, step)).ThermalBattery.equivalentGallons, null)
  }
  assert.equal((await poll(v, {}, { tank }, 0)).ThermalBattery.percent, 50)
})

test('firmware and metadata need advancing confirmation while pump and flow remain immediate', async () => {
  const a = '2.5.21', b = '2.5.22'
  const { poll, events } = bench()
  await poll(a)
  await poll(b, {}, undefined, 0)
  assert.deepEqual(events, [])
  for (const version of [b, a, b, null, b, null, b]) {
    const high = version === b
    const row = await poll(version, { P1: high ? 101 : 99, DF1: high ? 0.01 : 0 })
    assert.equal(row.HeatPump.running, high)
    assert.equal(row.WaterFlow.active, high)
  }
  assert.deepEqual(events, ['api_drift', 'metadata_failure'])
  await poll(b)
  assert.deepEqual(events.slice(2), ['metadata_recovery', 'firmware_stable'])
  for (const v of [a, b, b, a, a]) await poll(v)
  assert.deepEqual(events.slice(4), ['api_drift', 'firmware_stable', 'api_drift', 'firmware_stable'])
  const restarted = bench()
  await restarted.poll(b)
  assert.deepEqual(restarted.events, [])
})

test('seeded dirty input sweep beyond residential limits across 128 synthetic layouts', () => {
  let seed = 21
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32
  const dirty = () => [true, '12', null, undefined, {}, [], NaN, Infinity, -Infinity, 0, Number.MAX_VALUE,
    random() * 600 - 100, random() * 200 - 40][Math.floor(random() * 13)]
  for (let i = 1; i <= 128; i++) {
    const primary = { volume: i + 40 }
    for (let j = 0; j < 100; j++) {
      const raw = { ...snapshot, SOC: dirty(), T8: dirty(), T9: dirty(), P1: dirty(), DF1: dirty(), CALL: dirty() }
      for (const row of [mapNative({ snapshot: raw, sensors }, { tank: { primary, soc_multiplier: dirty() } }),
        logger(raw.SOC, dirty())]) {
        const { percent, exactPercent } = row.ThermalBattery
        for (const p of [percent, exactPercent]) assert.ok(p === null || (Number.isFinite(p) && p >= 0 && p <= 100))
        if (exactPercent !== null) assert.equal(percent, Math.round(exactPercent))
        if (row.tankPoint === 'top') assert.ok(Number.isFinite(raw.T8) && raw.T8 >= -40 && raw.T8 <= 250)
      }
    }
  }
})

test('offline proof bench emits counts only and fails on bad records or wrong expectations', async () => {
  const { spawnSync } = await import('node:child_process')
  const row = { source: 'native', data: { snapshot, sensors }, properties: { tank }, expected: { tankF: 151, percent: 50 } }
  const run = (...rows) => spawnSync(process.execPath, ['scripts/replay-heat.mjs'], {
    input: rows.map(item => JSON.stringify(item)).join('\n'), encoding: 'utf8',
  })
  assert.equal(run(row).status, 0)
  const result = run(row, row, 'private canary', { source: 'logger-db',
    data: { timestamp: iso(start - 1), tank_gal: 50, tank_charge_pct: 33 }, expected: { percent: 23 } })
  assert.equal(result.status, 1)
  assert.equal(result.stderr, '')
  assert.deepEqual(JSON.parse(result.stdout),
    { rows: 4, malformed: 1, repeated: 1, backward: 1, flagged: 1, compared: 3, mismatches: 1 })
})
