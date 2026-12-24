import assert from 'node:assert/strict'
import test from 'node:test'
import { podState, transportFor } from '../packages/core/index.mjs'
import { askTools } from '../packages/mcp/index.mjs'
import { familyTime, midCharge, minute } from './fixtures/brain.mjs'
import { iso, loggerFixture } from './support.mjs'

const now = () => familyTime
// Pacific windows for familyTime (Sunday Jan 4, 6 p.m. Pacific):
// yesterday is Saturday Jan 3 Pacific, the last full week is Dec 22-28.
const midnight = Date.UTC(2026, 0, 4, 8)
const yesterday = Date.UTC(2026, 0, 3, 8)
const monday = Date.UTC(2025, 11, 22, 8)
const weekEnd = Date.UTC(2025, 11, 29, 8)
const range = { from: iso(yesterday), to: iso(midnight) }

test('family plans use the same reserve and configured estimates, expire and preserve zero', async t => {
  const { path } = loggerFixture(t, { rows: [{ ...midCharge, time: familyTime }] })
  let clock = familyTime
  const state = podState(transportFor({ dbPath: path }), { now: () => clock })
  const ask = askTools(state)
  const plan = { showers: 2, baths: 1 }
  assert.equal((await ask('guests_tonight', plan)).enough_for_plan, null)
  await state.refresh()
  assert.partialDeepStrictEqual(await ask('guests_tonight', plan), {
    planned_gal: 50, enough_for_plan: true, confidence: 'low', reserve_source: 'default',
  })
  const close = await ask('guests_tonight', { ...plan, extraGallons: 0.01 })
  assert.equal(close.enough_for_plan, false)
  assert.match(close.sentence, /short.*dip into the reserve/)
  const wash = await ask('laundry_ok', { hotGallons: 12.3456789 })
  assert.equal(wash.planned_gal, 12.3456789)
  assert.match(wash.sentence, /need 12\.3 gallons/)
  assert.equal((await ask('guests_tonight', { showers: 6 })).planned_gal, 60)
  const assumedGuests = await ask('guests_tonight', {})
  assert.equal(assumedGuests.planned_gal, 20)
  assert.match(assumedGuests.sentence, /assumed 2 showers/)
  const assumedWash = await ask('laundry_ok', {})
  assert.equal(assumedWash.planned_gal, 7)
  assert.match(assumedWash.sentence, /assumed a typical wash/)
  for (const hotGallons of [0, 50, 51]) {
    assert.equal((await ask('laundry_ok', { hotGallons })).enough_for_plan, hotGallons <= 50)
  }
  const configured = podState(transportFor({ dbPath: path }), { now, reserveGallons: 55, galPerShower: 12, galPerBath: 32 })
  await configured.refresh()
  assert.partialDeepStrictEqual(await askTools(configured)('guests_tonight', plan), {
    planned_gal: 56, enough_for_plan: false, gallons_above_reserve: 55, confidence: 'moderate',
  })
  clock += 31 * minute
  for (const answer of [await ask('guests_tonight', plan), await ask('laundry_ok', { hotGallons: 0 })]) {
    assert.match(answer.sentence, /31 minutes old.*stale/)
    assert.equal(answer.enough_for_plan, null)
    assert.equal(answer.availability, 'unavailable')
  }
})

test('family plan inputs reject missing, fractional counts and unsafe quantities before a read', async () => {
  const ask = askTools({ read: assert.fail })
  for (const args of [{ showers: 0 }, { showers: 1.5 }, { showers: 1, baths: -1 }, { showers: 1, extraGallons: Infinity }]) {
    await assert.rejects(ask('guests_tonight', args), { code: 'invalid_arguments' })
  }
  for (const args of [{ hotGallons: -1 }, { hotGallons: NaN }, { hotGallons: 10001 }]) {
    await assert.rejects(ask('laundry_ok', args), { code: 'invalid_arguments' })
  }
})

test('completed Pacific day and week separate flow and pump coverage across gaps and year boundaries', async t => {
  const { path } = loggerFixture(t, { rows: [
    { time: monday, draw: 2, power: null }, { time: monday + 5 * minute, power: null },
    { time: monday + 2 * 86400000, draw: 1, power: 900 }, { time: monday + 2 * 86400000 + 5 * minute, power: 0 },
    { time: monday + 2 * 86400000 + 10 * minute, draw: null, power: 0 },
    { time: yesterday, draw: 1, power: 900 }, { time: yesterday + 5 * minute, power: 0 },
    { time: yesterday + 10 * minute, draw: null, power: 0 },
    { time: midnight - minute, draw: 9 }, { time: midnight, draw: 9 },
    { time: familyTime - 31 * minute },
  ] })
  const state = podState(transportFor({ dbPath: path }), { now })
  await state.refresh()
  const ask = askTools(state, { now })
  const runtime = { runtimeSeconds: 300, coveredSeconds: 600 }
  const day = await ask('yesterday_summary')
  assert.partialDeepStrictEqual(day, { ...range, estimatedGallons: 5, flowSeconds: 300, runtime, status: 'stale' })
  assert.match(day.sentence, /31 minutes old.*stale.*yesterday.*about 5 gallons/)
  assert.partialDeepStrictEqual(await ask('week_summary'), {
    from: iso(monday), to: iso(weekEnd), estimatedGallons: 15, flowSeconds: 600, runtime,
  })
})

test('history distinguishes missing intervals from covered zeroes and unreadable storage', async t => {
  const { path, write } = loggerFixture(t, { rows: [{ time: yesterday, draw: null, power: 0 }] })
  const ask = askTools(podState(transportFor({ dbPath: path }), { now }), { now })
  for (const name of ['week_summary', 'yesterday_summary', 'leak_watch']) {
    const args = name === 'leak_watch' ? range : {}
    assert.equal((await ask(name, args)).reason, 'insufficient_samples')
    assert.equal((await askTools(podState({ source: 'native' }), { now })(name, args)).reason, 'history_unavailable')
  }
  write({ time: yesterday + minute, draw: 0, power: 0 })
  assert.partialDeepStrictEqual(await ask('yesterday_summary'), { estimatedGallons: null, runtime: { runtimeSeconds: 0 } })
  write({ time: yesterday, draw: 0, power: null })
  assert.partialDeepStrictEqual(await ask('yesterday_summary'), { estimatedGallons: 0, runtime: null })
  assert.partialDeepStrictEqual(await ask('leak_watch', range), { positiveSamples: 0, longest: null })
})

test('leak watch counts trickles and breaks spans at missing flow, idle or a missed sample', async t => {
  const rows = [[0, 0.1], [5, 0.1], [10, null], [15, 2], [22.5, 2], [25, 0], [30, 1]]
    .map(([offset, draw]) => ({ time: yesterday + offset * minute, draw }))
  const { path } = loggerFixture(t, { rows })
  const ask = askTools(podState(transportFor({ dbPath: path }), { now }), { now })
  const report = await ask('leak_watch', range)
  assert.partialDeepStrictEqual(report, { samples: 6, positiveSamples: 5,
    longest: { startedAt: iso(yesterday), lastPositiveAt: iso(yesterday + 5 * minute), seconds: 300 } })
  assert.match(report.sentence, /can't confirm or rule out a leak/)
  assert.equal((await ask('leak_watch', { ...range, to: iso(yesterday + minute) })).longest.seconds, 0)
})
