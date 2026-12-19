import hap from '@homebridge/hap-nodejs'
import { configureAccessories } from '../packages/homebridge/accessories.mjs'
import assert from 'node:assert/strict'
import test from 'node:test'
import { podState, siriState, transportFor } from '../packages/core/index.mjs'
import { freshness, mapLogger, mapNative } from '../packages/core/model.mjs'
import { measureCharging, refillAnswer } from '../packages/core/refill.mjs'
import { glance } from '../packages/homebridge/pwa.mjs'
import { askTools } from '../packages/mcp/index.mjs'
import { costReport, recoveryReport } from '../packages/mcp/history.mjs'
import { fixtureTime as now, iso, loggerFixture } from './support.mjs'

const invalid = [NaN, Infinity, -Infinity, undefined, null, '0', '249.2', '', true, [], {}]
const native = (SOC, fields) => mapNative({ snapshot: { TS: now, SOC, P1: 0, ...fields } },
  { tank: { primary: { volume: 119 } } })
const logger = (tank_gal, fields) => mapLogger({ timestamp: iso(now), tank_gal, sanco2_w: 0, ...fields })
async function brain(sample, options) {
  const state = podState({ source: sample.source, latest: async () => sample }, { now: () => now, ...options })
  await state.refresh()
  return state
}

test('synthetic SOC sweep across Harv, Siri, MCP and glance keeps the reserve independent', async () => {
  const edges = [-1, 0, 59.99, 60, 60.01, 70, 90, 218.959, 218.96, 249.2, 437.92, 437.93, 2000, 2001, 10000, ...invalid]
  for (let i = 0; i <= 500; i++) edges.push(i + 0.125)
  for (const input of edges) {
    for (const sample of [native(input), logger(input)]) {
      const limit = sample.source === 'native' ? 437.92 : 2000
      const valid = Number.isFinite(input) && input >= 0 && input <= limit
      const gallons = valid ? input : null
      const percent = valid ? Math.min(100, Math.round(100 * input / 218.96)) : null
      const usable = valid ? Math.max(0, input - 60) : null
      const baths = valid ? Math.floor(usable / 30) : null
      const showers = valid ? Math.floor(usable / 10) : null
      const state = await brain(sample)
      const read = state.read()
      const ask = askTools(state)
      assert.partialDeepStrictEqual(await ask('tank_state'), { percent, equivalentGallons: gallons })
      assert.partialDeepStrictEqual(await ask('showers_available'), { baths_available: baths, showers_available: showers })
      assert.partialDeepStrictEqual(siriState(read), { tank_charge_pct: percent, tank_gal: gallons })
      assert.partialDeepStrictEqual(glance(read), { percent, gallons, baths, showers })
      assert.equal((await ask('time_to_full')).minutes_to_full, valid && input >= 218.96 * 0.98 ? 0 : null)
      assert.doesNotMatch(JSON.stringify(read.answers), /NaN|Infinity|undefined/)
    }
  }
})

test('synthetic temperature, power and draw boundaries preserve measured zero', async () => {
  for (const x of [...invalid, -41, -40, 0, 32, 64, 64.01, 100, 212, 250, 251, 10000, 30000, 30001]) {
    const within = (min, max) => Number.isFinite(x) && x >= min && x <= max ? x : null
    const f = within(-40, 250)
    for (const sample of [native(110, { T1: x, T10: x, DF1: x, P1: x }),
      logger(110, { tank_temp_f: x, dhw_temp_f: x, hot_water_gpm: x, sanco2_w: x })]) {
      const read = (await brain(sample)).read()
      const c = f === null ? null : Number(((f - 32) / 1.8).toFixed(3))
      assert.partialDeepStrictEqual(read.answers.tank_state, { tank_temp_f: f, tank_temp_c: c, hot_water_temp_f: f, hot_water_temp_c: c })
      assert.equal(siriState(read).sanco2_w, within(0, 30000))
      assert.equal(sample.WaterFlow.gallonsPerMinute, within(0, 64))
    }
  }
})

