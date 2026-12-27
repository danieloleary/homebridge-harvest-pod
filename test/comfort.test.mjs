import assert from 'node:assert/strict'
import test from 'node:test'
import { podState, transportFor } from '../packages/core/index.mjs'
import { normalizeObservation } from '../packages/core/model.mjs'
import { recentHistory } from '../packages/core/forecast.mjs'
import { askTools } from '../packages/mcp/index.mjs'
import { loggerFixture } from './support.mjs'
import { capacity, comfortRows, comfortTime, comfortMidnight } from './fixtures/comfort.mjs'

const hour = 3_600_000
const wordCount = sentence => sentence.trim().split(/\s+/).length
const convert = row => normalizeObservation('logger-db', {
  time: row.time, gallons: row.gallons, charge: row.charge, capacity,
  watts: row.power, draw: row.draw, call: row.call, circulation: row.circulation,
})
async function historyOf(rows) {
  const observations = rows.map(convert)
  return recentHistory(async (from, to) => observations.filter(row =>
    row.time >= Date.parse(from) && row.time < Date.parse(to)), observations.at(-1))
}

test('ledger learns recurring observed times and shares the same partial answer across state and MCP', async t => {
  const { path, write } = loggerFixture(t, { rows: comfortRows() })
  let clock = comfortTime
  const state = podState(transportFor({ dbPath: path }), { now: () => clock })
  const reading = await state.refresh()
  const ask = askTools(state)
  const ledger = await ask('comfort_ledger')
  const direct = await ask('comfort_ledger', { focus: 'vacation' })
  assert.match(direct.sentence, /^I can't read a vacation hold or tell whether the house is occupied\./)
  assert.ok(wordCount(direct.sentence) < 60)
  assert.deepEqual(direct.warmth_bought_morning, ledger.warmth_bought_morning)
  assert.deepEqual(direct.coast_tonight, ledger.coast_tonight)
  assert.partialDeepStrictEqual(ledger, {
    status: 'fresh', availability: 'partial', observedAt: new Date(clock).toISOString(), source: 'logger-db',
    warmth_bought_morning: { requested_minutes: 720, covered_minutes: 720, pump_kwh: 3.01 },
    coast_tonight: { lasts_to_next_charge: true, estimated_draw_gal: 20, complete_evenings: 3,
      observed_peak: { covered_minutes: 120, requested_minutes: 120, pump_runtime_minutes: 0, net_charge_change_gal: -17.02 } },
    vacation_observations: { heat_pump_running: false, heat_requested: false, tank_delivering_heat: false },
    vacation_hold: null,
    learned_schedule: {
      complete_days: 3, refill_window: { start_hour: 6, end_hour: 9 },
      trough: { hour: 5, charge_percent: 22.84 },
      peak_coast: { start_hour: 16, end_hour: 21 },
    },
  })
  assert.equal(ledger.sentence, reading.answers.comfort_ledger.sentence)
  assert.match(ledger.sentence, /^I expect to have enough hot water to stay at or above reserve at midnight Pacific\./)
  assert.ok(wordCount(ledger.sentence) < 60)
  assert.match(ledger.morning_sentence, /I can't establish the cost or room comfort/)
  assert.match(ledger.schedule_sentence, /at 23 percent/)
  const schedule = await ask('schedule_read')
  assert.partialDeepStrictEqual(schedule, { availability: 'partial', ratePlan: null, intervals: null, reserve: null })
  assert.partialDeepStrictEqual(schedule.learned, {
    covered_days: 3, covered_peaks: 3, refill_window: { hour: 6, matches: 3 },
    daily_trough: null, peak_coast: { matches: 3 },
  })
  assert.deepEqual(schedule.learned_schedule, ledger.learned_schedule)
  assert.match(schedule.sentence, /sustained refill window around 6 am–9 am Pacific/)
  assert.match(schedule.sentence, /peak coast around 4 pm–9 pm Pacific/)
  await state.refresh()
  assert.deepEqual((await ask('comfort_ledger')).learned_schedule, ledger.learned_schedule)
  const currentRow = comfortRows().at(-1)
  write({ ...currentRow, power: null })
  await state.refresh()
  assert.equal((await ask('comfort_ledger')).coast_tonight.observed_peak.covered_minutes, 115)
  assert.equal((await ask('comfort_ledger')).ageSeconds, 0)
  write(currentRow)
  await state.refresh()
  clock += 31 * 60_000
  const stale = await ask('comfort_ledger')
  const staleDirect = await ask('comfort_ledger', { focus: 'vacation' })
  assert.match(staleDirect.sentence, /^I can't read a vacation hold or tell whether the house is occupied\..*stale/)
  assert.ok(wordCount(staleDirect.sentence) < 60)
  assert.deepEqual(staleDirect.vacation_observations, stale.vacation_observations)
  assert.equal(staleDirect.coast_tonight.lasts_to_next_charge, null)
  assert.partialDeepStrictEqual(stale, {
    status: 'stale', availability: 'unavailable', warmth_bought_morning: null,
    coast_tonight: { lasts_to_next_charge: null, estimated_draw_gal: null, gallons_above_reserve: null },
    vacation_observations: { heat_pump_running: null, heat_requested: null, tank_delivering_heat: null },
    vacation_hold: null, learned_schedule: { complete_days: 0, refill_window: null, trough: null, peak_coast: null },
  })
  assert.match(stale.sentence, /^I need a fresh tank reading to estimate tonight's hot water\. My last Pod reading is 31 minutes old, so it's stale/)
  assert.ok(wordCount(stale.sentence) < 60)
  const staleSchedule = await ask('schedule_read')
  assert.partialDeepStrictEqual(staleSchedule, { availability: 'unavailable', learned: null })
  assert.deepEqual(staleSchedule.learned_schedule, stale.learned_schedule)
  write({ time: clock, gallons: 70, charge: 32, power: 0 })
  await state.refresh()
  assert.equal((await ask('comfort_ledger')).coast_tonight.lasts_to_next_charge, false)
  assert.equal((await ask('comfort_ledger')).coast_tonight.observed_peak.net_charge_change_gal, null)
  const short = (await ask('comfort_ledger')).sentence
  assert.match(short, /^My estimate puts us below reserve at midnight Pacific\./)
  assert.ok(wordCount(short) < 60)
})

test('a conflicting charge excludes its peak from coast evidence without erasing other evenings', async () => {
  const rows = comfortRows()
  const conflict = rows.find(row => row.time === comfortMidnight - 6 * hour)
  conflict.charge = 10
  assert.equal(convert(conflict).estimatesPaused, true)
  const { learnedSchedule, comfort } = await historyOf(rows)
  assert.equal(learnedSchedule.covered_peaks, 2)
  assert.equal(learnedSchedule.peak_coast, null)
  assert.equal(comfort.schedule.complete_days, 3)
  assert.deepEqual(comfort.schedule.peak_coast, { start_hour: 16, end_hour: 21 })
})

test('complete days with flat storage do not imply a recurring refill, trough or coast', async t => {
  const rows = comfortRows().map(row => ({ ...row, power: 0, gallons: 0, charge: 0 }))
  const { path } = loggerFixture(t, { rows })
  const state = podState(transportFor({ dbPath: path }), { now: () => comfortTime })
  await state.refresh()
  const answer = await askTools(state)('comfort_ledger')
  assert.partialDeepStrictEqual(answer.learned_schedule, {
    complete_days: 3, refill_window: null, trough: null, peak_coast: null,
  })
  assert.match(answer.schedule_sentence, /haven’t seen a recurring sustained refill window/)
  assert.match(answer.schedule_sentence, /haven’t seen a distinct trough/)
  assert.match(answer.schedule_sentence, /haven’t seen a recurring peak coast/)
})

test('sparse, unknown and zero power readings retain honest coverage and unavailable phases', async () => {
  const rows = comfortRows()
  const missing = rows.filter(row => row.time < comfortMidnight - 8 * hour || row.time >= comfortMidnight - 6 * hour)
  const { comfort } = await historyOf(missing)
  assert.equal(comfort.schedule.complete_days, 2)
  assert.equal(comfort.schedule.refill_window, null)
  assert.equal(comfort.schedule.trough, null)
  assert.equal(comfort.schedule.peak_coast, null)
  const zeros = rows.map(row => ({ ...row, power: 0, gallons: 0, charge: 0 }))
  const flat = (await historyOf(zeros)).comfort
  assert.equal(flat.morning.pump_kwh, 0)
  assert.equal(flat.schedule.complete_days, 3)
  assert.equal(flat.schedule.trough, null)
  assert.equal(flat.schedule.peak_coast, null)
  const unknown = rows.map(row => ({ ...row, power: null }))
  const noPower = (await historyOf(unknown)).comfort
  assert.equal(noPower.morning.pump_kwh, null)
  assert.equal(noPower.morning.covered_minutes, 0)
  assert.equal(noPower.schedule.complete_days, 0)
  const partial = rows.map(row => row.time >= comfortMidnight + 6 * hour && row.time < comfortMidnight + 7 * hour
    ? { ...row, power: null } : row)
  const morning = (await historyOf(partial)).comfort.morning
  assert.equal(morning.covered_minutes, 655)
  assert.equal(morning.pump_kwh, 2.01)
})

test('early morning only covers elapsed time, history floor limits evidence and DST keeps complete days', async () => {
  const rows = comfortRows().filter(row => row.time <= comfortMidnight + 2 * hour)
  const { comfort } = await historyOf(rows)
  assert.equal(comfort.morning.requested_minutes, 120)
  assert.equal(comfort.morning.covered_minutes, 120)
  const normalized = comfortRows().map(convert)
  const bounded = await recentHistory(async (from, to) => normalized.filter(row =>
    row.time >= Date.parse(from) && row.time < Date.parse(to)), normalized.at(-1), comfortMidnight)
  assert.equal(bounded.comfort.schedule.complete_days, 0)
  const shifted = comfortRows().map(row => ({ ...row, time: row.time + (Date.UTC(2026, 2, 9, 2) - comfortTime) }))
  const dst = (await historyOf(shifted)).comfort
  assert.equal(dst.morning.requested_minutes, 660)
  assert.equal(dst.schedule.complete_days, 3)
  const crossed = comfortRows().map(row => ({ ...row, time: row.time + (Date.UTC(2026, 2, 10, 2) - comfortTime) }))
  const transition = (await historyOf(crossed)).comfort.schedule
  assert.equal(transition.complete_days, 3, 'a fully sampled 23-hour day counts once')
})

test('a still-fresh observation across Pacific midnight cannot describe yesterday as today', async () => {
  const last = comfortRows().at(-1)
  const late = convert({ ...last, time: comfortMidnight + 24 * hour - 5 * 60_000 })
  const rows = [...comfortRows().map(convert), late]
  let clock = late.time
  const state = podState({
    source: 'logger-db', latest: async () => late,
    history: async (from, to) => rows.filter(row => row.time >= Date.parse(from) && row.time < Date.parse(to)),
  }, { now: () => clock })
  await state.refresh()
  assert.equal(state.read().answers.comfort_ledger.warmth_bought_morning.pump_kwh, 3.01)
  clock += 10 * 60_000
  const { meta, answers } = state.read()
  assert.equal(meta.status, 'fresh')
  assert.equal(meta.ageSeconds, 600)
  assert.equal(answers.comfort_ledger.warmth_bought_morning, null)
  assert.equal(answers.comfort_ledger.coast_tonight.observed_peak, null)
})
