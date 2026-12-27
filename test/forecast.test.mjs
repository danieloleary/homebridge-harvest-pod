import assert from 'node:assert/strict'
import test from 'node:test'
import { DatabaseSync } from 'node:sqlite'
import { podState, transportFor } from '../packages/core/index.mjs'
import { askTools } from '../packages/mcp/index.mjs'
import { loggerFixture, scratch } from './support.mjs'
import { familyTime, midCharge, minute, sampledEvening } from './fixtures/brain.mjs'

// Omit the interior of each gap, keeping samples at both boundaries.
async function forecast(t, { gaps = [], nulls = [], gallons = 36 } = {}) {
  const evening = sampledEvening(1, gallons)
  const start = evening[0].time
  const times = new Set(evening.map(({ time }) => (time - start) / minute))
  for (const boundary of gaps.flat()) times.add(boundary)
  const rows = [...times].sort((a, b) => a - b)
    .filter((time) => !gaps.some(([from, to]) => time > from && time < to))
    .map((time) => ({
      time: start + time * minute,
      draw: nulls.includes(time) ? null : evening[time / 5]?.draw ?? 0,
    }))
  const { path } = loggerFixture(t, { rows: [
    ...sampledEvening(3, 20), ...sampledEvening(2, 25), ...rows,
    { ...midCharge, time: familyTime, gallons: 99 },
  ] })
  const state = podState(transportFor({ dbPath: path }), { now: () => familyTime })
  await state.refresh()
  return askTools(state)('will_it_last')
}

test('a perfect evening counts without scaling', async (t) => {
  const result = await forecast(t)
  assert.deepEqual(result.evenings[0], {
    ends_at: '2026-01-04T08:00:00.000Z', coverage_percent: 100, estimated: false,
  })
  assert.equal(result.estimated_draw_gal, 36)
  assert.doesNotMatch(result.sentence, /partial/)
})

test('schedule and forecast agree on evening flow coverage when whole days are missing', async (t) => {
  const evenings = Array.from({ length: 7 }, (_, offset) => sampledEvening(7 - offset, 25)).flat()
  const { path } = loggerFixture(t, { rows: [...evenings, { ...midCharge, time: familyTime }] })
  const now = () => familyTime
  const state = podState(transportFor({ dbPath: path }), { now })
  await state.refresh()
  const ask = askTools(state, { now })
  const schedule = await ask('schedule_read')
  const forecast = await ask('will_it_last')
  assert.equal(schedule.learned_schedule.complete_days, 0)
  assert.equal(forecast.complete_evenings, 7)
  assert.match(schedule.sentence, /tank and pump readings across 0 of the last 7 midnight-to-midnight Pacific days/)
  const eveningEvidence = /flow readings from 3 pm to midnight Pacific on 7 of the last 7 evenings/
  assert.match(schedule.sentence, eveningEvidence)
  assert.match(forecast.sentence, eveningEvidence)
})

