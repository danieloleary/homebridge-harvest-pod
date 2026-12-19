import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { podState, transportFor } from '../packages/core/index.mjs'
import { askTools } from '../packages/mcp/index.mjs'
import { familyRows, familyTime, minute } from './fixtures/brain.mjs'
import { fake, iso, loggerFixture, scratch } from './support.mjs'

const from = iso(familyTime - 15 * minute)
const to = iso(familyTime + minute)
const range = { from, to }
const observedAt = iso(familyTime)
const now = () => familyTime

test('before the first logger sample Ask distinguishes missing measurements from a readable empty database', async (t) => {
  const { path } = loggerFixture(t, { rows: [] })
  const state = podState(transportFor({ dbPath: path }), { now })
  await state.refresh()
  const ask = askTools(state, { now })
  const missing = {
    tank_state: { trend: null, tank_temp_f: null, tank_temp_c: null, equivalentLiters: null },
    hot_water_now: { temperatureF: null, temperatureC: null, litersPerMinute: null, shower_in_progress: { in_use: null } },
    heat_pump_state: { runtime: null, runtimeWindow: null },
    house_calls: { call: null, heatRequested: null, tankDeliveringHeat: null },
    flow_events: { samples: 0, events: [] },
    schedule_read: { ratePlan: null, intervals: null, reserve: null },
    showers_available: { showers_available: null, baths_available: null },
    shower_in_progress: { likely_shower: null, likely_bath: null, sustained: null },
    hot_water_running: { in_use: null, hot_water_gpm: null },
    will_it_last: { reason: 'tank_gallons_unavailable', lasts_to_next_charge: null },
    time_to_full: { reason: 'capacity_unavailable', minutes_to_full: null },
    energy_report: { reason: 'vendor_report_contract_uncaptured' },
  }
  for (const [name, fields] of Object.entries(missing)) {
    const args = ['flow_events', 'energy_report'].includes(name) ? range : {}
    assert.partialDeepStrictEqual(await ask(name, args), {
      status: 'unavailable', observedAt: null, ageSeconds: null, availability: 'unavailable', ...fields,
    }, name)
  }
  assert.partialDeepStrictEqual(await ask('system_health'), {
    availability: 'unavailable', status: 'unavailable', loggerReadable: true, podReachable: null, failure: null,
    sentence: "I can reach the logger, but I can't see any current readings.",
  })
  assert.equal((await ask('last_night_recovery')).reason, 'no_paired_morning')
  assert.equal((await ask('cost_truth', range)).reason, 'no_priced_heating_intervals')
})

test('Ask ages the last measurements and draw history while withdrawing live judgments', async (t) => {
  let clock = familyTime
  const now = () => clock
  // A ten-minute charging episode adds ten gallons before the evening bath.
  const charging = [100, 105, 110].map((gallons, index) => ({
    gallons, power: 900, time: familyTime - (40 - index * 5) * minute,
  }))
  const { path } = loggerFixture(t, { rows: [...charging, ...familyRows] })
  const state = podState(transportFor({ dbPath: path }), { now })
  await state.refresh()
  const ask = askTools(state, { now })
  const history = { samples: 4, events: [{ classification: 'likely_bath', gallons: 30, seconds: 600, partial: true }] }
  const readings = {
    tank_state: { percent: 50, equivalentGallons: 110 },
    hot_water_now: { temperatureF: 118, gallonsPerMinute: 3 },
    heat_pump_state: { running: false, watts: 1 },
    house_calls: { call: 'off', heatRequested: false, tankDeliveringHeat: false },
    system_health: { loggerReadable: true, podReachable: null },
  }
  const live = {
    showers_available: { showers_available: 5, showers_after_one_bath: 2 },
    shower_in_progress: { likely_bath: true, approximate_gallons: 30 },
    hot_water_running: { in_use: true, hot_water_gpm: 3 },
    will_it_last: { lasts_to_next_charge: true, estimated_draw_gal: 40 },
    time_to_full: { minutes_to_full: 109, gallons_to_full: 108.96, charge_gal_per_hour: 60 },
  }
  const withdrawn = {
    hot_water_now: { temperatureF: null, temperatureC: null, litersPerMinute: null, shower_in_progress: { in_use: null } },
    house_calls: { call: null, heatRequested: null, tankDeliveringHeat: null },
    showers_available: { showers_available: null, showers_after_one_bath: null },
    shower_in_progress: { likely_bath: null, approximate_gallons: null },
    hot_water_running: { in_use: null, hot_water_gpm: null },
    will_it_last: { reason: 'stale', lasts_to_next_charge: null, estimated_draw_gal: null,
      sentence: "I can't estimate whether the tank will last. My last tank reading is 16 minutes old, so it's stale." },
    time_to_full: { reason: 'stale', minutes_to_full: null, charge_gal_per_hour: null },
  }
  for (const status of ['fresh', 'stale']) {
    const stale = status === 'stale'
    const meta = { status, observedAt, ageSeconds: stale ? 960 : 0 }
    const historicalPump = { heat_pump_state: { runtime: { runtimeSeconds: 1500, coveredSeconds: 2400 } } }
    const expectations = stale ? { ...readings, ...withdrawn, ...historicalPump } : { ...readings, ...live }
    for (const [name, fields] of Object.entries(expectations)) {
      const answer = await ask(name)
      const availability = stale && name in withdrawn ? 'unavailable' : 'available'
      assert.partialDeepStrictEqual(answer, { ...meta, availability, ...fields }, name)
      if (stale) {
        assert.match(answer.sentence, /16 minutes|over 15 minutes/, name)
        if (name === 'hot_water_now') assert.equal(answer.gallonsPerMinute, undefined)
        if (name === 'heat_pump_state') {
          assert.equal(answer.running, undefined)
          assert.equal(answer.watts, undefined)
        }
      }
    }
    assert.partialDeepStrictEqual(await ask('flow_events', range), { ...meta, availability: 'available', ...history })
    // The vendor report is a capability response even with complete local telemetry.
    assert.partialDeepStrictEqual(await ask('energy_report', range), {
      ...meta, availability: 'unavailable', reason: 'vendor_report_contract_uncaptured',
      sentence: "I can't show the energy report because I don't have access to it on the Pod yet.",
    })
    clock += 16 * minute
  }
})