test('synthetic age rejects malformed clocks and expires exactly at the source boundaries', async () => {
  for (const [delta, status] of [[-15001, 'unavailable'], [-15000, 'fresh'], [900000, 'fresh'], [900001, 'stale'], [3600000, 'dead']]) {
    const read = (await brain(native(249.2), { now: () => now + delta })).read()
    assert.equal(read.meta.status, status)
    if (status !== 'fresh') assert.partialDeepStrictEqual(glance(read), { showers: null, baths: null, refillMinutes: null })
  }
  for (const time of [...invalid, String(now)]) {
    assert.partialDeepStrictEqual(freshness({ time }, now), { status: 'unavailable', ageSeconds: null })
  }
})

test('synthetic refill rejects noise, impossible gains and unsafe hours', () => {
  const row = (time, gallons) => logger(gallons, { timestamp: iso(time), sanco2_w: 900,
    hot_water_gpm: 0, circ_pump_gpm: 0, thermostat_call: 'off' })
  const current = row(now, 100)
  const answer = measurement => refillAnswer(current, freshness(current, now), { start: now }, measurement)
  const run = gain => measureCharging([row(now - 600000, 0), row(now - 300000, 0), row(now, gain)], now - 600000)
  assert.match(answer(run(10)).sentence, /1 hour and 59 minutes/)
  for (const measurement of [run(Number.MIN_VALUE), run(0.001), run(2000),
    ...[...invalid, 0, -1, '60'].map(rate => ({ rate, episodes: 1 }))]) {
    assert.partialDeepStrictEqual(answer(measurement), { availability: 'unavailable', minutes_to_full: null, charge_gal_per_hour: null })
  }
})

test('synthetic configured sizes cannot generate billions of uses or overflow guest demand', async () => {
  for (const size of [1e-10, Number.MAX_VALUE]) {
    const state = await brain(native(249.2), { galPerBath: size, galPerShower: size })
    const ask = askTools(state)
    assert.partialDeepStrictEqual(await ask('showers_available'), { showers_available: null, baths_available: null })
    assert.partialDeepStrictEqual(await ask('guests_tonight', { showers: 2 }), { planned_gal: null, enough_for_plan: null })
  }
})

test('synthetic meter and room evidence rejects impossible magnitudes and preserves free energy', () => {
  const from = iso(now - 3600000)
  const to = iso(now)
  const price = (kwh, ratePerKwh) => costReport({ currency: 'USD', heatingIntervals: [
    { from, to, window: 'Test', kwh, ratePerKwh },
  ] }, from, to)
  assert.equal(price(1, 0).cost, 0)
  assert.equal(price(0, 1).cost, 0)
  for (const x of [...invalid, -1]) {
    assert.equal(price(x, 1), null)
    assert.equal(price(1, x), null)
  }
  assert.throws(() => price(10000, 1), { code: 'invalid_evidence_amount' })
  assert.throws(() => price(1, Number.MAX_VALUE), { code: 'invalid_evidence_amount' })
  for (const actualF of [...invalid, -500, 10000]) {
    const room = { actualF, targetF: 70, room: 'Synthetic', observedAt: to, date: to.slice(0, 10) }
    assert.equal(recoveryReport({ recovery: [room] }, undefined, now), null)
  }
})

test('synthetic impossible dates and coercible timestamps cannot count as logger observations', () => {
  for (const timestamp of [0, 1, [iso(now)], '2026-02-30T00:00:00Z', '2026-01-01T24:00:00Z']) {
    assert.throws(() => logger(100, { timestamp }), { code: 'api_drift' })
  }
})

test('synthetic invalid reserve overrides never authorize spending against a smaller fallback', async () => {
  for (const reserveGallons of [-1, '1000', 10000, Infinity, NaN]) {
    const state = await brain(native(249.2), { reserveGallons, plannedGallons: 1 })
    assert.partialDeepStrictEqual(state.read().answers.tank_state, { reserve_gal: null, enough_for_plan: null })
    assert.partialDeepStrictEqual(glance(state.read()), { baths: null, showers: null })
    assert.partialDeepStrictEqual(state.read().answers.will_it_last, {
      reason: 'reserve_unavailable', lasts_to_next_charge: null,
      sentence: "I can't estimate whether the tank will last without a valid reserve.",
    })
  }
})