test('90% coverage scales the remaining draw before comparing it with reserve', async (t) => {
  const result = await forecast(t, { gaps: [[0, 18], [480, 516]] })
  assert.equal(result.complete_evenings, 3)
  assert.equal(result.evenings[0].coverage_percent, 90)
  assert.equal(result.evenings[0].estimated, true)
  assert.equal(result.estimated_draw_gal, 40)
  assert.equal(result.lasts_to_next_charge, false)
  assert.match(result.sentence, /I'd expect up to 40 gallons/)
  assert.match(result.sentence, /flow readings from 3 pm to midnight Pacific on 3 of the last 7 evenings/)
  assert.match(result.sentence, /estimate leans on partial evenings/)
})

test('76% coverage fails even with each gap below 45 minutes', async (t) => {
  const result = await forecast(t, { gaps: [[0, 40], [200, 240], [300, 340], [400, 409.6]] })
  assert.equal(result.complete_evenings, 2)
  assert.equal(result.reason, 'insufficient_evening_history')
})

test('one 50-minute gap disqualifies an otherwise well sampled evening', async (t) => {
  const result = await forecast(t, { gaps: [[200, 250]] })
  assert.equal(result.complete_evenings, 2)
  assert.equal(result.estimated_draw_gal, null)
})

test('a null stretch removes adjoining intervals and is disclosed even when another evening wins', async (t) => {
  const result = await forecast(t, { nulls: [235, 240, 245], gallons: 50 })
  assert.equal(result.evenings[0].coverage_percent, 520 / 540 * 100)
  assert.equal(result.estimated_draw_gal, 25)
  assert.match(result.sentence, /partial evenings/)
})

test('85% coverage and a 45-minute gap are inclusive, including at midnight', async (t) => {
  const result = await forecast(t, { gaps: [[0, 36], [495, 540]] })
  assert.equal(result.evenings[0].coverage_percent, 85)
  assert.equal(result.estimated_draw_gal, 42)
})

test('an extra second beyond either evening limit removes the third evening', async (t) => {
  const second = 1 / 60
  for (const gaps of [[[0, 36 + second], [495, 540]], [[495 - second, 540]], [[0, 45 + second]]]) {
    const answer = await forecast(t, { gaps })
    assert.equal(answer.complete_evenings, 2)
    assert.equal(answer.reason, 'insufficient_evening_history')
    assert.equal(answer.lasts_to_next_charge, null)
  }
})

test('a null endpoint cancels the preceding draw while a measured zero closes it', async (t) => {
  const unknown = await forecast(t, { nulls: [245] })
  assert.equal(unknown.evenings[0].coverage_percent, 530 / 540 * 100)
  assert.equal(unknown.estimated_draw_gal, 25)
  assert.match(unknown.sentence, /partial evenings/)
  const zero = await forecast(t)
  assert.equal(zero.estimated_draw_gal, 36)
})

test('a partial evening counts only the remaining fraction of a draw at observation time', async (t) => {
  // The reading lands two minutes into a five-minute draw. Scale the
  // remaining 3 × 2 gallons for the last 25 missing minutes, then round up.
  const evening = sampledEvening(1, 10).slice(6, 104)

  // Leave 29 minutes at the start and 25 at the end uncovered.
  evening.unshift({ time: evening[0].time - minute, draw: 0 })
  const time = familyTime + 62 * minute
  const { path } = loggerFixture(t, { rows: [
    ...sampledEvening(3, 0), ...sampledEvening(2, 0), ...evening, { time, gallons: 66 },
  ] })
  const state = podState(transportFor({ dbPath: path }), { now: () => time + 5 * minute })
  await state.refresh()
  const answer = await askTools(state)('will_it_last')
  assert.equal(answer.evenings[0].coverage_percent, 90)
  assert.equal(answer.estimated_draw_gal, 7)
  assert.equal(answer.lasts_to_next_charge, false)
})

test('a failed recent-history read retries on the next poll with an identical head', async t => {
  const { path } = loggerFixture(t, { rows: [
    ...sampledEvening(3, 20), ...sampledEvening(2, 25), ...sampledEvening(1, 36),
    { ...midCharge, time: familyTime },
  ] })
  const transport = transportFor({ dbPath: path })
  const history = transport.history
  let attempts = 0
  transport.history = async (from, to) => {
    if (Date.parse(to) - Date.parse(from) > 86400000 && ++attempts === 1) throw new Error('fixture read failed')
    return history(from, to)
  }
  const state = podState(transport, { now: () => familyTime })
  const first = await state.refresh()
  assert.equal(first.meta.status, 'fresh')
  assert.equal(first.answers.will_it_last.reason, 'history_unavailable')
  assert.equal(first.answers.will_it_last.estimated_draw_gal, null)
  const second = await state.refresh()
  assert.equal(attempts, 2)
  assert.equal(second.meta.observedAt, first.meta.observedAt)
  assert.equal(second.answers.will_it_last.estimated_draw_gal, 36)
})

test('a corrected evening changes the forecast even when the logger head is identical', async t => {
  const evening = sampledEvening(1, 36)
  const { path } = loggerFixture(t, { rows: [
    ...sampledEvening(3, 20), ...sampledEvening(2, 25), ...evening,
    { ...midCharge, time: familyTime },
  ] })
  const transport = transportFor({ dbPath: path }, { retainSnapshot: true, storagePath: scratch(t) })
  t.after(() => transport.close())
  const state = podState(transport, { now: () => familyTime })
  const first = await state.refresh()
  assert.equal(first.answers.will_it_last.estimated_draw_gal, 36)
  // Correct in place to preserve the append order used to select the head.
  const db = new DatabaseSync(path)
  db.prepare('UPDATE pod_status SET hot_water_gpm = ? WHERE hot_water_gpm = ?').run(12, 36 / 5)
  db.close()
  const second = await state.refresh()
  assert.deepEqual(second.observation, first.observation)
  assert.equal(second.answers.will_it_last.estimated_draw_gal, 60)
  assert.equal(second.answers.will_it_last.lasts_to_next_charge, false)
})

test('the tariff boundary needs a charge sample from inside the forecast window', async t => {
  const time = Date.UTC(2026, 0, 4, 23)
  const { path } = loggerFixture(t, { rows: [
    ...sampledEvening(3, 20), ...sampledEvening(2, 25), ...sampledEvening(1, 36),
    { ...midCharge, time: time - minute },
  ] })
  const state = podState(transportFor({ dbPath: path }), { now: () => time })
  const { answers } = await state.refresh()
  assert.equal(answers.will_it_last.lasts_to_next_charge, null)
  assert.match(answers.will_it_last.sentence, /tank reading at or after 3 pm/)
})

test('a 3:20 pm Pacific forecast includes the 40 minutes before 4 pm', async t => {
  const time = Date.UTC(2026, 0, 4, 23, 20)
  const midnight = Date.UTC(2026, 0, 4, 8)
  const rows = [3, 2, 1].flatMap(days => Array.from({ length: 109 }, (_, index) => ({
    time: midnight - days * 86400000 + (15 * 60 + index * 5) * minute, draw: 0.1,
  })))
  const { path } = loggerFixture(t, { rows: [...rows, { time, gallons: 110 }] })
  const state = podState(transportFor({ dbPath: path }), { now: () => time })
  await state.refresh()
  const ask = askTools(state, { now: () => time })
  const forecast = await ask('will_it_last')
  assert.equal(forecast.complete_evenings, 3)
  assert.equal(forecast.estimated_draw_gal, 52)
  assert.equal(forecast.lasts_to_next_charge, false)
  assert.match(forecast.sentence, /3 pm to midnight Pacific/)
  const glance = await ask('glance')
  assert.equal(glance.estimated_draw_gal, 52)
  assert.equal(glance.lasts_to_next_charge, false)
})

test('a gap in the remaining hours scales only the matching part of each evening', async t => {
  const result = await forecast(t, { gaps: [[330, 360]] })
  assert.equal(result.estimated_draw_gal, 40) // 36 gallons in 330 of the remaining 360 minutes.
})

test('evenings with no coverage left before midnight cannot support a reserve verdict', async t => {
  const time = Date.UTC(2026, 0, 5, 7, 40)
  const rows = [3, 2, 1].flatMap(days => sampledEvening(days, 0).slice(0, -6))
  const { path } = loggerFixture(t, { rows: [...rows, { time, gallons: 110 }] })
  const state = podState(transportFor({ dbPath: path }), { now: () => time })
  const { answers } = await state.refresh()
  assert.equal(answers.will_it_last.lasts_to_next_charge, null)
  assert.equal(answers.will_it_last.estimated_draw_gal, null)
})