test('schedule_read can still read a native rate plan after telemetry expires', async (t) => {
  let clock = familyTime
  const now = () => clock
  const { host } = await fake(t, { now })
  const state = podState(transportFor({ host }), { now })
  await state.refresh()
  const ask = askTools(state, { now })
  for (const status of ['fresh', 'stale']) {
    assert.partialDeepStrictEqual(await ask('schedule_read'), {
      status, observedAt, availability: 'partial', ratePlan: 'Example TOU', reserve: null, intervals: null,
      limits: ['schedule_intervals_uncaptured', 'reserve_read_contract_uncaptured'],
    })
    if (status === 'stale') assert.match((await ask('schedule_read')).sentence, /16 minutes old.*stale.*The last rate plan I saw was Example TOU/)
    clock += 16 * minute
  }
})

test('recovery and costs follow paired evidence independently of Pod freshness', async (t) => {
  let clock = familyTime
  const now = () => clock
  const { path } = loggerFixture(t, { rows: [{ time: familyTime }] })
  const state = podState(transportFor({ dbPath: path }), { now })
  const evidencePath = join(scratch(t), 'analysis.json')
  const room = { date: '2026-01-04', room: 'A', targetF: 68, actualF: 68, observedAt }
  const price = { window: 'Peak', ratePerKwh: 0.25 }
  writeFileSync(evidencePath, JSON.stringify({
    recovery: [room, { ...room, observedAt: from, actualF: 62 }, { ...room, room: 'B', actualF: 66 },
      { ...room, room: 'C', observedAt: iso(familyTime + 60 * minute) }],
    currency: 'USD', heatingIntervals: [
      { ...price, from: observedAt, to, kwh: 0 }, { ...price, from, to: observedAt, kwh: 2 },
    ],
  }))
  const ask = askTools(state, { now, evidencePath })
  for (const status of ['unavailable', 'fresh', 'stale']) {
    if (status === 'fresh') await state.refresh()
    if (status === 'stale') clock += 16 * minute
    assert.equal(state.read().meta.status, status)
    const recovery = await ask('last_night_recovery')
    assert.equal(recovery.source, 'paired-thermostat-export')
    assert.equal(recovery.sentence, 'That morning, I saw 1 of 2 rooms at or above their target temperatures.')
    assert.deepEqual(recovery.rooms.map(({ room, differenceF, ageSeconds }) => [room, differenceF, ageSeconds]),
      [['A', 0, status === 'stale' ? 960 : 0], ['B', -2, status === 'stale' ? 960 : 0]])
    assert.partialDeepStrictEqual(await ask('cost_truth', range), {
      source: 'paired-meter-and-tariff-export', cost: 0.5, coveredSeconds: 960,
      windows: [{ window: 'Peak', kwh: 2, cost: 0.5 }],
      sentence: "I've added up 50 cents in heating costs for the full period.",
    })
  }
})