test('synthetic SQLite protocol booleans stay missing instead of becoming integer measurements', async t => {
  for (const value of [true, false, '1', '0', 0, 1]) {
    const { path } = loggerFixture(t, { rows: [{ gallons: null, charge: null, rawGallons: value,
      tank: value, mixed: value, outdoor: value }] })
    const sample = await transportFor({ dbPath: path }).latest()
    const expected = Number.isFinite(value) ? value : null
    assert.equal(sample.ThermalBattery.equivalentGallons, expected)
    assert.equal(sample.TankTemp.fahrenheit, expected)
    assert.equal(sample.HotWaterTemp.fahrenheit, expected)
    assert.equal(sample.outdoorF, expected)
  }
})

test('synthetic HomeKit batteries and probes fault outside supported ranges and on stale reads', async () => {
  const accessories = []
  const api = { hap, platformAccessory: hap.Accessory,
    registerPlatformAccessories: (_, __, created) => accessories.push(...created) }
  let observation
  let age = 0
  const state = { read: () => ({ observation, meta: freshness(observation, now + age) }) }
  configureAccessories({ api, state, cache: new Map(), plugin: 'synthetic', platform: 'Harv' })
  const get = (name, type, key) => accessories.find(a => a.displayName === name)
    .getService(hap.Service[type]).getCharacteristic(hap.Characteristic[key]).handleGetRequest()
  const fault = status => status === hap.HAPStatus.SERVICE_COMMUNICATION_FAILURE
  for (const [soc, temp, pct, degrees] of [[0, 32, 0, 0], [249.2, 212, 100, 100], [10000, 250, null, null],
    ['60', '140', null, null], [60, -40, 27, -40]]) {
    observation = native(soc, { T1: temp, T10: temp })
    for (const name of ['Thermal Battery', 'Tank Temp']) {
      const result = get(name, 'Battery', 'BatteryLevel')
      if (pct === null) await assert.rejects(result, fault)
      else assert.equal(await result, pct)
    }
    for (const name of ['Tank Temp', 'Hot Water Temp']) {
      const result = get(name, 'TemperatureSensor', 'CurrentTemperature')
      if (degrees === null) await assert.rejects(result, fault)
      else assert.equal(await result, degrees)
    }
  }
  age = 900001
  await assert.rejects(get('Thermal Battery', 'Battery', 'BatteryLevel'), fault)
  await assert.rejects(get('Tank Temp', 'TemperatureSensor', 'CurrentTemperature'), fault)
})

test('synthetic empty logger tank cannot show a positive charge even with an independent percentage', async () => {
  for (const tank_charge_pct of [1, 99, 10000, ...invalid]) {
    const state = await brain(logger(0, { tank_charge_pct }))
    assert.partialDeepStrictEqual(glance(state.read()), { percent: 0, gallons: 0, baths: 0, showers: 0 })
  }
})

test('synthetic logger preserves microsecond timestamps at millisecond resolution', () => {
  assert.equal(logger(60, { timestamp: '2026-01-01T12:00:00.123456+00:00' }).time, now + 123)
})

test('synthetic seeded combinations keep every numeric answer finite before JSON encoding', async () => {
  let seed = 17
  const pick = values => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return values[seed % values.length]
  }
  const number = () => pick([...invalid, -1, 0, 1, 60, 100, 218.96, 249.2, 10000, Number.MIN_VALUE, Number.MAX_VALUE])
  function verify(value) {
    if (typeof value === 'number') assert.ok(Number.isFinite(value))
    if (typeof value === 'string') assert.doesNotMatch(value, /NaN|Infinity|undefined/)
    if (value && typeof value === 'object') Object.values(value).forEach(verify)
  }
  for (let index = 0; index < 500; index++) {
    const sample = index % 2 ? logger(number(), { tank_charge_pct: number(), tank_temp_f: number(),
      dhw_temp_f: number(), hot_water_gpm: number(), sanco2_w: number() })
      : native(number(), { T1: number(), T2: number(), T10: number(), DF1: number(), P1: number() })
    const age = pick([0, 900000, 900001, 3600000])
    const state = await brain(sample, { now: () => now + age, reserveGallons: number(),
      galPerBath: number(), galPerShower: number(), plannedGallons: number() })
    const read = state.read()
    const view = glance(read)
    verify([read.answers, view, siriState(read), await askTools(state)('guests_tonight', { showers: 2, baths: 1 })])
    assert.ok(view.percent === null || (view.percent >= 0 && view.percent <= 100))
    for (const count of [view.baths, view.showers]) {
      assert.ok(count === null || (Number.isSafeInteger(count) && count >= 0 && count <= 2000))
    }
  }
})
