import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import test from 'node:test'
import { FRESHNESS_MS, podState, transportFor } from '../packages/core/index.mjs'
import { familyCapacitySentence, midChargeSnapshot, minute, openTankProperties, sustainedDrawRows } from './fixtures/brain.mjs'
import { fake, fixtureTime, iso, loggerFixture } from './support.mjs'

test('a mid-charge tank covers five showers and reports the arithmetic', async (t) => {
  const { path } = loggerFixture(t, { rows: sustainedDrawRows })
  const before = readFileSync(path)
  const state = podState(transportFor({ dbPath: path }), { now: () => fixtureTime })
  const { answers } = await state.refresh()
  assert.equal(state.read().answers, answers)
  const { tank_state: tank, showers_available: showers, shower_in_progress: shower, hot_water_running: running } = answers

  assert.equal(tank.percent, 50.3)
  assert.equal(tank.equivalentGallons, 110)
  assert.equal(tank.tank_temp_f, 140)
  assert.equal(tank.hot_water_temp_f, null)
  assert.match(tank.sentence, /50 percent.*about 110 gallons of hot water at 110 degrees Fahrenheit.*tank top is 140 degrees Fahrenheit/)
  assert.deepEqual(showers, {
    availability: 'available', confidence: 'low', showers_available: 5, baths_available: 1, showers_after_one_bath: 2,
    soc_gal: 110, reserve_gal: 60, reserve_source: 'default', gallons_above_reserve: 50,
    gal_per_shower: 10, gal_per_shared_bath: 30, sentence: familyCapacitySentence,
  })

  assert.equal(running.in_use, true)
  assert.equal(running.hot_water_gpm, 2)
  assert.equal(running.sentence, "I see hot water flowing. My latest hot water flow reading is 2 gallons per minute. I read water flow and can't tell who's using it.")
  assert.equal(shower.in_use, true)
  assert.equal(shower.sustained, true)
  assert.equal(shower.likely_shower, true)
  assert.equal(shower.likely_bath, false)
  assert.equal(shower.draw_started_at, iso(fixtureTime - 10 * minute))
  assert.equal(shower.minutes_so_far, 10)
  assert.equal(shower.approximate_gallons, 10) // 0.5 gpm × 5 min + 1.5 gpm × 5 min.
  assert.equal(shower.flow_samples, 3)
  assert.equal(shower.nominal_sample_minutes, 5)
  assert.match(shower.sentence, /^From my readings, that's likely a shower\..*about 10 minutes and 10 gallons.*every 5 minutes/)
  assert.deepEqual(readFileSync(path), before)
})

test('a faucet blip is running, and the shower estimate waits for three observed minutes', async (t) => {
  const { path, write } = loggerFixture(t, { rows: [
    { time: fixtureTime - 5 * minute, draw: 0 },
    { time: fixtureTime, draw: 0.3 },
  ] })
  const state = podState(transportFor({ dbPath: path }), { now: () => fixtureTime + 4 * minute })
  const { answers } = await state.refresh()
  assert.equal(answers.hot_water_running.in_use, true)
  assert.equal(answers.shower_in_progress.likely_shower, false)
  assert.equal(answers.shower_in_progress.sustained, false)
  assert.equal(answers.shower_in_progress.draw_started_at, iso(fixtureTime))
  assert.equal(answers.shower_in_progress.minutes_so_far, 0)
  assert.equal(answers.shower_in_progress.approximate_gallons, null)
  assert.match(answers.shower_in_progress.sentence, /^I can see hot water flowing\..*need another reading while the water is flowing/)

  write({ time: fixtureTime + 2 * minute, draw: 0.75 })
  const short = (await state.refresh()).answers.shower_in_progress
  assert.equal(short.sustained, true)
  assert.equal(short.likely_shower, false)
  assert.equal(short.minutes_so_far, 2)
  assert.equal(short.approximate_gallons, 0.6)

  write({ time: fixtureTime + 3 * minute, draw: 1 })
  const sustained = (await state.refresh()).answers.shower_in_progress
  assert.equal(sustained.likely_shower, true)
  assert.equal(sustained.minutes_so_far, 3)
  assert.equal(sustained.approximate_gallons, 1.35)
})

test('a short draw and a fractional tank stay distinct from a full minute and an empty tank', async t => {
  const { path } = loggerFixture(t, { rows: [
    { time: fixtureTime - 30_000, draw: 2, gallons: 0.4 },
    { time: fixtureTime, draw: 2, gallons: 0.4 },
  ] })
  const state = podState(transportFor({ dbPath: path }), { now: () => fixtureTime })
  const { answers } = await state.refresh()
  assert.equal(answers.tank_state.equivalentGallons, 0.4)
  assert.match(answers.tank_state.sentence, /less than one gallon of hot water/)
  assert.equal(answers.showers_available.showers_available, 0)
  const shower = answers.shower_in_progress
  assert.equal(shower.approximate_gallons, 1)
  assert.equal(shower.likely_shower, false)
  assert.equal(shower.likely_bath, false)
  assert.match(shower.sentence, /30 seconds and 1 gallon so far/)
})

test('a sub-millisecond duplicate cannot hide the earlier flow or inflate the draw', async t => {
  const middle = fixtureTime - 2 * minute
  const { path, write } = loggerFixture(t, { rows: [
    { time: fixtureTime - 5 * minute, draw: 2 }, { time: middle, draw: 1 },
  ] })
  const db = new DatabaseSync(path)
  db.prepare('UPDATE pod_status SET timestamp = ? WHERE timestamp = ?')
    .run(iso(middle).replace('.000Z', '.000123Z'), iso(middle))
  db.close()
  write({ time: middle, draw: 1 })
  write({ time: fixtureTime, draw: 1 })
  const state = podState(transportFor({ dbPath: path }), { now: () => fixtureTime })
  const { answers } = await state.refresh()
  assert.partialDeepStrictEqual(answers.shower_in_progress, {
    flow_samples: 3, draw_started_at: iso(fixtureTime - 5 * minute), approximate_gallons: 8,
  })
})

test('logger draw continuity ends at a missed sample or missing flow measurement', async (t) => {
  for (const interveningRows of [[], [{ time: fixtureTime - 5 * minute, draw: null }]]) {
    const { path } = loggerFixture(t, { rows: [
      { time: fixtureTime - 10 * minute, draw: 1.5 }, ...interveningRows, { draw: 1.5 },
    ] })
    const state = podState(transportFor({ dbPath: path }), { now: () => fixtureTime })
    const { shower_in_progress: shower } = (await state.refresh()).answers
    assert.equal(shower.draw_started_at, iso(fixtureTime))
    assert.equal(shower.flow_samples, 1)
    assert.equal(shower.approximate_gallons, null)
    assert.equal(shower.likely_shower, false)
  }
})

test('zero flow, flow below the draw threshold, and a missing rate are distinct', async (t) => {
  const { path, write } = loggerFixture(t, { rows: [{ draw: 0 }] })
  const state = podState(transportFor({ dbPath: path }), { now: () => fixtureTime })
  const { answers } = await state.refresh()
  assert.deepEqual(answers.hot_water_running, {
    availability: 'available', measured_flow: false, in_use: false, hot_water_gpm: 0, sentence: "I don't see hot water flowing. My latest hot water flow reading is 0 gallons per minute. I read water flow and can't tell who's using it.",
  })
  assert.equal(answers.shower_in_progress.draw_started_at, null)
  assert.equal(answers.shower_in_progress.likely_shower, false)
  write({ draw: 0.2999 })
  const low = (await state.refresh()).answers.hot_water_running
  assert.equal(low.in_use, false)
  assert.equal(low.hot_water_gpm, 0.2999)
  assert.equal(low.sentence, "I see a trickle of hot water. My latest hot water flow reading is less than 0.3 gallons per minute. I read water flow and can't tell who's using it.")
  write({ draw: null })
  const missing = (await state.refresh()).answers
  assert.equal(missing.hot_water_running.in_use, null)
  assert.equal(missing.hot_water_running.hot_water_gpm, null)
  assert.equal(missing.hot_water_running.sentence, "I can't tell if the hot water is running. I don't have a flow reading. I read water flow and can't tell who's using it.")
  assert.equal(missing.shower_in_progress.likely_shower, null)
})

test('stale observations keep the last tank reading and withhold current shower and flow values', async (t) => {
  let clock = fixtureTime
  const { path } = loggerFixture(t, { rows: sustainedDrawRows })
  const state = podState(transportFor({ dbPath: path }), { now: () => clock })
  await state.refresh()
  clock += FRESHNESS_MS
  assert.equal(state.read().meta.status, 'fresh')
  clock += minute

  const { meta, answers } = state.read()
  assert.equal(meta.status, 'stale')
  assert.equal(meta.observedAt, iso(fixtureTime))
  assert.equal(meta.ageSeconds, 31 * 60)
  assert.equal(answers.tank_state.equivalentGallons, 110)
  assert.match(answers.tank_state.sentence, /last Thermal Battery reading is stale.*31 minutes ago.*tank top was/)
  assert.equal(answers.showers_available.showers_available, null)
  assert.equal(answers.showers_available.gallons_above_reserve, null)
  assert.equal(answers.showers_available.baths_available, null)
  assert.equal(answers.showers_available.showers_after_one_bath, null)
  assert.equal(answers.shower_in_progress.likely_bath, null)
  assert.equal(answers.will_it_last.reason, 'stale')
  assert.equal(answers.shower_in_progress.likely_shower, null)
  assert.equal(answers.shower_in_progress.approximate_gallons, null)
  assert.equal(answers.hot_water_running.in_use, null)
  assert.equal(answers.hot_water_running.hot_water_gpm, null)
  for (const name of ['showers_available', 'shower_in_progress', 'hot_water_running']) {
    assert.equal(answers[name].availability, 'unavailable')
    assert.match(answers[name].sentence, /last (?:tank|flow) reading is 31 minutes old, so it's stale/)
  }
  clock += minute
  assert.match(state.read().answers.hot_water_running.sentence, /32 minutes old/)
})

test('native properties, configured overrides, and zero gallons above reserve feed the same calculation', async (t) => {
  const now = () => fixtureTime
  const { host, pod } = await fake(t, { now, properties: openTankProperties })
  pod.observe(midChargeSnapshot)
  const transport = transportFor({ host })
  const state = podState(transport, { now })
  const { answers } = await state.refresh()
  assert.equal(answers.tank_state.capacityEquivalentGallons, 218.9)
  assert.equal(answers.tank_state.percent, 50.3)
  assert.equal(answers.tank_state.tank_temp_f, 140)
  assert.equal(answers.tank_state.hot_water_temp_f, null)
  assert.equal(answers.showers_available.reserve_source, 'pod_properties')
  assert.equal(answers.showers_available.reserve_gal, 64)
  assert.equal(answers.showers_available.gallons_above_reserve, 46)
  assert.equal(answers.showers_available.showers_available, 4)
  const configured = podState(transport, { now, reserveGallons: 0, galPerShower: 12 })
  const override = (await configured.refresh()).answers.showers_available
  assert.equal(override.reserve_source, 'configured')
  assert.equal(override.reserve_gal, 0)
  assert.equal(override.gal_per_shower, 12)
  assert.equal(override.showers_available, 9)
  const reserved = podState(transport, { now, reserveGallons: 120 })
  const belowReserve = (await reserved.refresh()).answers.showers_available
  assert.equal(belowReserve.gallons_above_reserve, 0)
  assert.equal(belowReserve.showers_available, 0)
  assert.equal(belowReserve.baths_available, 0)
  assert.equal(belowReserve.showers_after_one_bath, null)
  const tinyShower = podState(transport, { now, galPerShower: Number.MIN_VALUE })
  const bathOnly = (await tinyShower.refresh()).answers.showers_available
  assert.equal(bathOnly.showers_available, null)
  assert.equal(bathOnly.baths_available, 1)
  assert.match(bathOnly.sentence, /^I'd budget for an estimated 1 shared bath\./)
})

test('native draw estimates use distinct Pod timestamps and reset across idle samples', async (t) => {
  let clock = fixtureTime
  const now = () => clock
  const { host, pod } = await fake(t, { now, properties: openTankProperties })
  pod.observe({ ...midChargeSnapshot, DF1: 0.75 })
  const state = podState(transportFor({ host }), { now })
  await state.refresh()
  clock += 3 * minute
  const duplicate = (await state.refresh()).answers.shower_in_progress
  assert.equal(duplicate.flow_samples, 1)
  assert.equal(duplicate.minutes_so_far, 0)
  assert.equal(duplicate.likely_shower, false)
  pod.observe({ TS: clock, DF1: 1 })
  const sustained = (await state.refresh()).answers.shower_in_progress
  assert.equal(sustained.flow_samples, 2)
  assert.equal(sustained.minutes_so_far, 3)
  assert.equal(sustained.approximate_gallons, 4.5)
  assert.equal(sustained.likely_shower, true)

  clock += minute
  pod.observe({ TS: clock, DF1: 0 })
  assert.equal((await state.refresh()).answers.shower_in_progress.in_use, false)
  clock += minute
  pod.observe({ TS: clock, DF1: 1 })
  const restarted = (await state.refresh()).answers.shower_in_progress
  assert.equal(restarted.draw_started_at, iso(clock))
  assert.equal(restarted.flow_samples, 1)
})