test('Ask rejects bad arguments, unreadable exports and double billing', async (t) => {
  const state = podState({ source: 'logger-db' }, { now })
  const evidencePath = join(scratch(t), 'analysis.json')
  const ask = askTools(state, { now, evidencePath })
  for (const plannedGallons of [0, Infinity, '10']) {
    await assert.rejects(ask('tank_state', { plannedGallons }), { code: 'invalid_arguments' })
  }
  await assert.rejects(ask('last_night_recovery', { date: 'today' }), { code: 'invalid_arguments' })
  await assert.rejects(ask('energy_report', { from: to, to: from }), { code: 'invalid_range' })
  await assert.rejects(askTools(state, { evidencePath: scratch(t) })('last_night_recovery'), { code: 'evidence_unavailable' })
  writeFileSync(evidencePath, '{')
  await assert.rejects(ask('last_night_recovery'), { code: 'evidence_unavailable' })
  const interval = { ...range, kwh: 1, ratePerKwh: 0.1, window: 'Peak' }
  writeFileSync(evidencePath, JSON.stringify({ currency: 'USD', heatingIntervals: [interval, interval] }))
  await assert.rejects(ask('cost_truth', range), { code: 'overlapping_intervals' })
})

test('null flow splits draws and preserves only bounded volumes at the history limit', async (t) => {
  const { path, write } = loggerFixture(t, { rows: [{ time: familyTime - 15 * minute, draw: 1 }] })
  const ask = askTools(podState(transportFor({ dbPath: path }), { now }), { now })
  write({ time: familyTime, draw: 0 })
  const complete = await ask('flow_events', range)
  assert.equal(complete.sentence, 'In those readings, I spotted hot water flowing once. My interval readings cover only part of that time, about 15 minutes out of 16 minutes.')
  assert.partialDeepStrictEqual(complete.events[0], { seconds: 900, gallons: 15, partial: false })
  write({ time: familyTime - 5 * minute, draw: null })
  write({ time: familyTime, draw: 2 })
  const split = await ask('flow_events', range)
  assert.equal(split.samples, 2)
  assert.equal(split.sentence, "I saw hot water flowing 2 times, but my readings are incomplete for 2 of them. I don't have any bounded intervals to estimate how much water was used.")
  assert.equal(split.coveredSeconds, 0)
  assert.equal(split.requestedSeconds, 960)
  assert.equal(complete.coveredSeconds, 900)
  assert.deepEqual(split.events.map(event => event.gallons), [null, null])
})

test('house calls separate a fan request from unknown delivery and staged cooling', async (t) => {
  const { path, write } = loggerFixture(t, { rows: [{ time: familyTime, call: 'FAN', circulation: null }] })
  const state = podState(transportFor({ dbPath: path }), { now })
  const ask = askTools(state, { now })
  await state.refresh()
  assert.partialDeepStrictEqual(await ask('house_calls'), {
    heatRequested: false, tankDeliveringHeat: null,
    sentence: "I see the thermostat's asking for the fan, but I can't tell if I'm sending heat to the house.",
  })
  write({ time: familyTime, call: 'Cool stage 2', cooling: 700 })
  await state.refresh()
  assert.partialDeepStrictEqual(await ask('house_calls'), {
    heatRequested: false, coolingApparentVA: 700, tankDeliveringHeat: false,
    sentence: "I see the thermostat's asking for cooling stage 2, and I'm not sending heat to the house.",
  })
})


test('paired cost evidence speaks whole and fractional currency amounts with exact partial coverage', async t => {
  const state = podState({ source: 'logger-db' }, { now })
  const evidencePath = join(scratch(t), 'analysis.json')
  const ask = askTools(state, { evidencePath, now })
  const interval = { from, to: observedAt, kwh: 3, ratePerKwh: 0.5, window: 'Peak' }
  writeFileSync(evidencePath, JSON.stringify({ currency: 'USD', heatingIntervals: [interval] }))
  const result = await ask('cost_truth', range)
  assert.partialDeepStrictEqual(result, {
    cost: 1.5, currency: 'USD', coveredSeconds: 900, requestedSeconds: 960,
    sentence: "I've added up 1.5 US dollars in heating costs. My readings cover only part of that time, about 15 minutes out of 16 minutes.",
  })
  writeFileSync(evidencePath, JSON.stringify({ currency: 'CAD', heatingIntervals: [{ ...interval, kwh: 1, ratePerKwh: 0.01, to }] }))
  const canadian = await ask('cost_truth', range)
  assert.partialDeepStrictEqual(canadian, { currency: 'CAD', cost: 0.01, coveredSeconds: 960 })
  assert.match(canadian.sentence, /0\.01 Canadian dollars.*full period/)
})
